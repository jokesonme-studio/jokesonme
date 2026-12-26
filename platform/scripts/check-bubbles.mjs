// 泡泡與版面檢查：在 10 種寬度打開本機每一頁，量泡泡尾巴、左右捲動、陰影、按鈕與文字大小。先開 npm run dev:local，再跑：
//   node scripts/check-bubbles.mjs            （JK_BASE 預設 http://localhost:3200）
// 最後一步會故意把尾巴移進圓角，確認檢查真的會失敗；沒失敗就當作檢查壞掉。
import { bubbleProblems } from "../lib/bubble-geometry.ts";
import { openBrowser } from "./lib/chrome.mjs";

const BASE = process.env.JK_BASE || "http://localhost:3200";
if (!/^http:\/\/localhost(:|\/|$)/.test(BASE)) throw new Error("只能對本機跑");
const WIDTHS = [360, 375, 390, 640, 780, 1000, 1100, 1280, 1440, 1800];
const SHOW = "00000000-0000-4000-8000-0000000000b1";
const AS = process.env.AS ?? "dev-admin"; // 「我的錢」只有八位成員看得到：AS=fake-2 再量一次
const ALL = ["/home", "/shows", `/shows/${SHOW}`, "/shows?new=1", "/calendar", "/calendar?new=1", "/ideas", "/ideas/venue-availability", "/todos", "/todos?t=00000000-0000-4000-8000-0000000000e1",
  "/finance", "/finance/shows", `/finance/shows/${SHOW}`, "/finance/log", "/finance/inbox", "/tickets", "/tickets?t=1", "/tools", "/deals", "/youtube-schedule", "/me", "/admin/users", "/admin/template"];
const PAGES = AS === "dev-admin" ? ALL : ALL.filter((p) => !p.startsWith("/admin")); // 一般成員開管理頁會被帶回首頁
/** 每頁應該有幾個尾巴，多了少了都算錯 */
const TAILS = { "/home": 2, [`/shows/${SHOW}`]: 1, "/calendar": 1, "/calendar?new=1": 1, "/youtube-schedule": 1, "/finance": 1 };

// 寬度用指定的，不用 innerWidth：模擬手機時內容太寬，瀏覽器會自己把 innerWidth 放大，超出就量不到
const MEASURE = (W) => `(() => {
  const W = ${W};
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (e) => e.tagName.toLowerCase() + "." + (e.getAttribute("class") || "") + "「" + (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 12) + "」";
  const bubbles = [...document.querySelectorAll(".bubble")].filter(visible).map((b) => {
    b.scrollIntoView({ block: "center" });
    const tail = b.querySelector(":scope > .bubble-tail"), cs = getComputedStyle(b), t = box(tail);
    const bb = box(b); // 畫面上緊接在泡泡下面的東西（手機會重排順序，不能只看 DOM 的下一個）
    const n = [...document.querySelectorAll("main *")].filter((e) => !b.contains(e) && !e.contains(b) && !e.closest(".sheet, .sheet-backdrop") && visible(e)).map(box).filter((r) => r.top >= bb.bottom - 1 && r.left < bb.right && r.right > bb.left).sort((p, q) => p.top - q.top)[0];
    const now = box(tail), hit = document.elementFromPoint((now.left + now.right) / 2, now.bottom - 6);
    return { bubble: box(b), tail: now, radius: { left: parseFloat(cs.borderBottomLeftRadius), right: parseFloat(cs.borderBottomRightRadius) }, nextTop: n ? n.top : null,
      sameColour: getComputedStyle(tail).fill === cs.backgroundColor, covered: !!hit && !hit.contains(b) && !b.contains(hit) && !document.querySelector(".sheet"), transform: cs.transform };
  });
  const all = [...document.querySelectorAll("body *")];
  return {
    bubbles, scroll: document.documentElement.scrollWidth > W || innerWidth > W,
    // body 設了 overflow-x: clip，超出的東西不會讓頁面捲動，而是直接被切掉，所以要另外找：右緣超出畫面、又不在自己會捲動的容器裡
    outside: all.filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || (r.right <= W + 1 && r.left >= -1)) return false;
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return false;
      return !e.closest(".visually-hidden"); }).map(name).slice(0, 3),
    // 金額不能換行，太長會衝出自己的卡片而不是畫面：右緣要在卡片內距以內
    spill: [...document.querySelectorAll(".amount, .my-figure, .my-money dd, .show-money dd, .pnl-net, .member-tile dd, .inbox-sum b, .part-list b, .vs-grid b, .log-row .amount")].filter(visible).filter((e) => {
      const box = e.closest(".card, .tile, .member-tile, .inbox-sum div, .vs-grid > div, section"); if (!box) return false;
      return e.getBoundingClientRect().right > box.getBoundingClientRect().right - parseFloat(getComputedStyle(box).paddingRight) + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline"; }).map(name).slice(0, 4),
    // 左邊選單不能蓋住內容
    fab: W < 1000 ? 0 : [...document.querySelectorAll(".side")].filter(visible).filter((f) => { const m = document.querySelector("main").getBoundingClientRect(); return f.getBoundingClientRect().right > m.left + 1; }).length,
    shadow: all.filter((e) => getComputedStyle(e).boxShadow !== "none").map(name).slice(0, 3),
    tiny: all.filter((e) => visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < (e.closest(".tabbar, .side, .plot, .plot-x") ? 13 : 14)).map((e) => name(e) + getComputedStyle(e).fontSize).slice(0, 5),
    small: [...document.querySelectorAll("button, select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), .btn, .icon-btn, .filter-chips a, .seg-tabs a, .tabbar a, .side a, .quick a")].filter((e) => visible(e) && !e.closest(".visually-hidden")).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => name(e) + Math.round(e.getBoundingClientRect().width) + "×" + Math.round(e.getBoundingClientRect().height)).slice(0, 5),
  };
})()`;

const browser = await openBrowser();
const failures = new Map();
const fail = (path, width, what) => { const k = `${path}　${what}`; failures.set(k, [...(failures.get(k) ?? []), width]); };
const inspect = async (page, path, width) => {
  await page.resize(width, width < 768 ? 812 : 900);
  await page.evaluate("new Promise((r) => setTimeout(r, 60))"); // 背景分頁的 requestAnimationFrame 會停住，不能用
  return page.evaluate(MEASURE(width));
};
const queue = [...PAGES];
setTimeout(() => { console.log("✖ 超過 100 秒沒跑完"); browser.close(); process.exit(1); }, 100_000).unref();
let measured = 0;
try {
  await Promise.all([1, 2, 3, 4].map(async () => {
    const page = await browser.newPage();
    await page.goto(`${BASE}/api/dev/login?as=${AS}&next=/me`);
    for (let path; (path = queue.shift()); ) {
      await page.resize(375, 812);
      page.errors.length = 0;
      await page.goto(BASE + path);
      for (const width of WIDTHS) {
        const m = await inspect(page, path, width);
        measured++;
        if (m.bubbles.length !== (TAILS[path] ?? 0)) fail(path, width, `泡泡數量是 ${m.bubbles.length}`);
        for (const b of m.bubbles) for (const p of bubbleProblems(b)) fail(path, width, p);
        if (m.scroll) fail(path, width, "頁面會左右捲動");
        for (const s of m.outside) fail(path, width, `超出畫面 ${s}`);
        for (const s of m.shadow) fail(path, width, `有陰影 ${s}`);
        for (const s of m.spill) fail(path, width, `金額衝出卡片 ${s}`);
        if (m.fab) fail(path, width, "左邊選單蓋到內容");
        for (const s of m.tiny) fail(path, width, `字太小 ${s}`);
        for (const s of m.small) fail(path, width, `按鈕小於 44px ${s}`);
      }
      for (const e of page.errors) fail(path, 0, `主控台錯誤 ${e.slice(0, 200)}`);
    }
  }));
  const page = await browser.newPage();
  await page.goto(`${BASE}/api/dev/login?as=${AS}&next=/home`);
  await page.evaluate(`document.querySelector(".bubble-tail").style.left = "10px"`);
  const broken = (await inspect(page, "/home", 375)).bubbles.flatMap(bubbleProblems);
  if (!broken.includes("尾巴碰到圓角")) fail("自我檢查", 375, "把尾巴移進圓角卻沒有被抓到");
  await page.evaluate(`document.head.insertAdjacentHTML("beforeend", "<style>main *{font-size:11px!important}.tile{box-shadow:0 0 1px red}.tabbar a{min-height:0!important;height:20px;flex:none!important}main{width:3000px}</style>")`);
  const m = await inspect(page, "/home", 375);
  await page.goto(`${BASE}/finance`);
  await page.evaluate(`document.querySelector(".money-four .amount").textContent = "−$123,456,789,012"`);
  if (!(await inspect(page, "/finance", 360)).spill.length) fail("自我檢查", 360, "故意塞太長的金額卻沒有被抓到");
  for (const [key, bad] of Object.entries({ 陰影: m.shadow.length, 字太小: m.tiny.length, 按鈕太小: m.small.length, 超出畫面: m.outside.length })) if (!bad) fail("自我檢查", 375, `故意弄壞${key}卻沒有被抓到`);
} finally {
  browser.close();
}
console.log(`量了 ${measured} 次（${PAGES.length} 頁 × ${WIDTHS.length} 種寬度）`);
for (const [k, w] of failures) console.log(`✖ ${k}（${w.join("、")}）`);
if (measured !== PAGES.length * WIDTHS.length) { console.log("✖ 沒有量完"); process.exit(1); }
console.log(failures.size ? `${failures.size} 個問題` : "全部通過");
process.exit(failures.size ? 1 : 0);
