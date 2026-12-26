// 金額顯示（spec brand-design-system「Semantic colour tokens for financial state」）：有方向的金額一律帶正負號，不只靠顏色分辨。
const abs = (n: number) => Math.abs(Math.round(n)).toLocaleString("en-US");
const minus = (n: number) => (Math.round(n) < 0 ? "−" : "");
const sign = (n: number) => minus(n) || (Math.round(n) > 0 ? "+" : "");

/** 餘額、預留這類沒有方向的金額：$1,200／−$1,200 */
export const money = (n: number) => `${minus(n)}$${abs(n)}`;
/** 收入、支出、淨利：+$1,200／−$1,200／$0 */
export const signedMoney = (n: number) => `${sign(n)}$${abs(n)}`;
/** 表格用，不帶 $：+1,200／−1,200／0 */
export const signedNumber = (n: number) => `${sign(n)}${abs(n)}`;
/** 收支列的金額膠囊：收入橘底、支出藍底 */
export const flowClass = (n: number) => `amount flow${n < 0 ? " neg" : ""}`;
