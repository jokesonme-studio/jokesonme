// 記一筆：先寫，再決定它是什麼（spec quick-capture「Capture kind suggestion」）。純函式，只決定預選項，存之前都看得到也能改。
export type CaptureKind = "note" | "todo" | "money" | "event";
export const CAPTURE_KINDS: readonly { key: CaptureKind; label: string }[] = [
  { key: "note", label: "筆記" }, { key: "todo", label: "待辦" }, { key: "money", label: "收支" }, { key: "event", label: "行程" },
];

const MONEY = /[$＄]|\d\s*[萬千]?\s*元/;
// 前後不能再接數字，2027/3/20 認得出 3/20，13/45 不算日期
const DATE = /(?<!\d)(?:1[0-2]|0?[1-9])\s*(?:\/\s*(?:3[01]|[12]\d|0?[1-9])(?!\d)|月\s*(?:3[01]|[12]\d|0?[1-9])\s*日)/;

/** 依序看：有金額 → 收支；有日期、明天、開會、排練 → 行程；記得、確認、要去 → 待辦；其他 → 筆記。 */
export function guessKind(text: string): CaptureKind {
  if (MONEY.test(text)) return "money";
  if (DATE.test(text) || /明天|開會|排練/.test(text)) return "event";
  if (/記得|確認|要去/.test(text)) return "todo";
  return "note";
}

/** 目前該選哪一種：手動選過就不再跟著內容變。 */
export const kindFor = (text: string, picked: CaptureKind | null): CaptureKind => picked ?? guessKind(text);

/** 文字裡剛好一個金額（正整數）才帶入；沒有、超過一個、有小數或寫成幾萬都回 null，讓人自己填。 */
export function parseAmount(text: string): number | null {
  const found = [...text.matchAll(/[$＄]\s*(\d[\d,]*(?:\.\d+)?)\s*([萬千kK])?|(\d[\d,]*(?:\.\d+)?)\s*([萬千])?\s*元/g)];
  if (found.length !== 1) return null;
  const [, a, unitA, b, unitB] = found[0];
  const n = Number((a ?? b).replace(/,/g, ""));
  return !unitA && !unitB && Number.isInteger(n) && n > 0 ? n : null;
}

const LIMIT: Record<Exclude<CaptureKind, "event">, number> = { note: 4000, todo: 200, money: 200 };

/** 超過那一種能存的長度就先說，不要存了一半或默默截掉。行程的標題與備註由 validateEvent 檢查。 */
export function tooLong(kind: CaptureKind, text: string): string | null {
  if (kind === "event") return null;
  const n = [...text].length;
  const label = { note: "筆記", todo: "待辦", money: "收支備註" }[kind];
  return n > LIMIT[kind] ? `${label}最多 ${LIMIT[kind]} 字，現在 ${n} 字，請先縮短${kind === "note" ? "" : "，或改存成筆記"}` : null;
}

/** 還沒登入就打開「記一筆」連結：登入後要回到同一個填好的面板。太長會塞不進登入用的 cookie，就只回原頁。 */
export function captureNext(path: string, sp: Record<string, string | string[] | undefined>): string {
  const keep = new URLSearchParams();
  for (const k of ["capture", "text", "date"]) { const v = sp[k]; if (typeof v === "string") keep.set(k, v); }
  const next = keep.has("capture") ? `${path}?${keep}` : path;
  return next.length > 1500 ? path : next;
}
