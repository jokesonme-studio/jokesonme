// 用這台電腦的 Chrome（無視窗、獨立的暫存設定檔）開頁面量測與截圖，不加測試套件。只給 scripts/ 用。
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BIN = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export async function openBrowser() {
  // --disable-background…：同時開好幾個分頁時，看不到的分頁也不能被停下來
  const proc = spawn(BIN, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${mkdtempSync(join(tmpdir(), "jk-chrome-"))}`, "--no-first-run", "--hide-scrollbars",
    "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, no) => {
    let buf = "";
    proc.stderr.on("data", (d) => { buf += d; const m = /ws:\/\/\S+/.exec(buf); if (m) ok(m[0]); });
    proc.on("exit", () => no(new Error("Chrome 沒有啟動")));
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let seq = 0;
  const waiting = new Map(), listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); }
    else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const id = ++seq;
    const late = setTimeout(() => { waiting.delete(id); no(new Error(`Chrome 30 秒沒有回應：${method} ${String(params.expression ?? params.url ?? "").slice(0, 80)}`)); }, 30_000);
    waiting.set(id, { ok: (v) => { clearTimeout(late); ok(v); }, no: (e) => { clearTimeout(late); no(e); } });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  /** 每個分頁用自己的無痕環境，登入狀態互不影響。 */
  async function newPage() {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    const errors = [];
    let loaded = () => {};
    listeners.add((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Page.loadEventFired") loaded();
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
      if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`);
    });
    await Promise.all(["Page.enable", "Runtime.enable", "Log.enable"].map((m) => s(m)));
    await s("Emulation.setFocusEmulationEnabled", { enabled: true });
    const evaluate = async (expression) => {
      const r = await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    return {
      errors, evaluate, send: s,
      resize: (width, height = 900) => s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 }),
      async goto(url) {
        const done = new Promise((ok) => { loaded = ok; });
        await s("Page.navigate", { url });
        await Promise.race([done, new Promise((_, no) => setTimeout(() => no(new Error(`開不起來：${url}`)), 60000))]);
        // 開發伺服器第一次編譯完可能自己重整一次，等的時候頁面換掉就再等一次
        // 骨架畫面（.sk）消失才算開好；順便藏掉 Next 的開發標記，截圖才乾淨
        const settle = () => evaluate(`(async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          for (let i = 0; i < 100 && document.querySelector(".sk"); i++) await wait(100);
          if (document.querySelector(".sk")) throw new Error("頁面停在讀取中");
          document.querySelectorAll("nextjs-portal").forEach((n) => { n.style.display = "none"; });
          await document.fonts.ready;
          await wait(150);
        })()`);
        await settle().catch(() => new Promise((r) => setTimeout(r, 800)).then(settle));
      },
      async screenshot(full = true) {
        const h = full ? Math.min(6000, await evaluate("document.documentElement.scrollHeight")) : 0;
        const w = await evaluate("innerWidth");
        const { data } = await s("Page.captureScreenshot", { format: "png", ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } } : {}) });
        return Buffer.from(data, "base64");
      },
    };
  }
  return { newPage, close: () => { ws.close(); proc.kill(); } };
}
