// 財務圖表：伺服器端輸出的 HTML 長條，不加圖表套件（2026-11-03 Jesse）。長條用百分比定位，字級不會跟著圖縮小。
// 顏色只用 design tokens（spec brand-design-system「Chart colour palette」）：收入橘、支出藍、淨利墨色線；分類各有固定顏色。
// 每張圖都有圖例，下面再附數字表，不靠顏色辨識。
import type { MonthRow } from "@/lib/finance/calc";
import { money, signedNumber } from "@/lib/finance/format";
import type { MembershipMonth } from "@/lib/finance/members";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const short = (n: number) => (Math.abs(n) >= 10000 ? `${(n / 10000).toFixed(n % 10000 === 0 ? 0 : 1)}萬` : fmt(n)).replace("-", "−");

/** 好看的刻度上限：取 1/2/2.5/5 × 10^k 的倍數。 */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

/** 每月收入／支出雙長條＋淨利折線（同一個軸，單位都是元）。 */
export function MonthlyChart({ rows }: { rows: MonthRow[] }) {
  const top = niceMax(Math.max(1000, ...rows.map((r) => Math.max(r.income, r.expense, r.net))));
  const low = Math.min(0, ...rows.map((r) => r.net));
  // 刻度是上限的一半；負的那邊以上限的四分之一為一格，只留需要的高度，又不會和零線擠在一起
  const bottom = low < 0 ? -Math.ceil(-low / (top / 4)) * (top / 4) : 0;
  const pct = (v: number) => ((top - v) / (top - bottom)) * 100;
  const ticks = [top, top / 2, 0, ...(bottom < 0 ? [bottom] : [])];
  const hasData = rows.some((r) => r.income || r.expense);
  const bar = (v: number, color: string, title: string) => (
    <i title={title} style={{ top: `${pct(v)}%`, height: v > 0 ? `max(4px, ${pct(0) - pct(v)}%)` : 0, background: color }} />
  );
  return (
    <figure className="chart">
      <div className="chart-legend" aria-hidden="true">
        <span><i style={{ background: "var(--orange)" }} />收入</span>
        <span><i style={{ background: "var(--blue)" }} />支出</span>
        <span><i className="line" style={{ background: "var(--ink)" }} />淨賺</span>
      </div>
      <div role="img" aria-label="每月收入、支出與淨賺長條圖">
        <div className="plot">
          {ticks.map((t) => <div key={t} className={`plot-line${t === 0 ? " zero" : ""}`} style={{ top: `${pct(t)}%` }}><span className="plot-tick">{short(t)}</span></div>)}
          <div className="plot-cols">
            {rows.map((r) => (
              <div key={r.month} className="plot-col">
                {bar(r.income, "var(--orange)", `${r.month} 月收入 ${fmt(r.income)}`)}
                {bar(r.expense, "var(--blue)", `${r.month} 月支出 ${fmt(r.expense)}`)}
              </div>
            ))}
          </div>
          {hasData ? (
            <svg className="plot-net" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={rows.map((r, i) => `${((i + 0.5) / rows.length) * 100},${pct(r.net)}`).join(" ")} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          ) : null}
        </div>
        <div className="plot-x">{rows.map((r) => <span key={r.month}>{r.month}</span>)}</div>
      </div>
      <details className="chart-table">
        <summary>看每月數字</summary>
        <div className="table-wrap flat">
        <table className="table mini">
          <thead><tr><th>月</th><th>收入</th><th>支出</th><th>淨賺</th></tr></thead>
          <tbody>
            {rows.filter((r) => r.income || r.expense).map((r) => (
              <tr key={r.month}><td>{r.month} 月</td><td>{signedNumber(r.income)}</td><td className="neg">{signedNumber(-r.expense)}</td><td>{signedNumber(r.net)}</td></tr>
            ))}
          </tbody>
        </table>
        </div>
      </details>
    </figure>
  );
}

/** 每個分類固定一個顏色，換年度或少一類也不會跑掉。 */
const PART_COLORS: Record<string, string> = { 票房: "var(--orange)", 會員: "var(--amber)", 周邊: "var(--blue)", 贊助: "var(--indigo)", 其他: "var(--cream-2)" };
const partColor = (name: string) => PART_COLORS[name] ?? PART_COLORS["其他"];

/** 收入組成：一條堆疊橫條＋逐項金額與百分比。 */
export function CompositionChart({ parts, total }: { parts: { name: string; amount: number; pct: number }[]; total: number }) {
  return (
    <figure className="chart">
      <div className="stack-bar" role="img" aria-label="收入組成堆疊條">
        {parts.map((p) => <i key={p.name} style={{ flex: `${Math.max(p.pct, 0)} 1 0`, background: partColor(p.name) }} title={`${p.name} ${fmt(p.amount)}（${p.pct.toFixed(1)}%）`} />)}
      </div>
      <ul className="part-list">
        {parts.map((p) => (
          <li key={p.name}>
            <i style={{ background: partColor(p.name) }} />
            <span>{p.name}</span>
            <b>{money(p.amount)}</b>
            <small>{p.pct.toFixed(1)}%</small>
          </li>
        ))}
        <li><i /><span>合計</span><b>{money(total)}</b><small /></li>
      </ul>
    </figure>
  );
}

/** 付費會員：月訂閱與年訂閱有效各一根（分開、不堆疊）；逐月數字表預設收合（spec finance-overview）。 */
export function MembershipChart({ rows, partialMonth }: { rows: MembershipMonth[]; partialMonth: string | null }) {
  const top = niceMax(Math.max(1, ...rows.map((r) => Math.max(r.monthly, r.annualActive))));
  const label = (m: string) => `${Number(m.slice(5, 7))}${m === partialMonth ? "*" : ""}`;
  const bar = (v: number, color: string, title: string) => <i title={title} style={{ bottom: 0, height: v > 0 ? `max(4px, ${(v / top) * 100}%)` : 0, background: color }} />;
  return (
    <figure className="chart">
      <div className="chart-legend" aria-hidden="true">
        <span><i style={{ background: "var(--orange)" }} />月訂閱（當月成功扣款）</span>
        <span><i style={{ background: "var(--indigo)" }} />年訂閱有效（12 個月內扣款）</span>
      </div>
      <div role="img" aria-label="每月付費會員扣款數長條圖">
        <div className="plot">
          {[0, top / 2, top].filter(Number.isInteger).map((t) => <div key={t} className={`plot-line${t === 0 ? " zero" : ""}`} style={{ top: `${(1 - t / top) * 100}%` }}><span className="plot-tick">{t}</span></div>)}
          <div className="plot-cols">
            {rows.map((r) => (
              <div key={r.month} className="plot-col">
                {bar(r.monthly, "var(--orange)", `${label(r.month)} 月，月訂閱 ${r.monthly}`)}
                {bar(r.annualActive, "var(--indigo)", `${label(r.month)} 月，年訂閱有效 ${r.annualActive}`)}
              </div>
            ))}
          </div>
        </div>
        <div className="plot-x">{rows.map((r) => <span key={r.month}>{label(r.month)}</span>)}</div>
      </div>
      <details className="chart-table">
        <summary>看每月數字</summary>
        <div className="table-wrap flat">
        <table className="table mini">
          <thead><tr><th>月份</th><th>月訂閱</th><th>年訂閱有效</th><th>新增年訂閱</th><th>合計</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <td>{r.month.slice(0, 4)}/{label(r.month)}</td><td>{r.monthly}</td><td>{r.annualActive}</td><td>{r.annualNew}</td>
                <td>{r.month === partialMonth ? "—" : r.monthly + r.annualActive}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </details>
    </figure>
  );
}
