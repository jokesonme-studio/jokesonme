// 「我的錢」：首頁與「錢」最上面共用同一塊，數字也來自同一個函式（lib/finance/calc.ts 的 myMoney）。
import Link from "next/link";
import { Character } from "@/components/character";
import { IconChevron } from "@/components/icons";
import type { MyMoney } from "@/lib/finance/calc";
import { money, signedMoney } from "@/lib/finance/format";

const day = (iso: string, year: string) => `${iso.startsWith(year) ? "" : `${iso.slice(0, 4)}/`}${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

export default function MyMoneyTile({ mine, link = false }: { mine: MyMoney; link?: boolean }) {
  const yearEnd = mine.member === "傑哥"; // 傑哥年底一次領
  return (
    <section className="tile t-indigo my-money" aria-labelledby="my-money">
      <div className="tile-head">
        <h2 id="my-money">我的錢</h2>
        {link ? <Link className="more" href="/finance">看全部的錢<IconChevron className="chev" /></Link> : null}
      </div>
      <div className="my-main">
        <div><p className="dim">{yearEnd ? "還沒領（年底一次領）" : "還沒領"}</p><p className="my-figure">{money(mine.owed)}</p></div>
        <Character member={mine.member} mood={mine.owed > 0 ? "wow" : "laugh"} />
      </div>
      {mine.earned > 0 ? <span className="progress" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, (mine.received / mine.earned) * 100))}%` }} /></span> : null}
      <dl>
        {mine.prior.length ? <div><dt>{mine.year} 年還沒領</dt><dd>{money(Math.max(0, mine.unpaid))}</dd></div> : null}
        {mine.prior.map((p) => <div key={p.year}><dt>{p.year} 年還沒領</dt><dd>{money(p.amount)}</dd></div>)}
        <div><dt>{mine.earned < 0 ? `${mine.year} 年目前是負的` : `${mine.year} 年賺了`}</dt><dd>{signedMoney(mine.earned)}</dd></div>
        <div><dt>{mine.year} 年已經領了</dt><dd>{money(mine.received)}</dd></div>
        {mine.advance !== 0 ? <div><dt>{mine.advance > 0 ? "代墊還沒拿回" : "代墊多還了"}</dt><dd>{money(Math.abs(mine.advance))}</dd></div> : null}
        {mine.unpaid < 0 && mine.received > 0 ? <div><dt>多領了</dt><dd>{money(mine.received - Math.max(0, mine.earned))}</dd></div> : null}
      </dl>
      <p className="dim">{mine.lastPayout ? `上次出款 ${day(mine.lastPayout, mine.year)}` : "還沒有出款紀錄"}</p>
    </section>
  );
}
