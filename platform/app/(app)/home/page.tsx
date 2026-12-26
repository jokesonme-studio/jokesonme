import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { displayName } from "@/lib/auth/users";
import { KIND_LABEL, loadAgenda } from "@/lib/calendar/agenda";
import { characterOf } from "@/lib/characters";
import { addDays, formatMonthDay, formatTaipeiDateTime, todayInTaipei } from "@/lib/dates";
import { myMoney, yearsOf } from "@/lib/finance/calc";
import { listLedger, listTransactions } from "@/lib/finance/data";
import { myWeek } from "@/lib/home";
import { loadShows, loadTodos, loadTurn } from "@/lib/home-data";
import { listIdeas } from "@/lib/ideas";
import { captureNext } from "@/lib/capture";
import { parseNoteCard } from "@/lib/note-filter";
import { showTitle } from "@/lib/show-name";
import { daysBetween, pickableShows, seriesOf } from "@/lib/shows";
import Bubble from "@/components/bubble";
import { Character, Face, Figure } from "@/components/character";
import { IconChevron, IconMic, IconToolbox } from "@/components/icons";
import MyMoneyTile from "@/components/my-money";
import TurnList from "@/components/turn-list";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const weekday = (iso: string) => WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()];

/** 某一塊讀不到就不顯示那一塊，不讓整個首頁壞掉。 */
const orNull = <T,>(what: string, p: Promise<T>): Promise<T | null> => p.catch((err) => { console.error(`[首頁] ${what}讀取失敗`, err); return null; });

// 首頁（spec home-dashboard）：只放跟登入的人自己有關的事。我的錢 → 輪到你 → 下一場 → 你的這七天 → 你最近的筆記。
// 全團的東西在各自的頁面：大家手上在「待辦」、上片在「行程」、Oen 待核准與財務提醒在「錢」。
export default async function HomePage({ searchParams }: PageProps<"/home">) {
  const me = await requirePage("todos", captureNext("/home", await searchParams));
  const actor = `user:${me.id}` as const;
  const today = todayInTaipei();
  const end = addDays(today, 6);
  const [shows, todos, turn, agenda, ledger, ideas] = await Promise.all([
    loadShows(me.id), loadTodos(me.id), loadTurn(me.id, me.role!, { withPr: true }),
    orNull("行程", loadAgenda(actor, today, end)), orNull("收支", Promise.all([listTransactions(actor), listLedger(actor, "settlements"), listLedger(actor, "advance_repayments")])), orNull("筆記", listIdeas(actor, {})),
  ]);
  const { next } = pickableShows(shows, today);
  const days = next ? daysBetween(today, next.performanceDate!) : 0;
  const open = todos.filter((t) => !t.doneAt && t.assignees.includes(me.id));
  const prep = next ? open.filter((t) => t.show?.id === next.id).length : 0;
  const week = agenda ? myWeek(agenda.days, open, today) : null;
  const soon = week?.flatMap(({ d, items }) => items.map((i) => ({ ...i, d }))).slice(0, 3) ?? [];
  const year = today.slice(0, 4);
  const [txs, settlements, repayments] = ledger ?? [[], [], []];
  const mine = ledger ? myMoney(txs, settlements, repayments, yearsOf([...txs, ...settlements, ...repayments], year), year, me.member_name) : null;
  const notes = (ideas ?? []).filter((i) => i.authorUserId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2);

  return (
    <main className="page">
      <header className="topbar greet">
        <h1 className="page-title">嗨，<span className="greet-name">{displayName(me)}</span></h1>
        <span className="wavy desk-only">{formatMonthDay(today)}</span>
        <nav className="quick mobile-only" aria-label="其他入口">
          <Link href="/shows"><IconMic />演出</Link>
          <Link href="/tools"><IconToolbox />工具</Link>
          <Link href="/me" className="quick-me" aria-label={`${displayName(me)}的帳號`}><Character member={me.member_name} /></Link>
        </nav>
      </header>
      <div className="home-grid">
        <div className="col">
          {mine ? <MyMoneyTile mine={mine} link /> : null}
          <TurnList items={turn} today={today} />
          {ideas ? (
            <section className="tile home-notes">
              <div className="tile-head"><h2>你最近的筆記</h2><Link className="more" href="/ideas">筆記<IconChevron className="chev" /></Link></div>
              {notes.length ? notes.map((n) => {
                const card = parseNoteCard(n.text);
                return (
                  <Link key={n.id} href={`/ideas?note=${n.id}`} className="say">
                    <Figure {...characterOf(me.member_name)} mood="wow" />
                    <span className="say-text"><b className="clamp-2">{card.title || card.body}</b><small>{formatTaipeiDateTime(n.createdAt)}</small></span>
                  </Link>
                );
              }) : <p className="tile-text">你還沒寫過筆記，想到什麼就按「記一筆」</p>}
            </section>
          ) : null}
        </div>
        <div className="col">
          {next ? (
            <Bubble href={`/shows/${next.id}`} tail="r" className="hero">
              <p>下一場是{seriesOf(next)}</p>
              <div className="hero-mid">
                <div>
                  <h2 className="hero-title">{showTitle(next.name)}</h2>
                  {days > 0 ? <p className="hero-count"><b>{days}</b>天後</p> : <p className="hero-count word"><b>就是今天</b></p>}
                </div>
                <Face mood={days < 14 ? "wow" : "happy"} />
              </div>
              <p className="hero-when">{formatMonthDay(next.performanceDate!)}{next.startTime ? ` ${next.startTime}` : ""}{next.venue ? <span>・{next.venue}</span> : null}</p>
              <p>{prep ? `你還有 ${prep} 件要準備` : "你沒有要準備的事"}</p>
            </Bubble>
          ) : (
            <Link href="/shows" className="tile t-orange tile-link"><h2>還沒排下一場演出</h2><p>到「演出」補上日期，這裡就會開始倒數</p></Link>
          )}
          {week ? (
            <div className="peek-box">
              <div className="peek" aria-hidden="true"><Figure shape="jelly" tone="orange" mood="wow" /><Figure shape="egg" tone="blue" mood="sleep" /><Figure shape="dome" tone="orange" mood="laugh" /></div>
              <section className="tile t-amber">
                <div className="tile-head"><h2>你的這七天</h2><Link className="more" href="/calendar">行程<IconChevron className="chev" /></Link></div>
                <div className="week">
                  {week.map(({ d, items }) => (
                    <Link key={d} href={`/calendar?m=${d.slice(0, 7)}&d=${d}`} className={d === today ? "now" : undefined} aria-label={`${formatMonthDay(d)}，${items.length ? items.map((i) => `${KIND_LABEL[i.kind]}：${i.title}`).join("、") : "沒有安排"}`}>
                      {weekday(d)}<b>{Number(d.slice(8))}</b><span className="dots">{items.slice(0, 3).map((i, n) => <i key={n} className={`k-${i.kind}`} />)}</span>
                    </Link>
                  ))}
                </div>
                {soon.length ? <ul className="week-list">{soon.map((i, n) => <li key={n}><b>{i.d === today ? "今天" : `週${weekday(i.d)}`}{i.time ? ` ${i.time}` : ""}</b><span>{i.kind === "todo" ? `截止：${i.title}` : i.title}</span></li>)}</ul> : <p className="week-list">這七天沒有安排</p>}
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
