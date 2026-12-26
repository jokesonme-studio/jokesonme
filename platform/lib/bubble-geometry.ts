// 泡泡尾巴的幾何規則（spec brand-design-system「Speech bubble usage」）。scripts/check-bubbles.mjs 在真的頁面上量出數字後交給這裡判斷。
export type Box = { left: number; right: number; top: number; bottom: number };
export type BubbleMeasure = {
  bubble: Box; tail: Box; /** 下緣左右兩個圓角的半徑 */ radius: { left: number; right: number };
  /** 泡泡下方第一個元素的上緣；沒有就是 null */ nextTop: number | null;
  sameColour: boolean; /** 尾巴中段被別的元素蓋住 */ covered: boolean; transform: string;
};

/** 回傳問題清單，空的就是合格。 */
export function bubbleProblems({ bubble, tail, radius, nextTop, sameColour, covered, transform }: BubbleMeasure): string[] {
  const out: string[] = [];
  const overlap = bubble.bottom - tail.top, height = tail.bottom - tail.top, below = tail.bottom - bubble.bottom;
  if (tail.left < bubble.left + radius.left || tail.right > bubble.right - radius.right) out.push("尾巴碰到圓角");
  if (overlap < 1) out.push("尾巴和泡泡分開");
  if (overlap > height / 2) out.push("尾巴縮進泡泡裡");
  if (height > 34.5) out.push(`尾巴太高（${height}px）`);
  if (nextTop !== null && nextTop < tail.bottom - 0.5) out.push("下一個元素蓋到尾巴");
  if (nextTop !== null && nextTop - bubble.bottom > 36.5) out.push(`泡泡下面空太多（${nextTop - bubble.bottom}px）`);
  if (below < 1) out.push("看不到尾巴");
  if (covered) out.push("尾巴被蓋住");
  if (!sameColour) out.push("尾巴顏色和泡泡不同");
  if (transform !== "none") out.push(`泡泡歪了（${transform}）`);
  return out;
}
