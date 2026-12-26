// 本機假資料環境（change platform-bubble-redesign 1.1）：本機 Postgres＋PostgREST＋next dev，不需要 Supabase 專案，也不碰 .env.local 的內容。
// 用法：npm run dev:local（需要 brew install postgresql postgrest）→ http://localhost:3200/api/dev/login?as=dev-member&next=/home
// 安全：
//  - 資料庫固定在 127.0.0.1，名稱必須以 jokesonme_ 開頭且不是測試庫；從不刪除資料庫。
//  - next dev 會自動讀 .env.local（可能是正式金鑰）。這裡先把 .env.local 與 .env.example 出現過的每個變數名稱都設成空字串，再填本機值；
//    已經存在的環境變數（包含空字串）不會被 .env.local 蓋掉，所以正式金鑰進不來。
import { spawn, execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DB = process.env.JK_LOCAL_DB || "jokesonme_dev";
const PORT = Number(process.env.JK_LOCAL_PORT || 3200);
if (!/^jokesonme_[a-z0-9_]+$/.test(DB) || /_(test|concurrency)$/.test(DB)) throw new Error(`本機資料庫名稱不合規則：${DB}`);
const HOST = "127.0.0.1", REST = PORT + 1000, PROXY = PORT + 1001;
const user = execFileSync("id", ["-un"]).toString().trim();
const DB_URL = `postgres://${user}@${HOST}:5432/${DB}`;

// 1. 資料庫：沒有就建，補套還沒跑過的 migration，灌假資料（可重複執行）
const psql = (...args) => execFileSync("psql", [DB_URL, "-qtAX", "-v", "ON_ERROR_STOP=1", ...args], { stdio: ["ignore", "pipe", "inherit"] }).toString().trim();
const exists = execFileSync("psql", ["-h", HOST, "-d", "postgres", "-tAc", `select 1 from pg_database where datname = '${DB}'`]).toString().trim();
if (exists !== "1") {
  execFileSync("createdb", ["-h", HOST, DB]);
  psql("-f", join(root, "supabase/test/local-shim.sql"));
}
const applied = psql("-c", "select to_regclass('_migrations') is not null") === "t" ? psql("-c", "select name from _migrations").split("\n") : [];
for (const f of readdirSync(join(root, "supabase/migrations")).filter((n) => n.endsWith(".sql")).sort()) {
  if (!applied.includes(f.replace(/\.sql$/, ""))) psql("-1", "-f", join(root, "supabase/migrations", f));
}
psql("-c", `grant service_role to "${user}"; grant usage on schema public to service_role; grant usage, select on all sequences in schema public to service_role`);

// 2. 環境變數：先全部清空，再填本機值
const env = { ...process.env };
for (const f of [".env.local", ".env.development.local", ".env.development", ".env", ".env.example"]) {
  if (!existsSync(join(root, f))) continue;
  for (const m of readFileSync(join(root, f), "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)) env[m[1]] = "";
}
const secret = randomBytes(32).toString("hex");
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const unsigned = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role: "service_role" })}`;
const jwt = `${unsigned}.${createHmac("sha256", secret).update(unsigned).digest("base64url")}`;
Object.assign(env, {
  JK_ENV: "development", DEV_LOGIN: "1", AUTH_SECRET: randomBytes(32).toString("hex"), CRON_SECRET: randomBytes(16).toString("hex"),
  SUPABASE_URL: `http://${HOST}:${PROXY}`, SUPABASE_SECRET_KEY: jwt, SUPABASE_DB_URL: DB_URL, APP_URL: `http://localhost:${PORT}`,
  SHOW_CALENDAR_ICS_URL: `http://${HOST}:${PROXY}/shows.ics`,
});

if (process.env.JK_LOCAL_SEED !== "0") {
  execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(root, "scripts/seed-dev.mts")], { env, stdio: "inherit" });
  psql("-1", "-f", join(root, "scripts/dev-local-data.sql"));
}

// 3. PostgREST＋把 /rest/v1 前綴拿掉的小轉送（都只聽 127.0.0.1）
const conf = join(tmpdir(), `postgrest-${DB}.conf`);
writeFileSync(conf, [
  `db-uri = "${DB_URL}"`, `db-schemas = "public"`, `db-anon-role = "anon"`, `jwt-secret = "${secret}"`,
  `server-host = "${HOST}"`, `server-port = ${REST}`, `db-max-rows = 1000`, `log-level = "error"`,
].join("\n"), { mode: 0o600 });
const kids = [spawn("postgrest", [conf], { stdio: "inherit" })];
// 假的演出日曆：讓行事曆頁看得到演出
const icsDay = (offset) => new Date(Date.now() + 8 * 3600_000 + offset * 86400_000).toISOString().slice(0, 10).replace(/-/g, "");
const ICS = ["BEGIN:VCALENDAR", "VERSION:2.0", ...[[-8, "示範演出"], [3, "示範演出：名稱比較長的一場"], [12, "示範冬季月號"]].flatMap(([offset, title], i) =>
  ["BEGIN:VEVENT", `UID:fake-${i}`, `DTSTART:${icsDay(offset)}T113000Z`, `DTEND:${icsDay(offset)}T133000Z`, `SUMMARY:${title}`, "END:VEVENT"]), "END:VCALENDAR", ""].join("\r\n");
http.createServer((req, res) => {
  if (req.url === "/shows.ics") { res.writeHead(200, { "content-type": "text/calendar" }); res.end(ICS); return; }
  const up = http.request({ host: HOST, port: REST, method: req.method, path: req.url.replace(/^\/rest\/v1/, "") || "/", headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on("error", () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(PROXY, HOST);

// 4. next dev
kids.push(spawn(join(root, "node_modules/.bin/next"), ["dev", "-H", "localhost", "--port", String(PORT)], { cwd: root, env, stdio: "inherit" }));
const stop = () => { for (const k of kids) k.kill(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
kids[1].on("exit", stop);
