// 樣式守門（spec brand-design-system）：顏色、字級只能用 globals.css :root 的變數，全站沒有陰影。
// 掃 app/ 與 components/ 的 css、tsx；public/ 是獨立的舊頁面，不掃。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const files = ["app", "components"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" }).filter((f) => /\.(css|tsx?)$/.test(f) && !f.endsWith(".test.ts")).map((f) => join(dir, f)));

const PALETTE = {
  "--orange": "#FF6624", "--amber": "#FF9B29", "--cream": "#F2E7E1", "--blue": "#355CF5", "--indigo": "#2329A8", "--ink": "#17130F",
  "--ink-2": "#675C55", "--white": "#FFFFFF", "--cream-2": "#E9DAD2", "--line": "#E3D5CD", "--orange-soft": "#FFD3BF", "--blue-soft": "#C9D4FF",
  "--blue-line": "#5B7BFF", "--blue-fill": "#7B95FF", "--on-warm-2": "#3E2414", "--on-cool-2": "#EEF1FF",
};

/** 註解換成等長空白，行號不變；網址裡的 // 不算註解。 */
const strip = (s: string, css: boolean) => {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  const t = s.replace(/\/\*[\s\S]*?\*\//g, blank);
  return css ? t : t.replace(/(^|[^:"'`])\/\/[^\n]*/g, (m, p: string) => p + blank(m.slice(p.length)));
};

/** 找出違規的地方；defined 是 globals.css 宣告過的變數。 */
export function violations(name: string, source: string, defined: ReadonlySet<string>): string[] {
  const css = name.endsWith(".css");
  const out: string[] = [];
  strip(source, css).split("\n").forEach((line, i) => {
    const hit = (what: string) => out.push(`${name}:${i + 1} ${what}`);
    const declaration = css && /^\s*--[\w-]+:/.test(line);
    for (const m of line.matchAll(/(?:#|%23)[0-9a-fA-F]{3,8}\b(?![\w-])/g)) {
      const paletteLine = declaration && Object.values(PALETTE).includes(m[0].toUpperCase());
      const themeColor = name === "app/layout.tsx" && line.includes("themeColor") && m[0] === PALETTE["--cream"];
      if (!paletteLine && !themeColor && [4, 5, 7, 9].includes(m[0].replace("%23", "#").length)) hit(`色票外的顏色 ${m[0]}`);
    }
    for (const m of line.matchAll(/\b(?:rgba?|hsla?|oklch|oklab)\(/g)) hit(`色票外的顏色 ${m[0]}…)`);
    for (const m of line.matchAll(/(?:^|[\s:,"'])(white|black|red|orange|blue|gray|grey)(?=[;"',\s)])/g))
      if (/(color|background|fill|stroke|border)[\w-]*["']?\s*[:=]/i.test(line) && css) hit(`色票外的顏色 ${m[1]}`);
    for (const m of line.matchAll(/var\((--[\w-]+)/g)) if (!defined.has(m[1])) hit(`沒有宣告的變數 ${m[1]}`);
    if (!declaration) for (const m of line.matchAll(/(?:font-size:\s*|fontSize["']?\s*[:=]\s*\{?\s*["']?)([^;,}"']+)/g))
      if (/\d/.test(m[1].replace(/var\(--fs-[\w-]+\)/g, ""))) hit(`寫死的字級 ${m[1].trim()}`);
    for (const m of line.matchAll(/(?:box-shadow|boxShadow|drop-shadow|text-shadow)["']?\s*[:(]\s*([^;}]+)/g)) if (!/^["']?none/.test(m[1])) hit(`陰影 ${m[1].trim()}`);
  });
  return out;
}

const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
const globals = read("app/globals.css");
const defined = new Set([...globals.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test("全站只用色票與字級變數，沒有陰影", () => {
  assert.ok(files.length > 60, `只掃到 ${files.length} 個檔案，路徑可能不對`);
  assert.deepEqual(files.flatMap((f) => violations(f, read(f), defined)), []);
});

test("色票的值和規格一致", () => {
  for (const [name, hex] of Object.entries(PALETTE)) assert.match(globals, new RegExp(`${name}: ${hex};`), name);
});

test("守門真的抓得到：每種違規各一個", () => {
  const bad = (name: string, line: string) => violations(name, line, defined);
  for (const [name, line] of [
    ["a.css", ".x { color: #FF7A00; }"], ["a.css", ".x { background: rgba(0,0,0,.4); }"], ["a.css", ".x { background: url(\"data:image/svg+xml,%3Csvg stroke='%23555862'/%3E\"); }"],
    ["a.css", ".x { color: white; }"], ["a.css", ".x { color: var(--brand); }"], ["a.css", ".x { font-size: 15px; }"], ["a.css", ".x { box-shadow: 0 1px 2px var(--ink); }"],
    ["a.tsx", "<p style={{ fontSize: 26 }}>"], ["a.tsx", "<text fontSize={11}>"], ["a.tsx", "<p style={{ fontSize: \"15px\" }}>"], ["a.tsx", "<p style={{ color: \"#DD5A1C\" }}>"], ["a.tsx", "<i style={{ background: \"var(--mist)\" }} />"],
  ] as const) assert.equal(bad(name, line).length, 1, `${line} → ${bad(name, line).join("；") || "沒抓到"}`);
  assert.deepEqual(bad("a.css", ".x { font-size: var(--fs-kpi); color: var(--ink); } /* #fff */"), []);
  assert.deepEqual(bad("a.tsx", "<a href=\"https://x.test/#abc-def\" style={{ fontSize: \"var(--fs-small)\" }}>"), []);
});

/** WCAG 對比 */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: keyof typeof PALETTE, b: keyof typeof PALETTE) => {
  const [x, y] = [luminance(PALETTE[a]), luminance(PALETTE[b])].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test("用到的文字與底色配對，對比都在 4.5 以上", () => {
  const pairs: [keyof typeof PALETTE, keyof typeof PALETTE][] = [
    ["--ink", "--orange"], ["--ink", "--amber"], ["--ink", "--cream"], ["--ink", "--cream-2"], ["--ink", "--orange-soft"], ["--ink", "--blue-soft"], ["--white", "--ink"],
    ["--white", "--blue"], ["--white", "--indigo"], ["--ink-2", "--white"], ["--ink-2", "--cream"], ["--ink-2", "--cream-2"], ["--on-warm-2", "--orange"], ["--on-warm-2", "--amber"],
    ["--on-cool-2", "--blue"], ["--on-cool-2", "--indigo"], ["--on-cool-2", "--ink"], ["--blue", "--white"], ["--indigo", "--blue-soft"], ["--indigo", "--cream"], ["--orange-soft", "--ink"],
  ];
  for (const [text, bg] of pairs) assert.ok(contrast(text, bg) >= 4.5, `${text} 在 ${bg} 上只有 ${contrast(text, bg).toFixed(2)}`);
});
