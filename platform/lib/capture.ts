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
