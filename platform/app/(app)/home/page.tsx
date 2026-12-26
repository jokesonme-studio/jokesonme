import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { displayName } from "@/lib/auth/users";
import { KIND_LABEL, loadAgenda } from "@/lib/calendar/agenda";
import { characterOf, moodOf } from "@/lib/characters";
import { addDays, formatMonthDay, formatTaipeiDateTime, todayInTaipei } from "@/lib/dates";
import { MEMBERS, myMoney, yearsOf, yearSummary } from "@/lib/finance/calc";
import { listLedger, listTransactions } from "@/lib/finance/data";
import { signedMoney } from "@/lib/finance/format";
import { financeSchedule } from "@/lib/finance/schedule";
import { loadShows, loadTodos, loadTurn } from "@/lib/home-data";
import { listIdeas } from "@/lib/ideas";
import { parseNoteCard } from "@/lib/note-filter";
import { showTitle } from "@/lib/show-name";
import { daysBetween, pickableShows, seriesOf } from "@/lib/shows";
import { listUsers } from "@/lib/todos";
import { nextUpload } from "@/lib/youtube-schedule";
import Bubble from "@/components/bubble";
import { Character, Face, Figure } from "@/components/character";
import FinanceSchedule from "@/components/finance-schedule";
import { IconCalendar, IconChevron, IconToolbox } from "@/components/icons";
import MyMoneyTile from "@/components/my-money";
import TurnList from "@/components/turn-list";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const weekday = (iso: string) => WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()];

/** 某一塊讀不到就不顯示那一塊，不讓整個首頁壞掉。 */
const orNull = <T,>(what: string, p: Promise<T>): Promise<T | null> => p.catch((err) => { console.error(`[首頁] ${what}讀取失敗`, err); return null; });

// 首頁（spec home-dashboard）：下一場 → 我的錢 → 輪到你 → 大家手上；右邊是這七天、下一支片、最新筆記。
export default async function HomePage() {
  const me = await requirePage("todos", "/home");
  const actor = `user:${me.id}` as const;
  const today = todayInTaipei();
  const end = addDays(today, 6);
  const [shows, todos, turn, users, agenda, ledger, ideas] = await Promise.all([
    loadShows(me.id), loadTodos(me.id), loadTurn(me.id, me.role!, { withPr: true }), listUsers(actor),
    orNull("行程", loadAgenda(actor, today, end)), orNull("收支", Promise.all([listTransactions(actor), listLedger(actor, "settlements"), listLedger(actor, "advance_repayments")])), orNull("筆記", listIdeas(actor, {})),
  ]);
  const { next } = pickableShows(shows, today);
  const days = next ? daysBetween(today, next.performanceDate!) : 0;
  const open = todos.filter((t) => !t.doneAt);
  const crew = MEMBERS.map((name) => {
    const ids = new Set(users.filter((u) => u.member_name === name).map((u) => u.id));
    const mine = open.filter((t) => t.assignees.some((a) => ids.has(a)));
    return { name, count: mine.length, mood: moodOf({ overdue: mine.filter((t) => t.dueDate && t.dueDate < today).length, open: mine.length }) };
  });
  const week = agenda ? Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i); return { d, items: agenda.days.get(d) ?? [] }; }) : null;
  const soon = week?.flatMap(({ d, items }) => items.map((i) => ({ ...i, d }))).slice(0, 3) ?? [];
  const year = today.slice(0, 4);
  const [txs, settlements, repayments] = ledger ?? [[], [], []];
  const mine = ledger ? myMoney(txs, settlements, repayments, yearsOf([...txs, ...settlements, ...repayments], year), year, me.member_name) : null;
  const studio = ledger ? yearSummary(txs, year) : null;
  const film = nextUpload(today);
  const note = ideas?.length ? ideas.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)) : null;
  const author = users.find((u) => u.id === note?.authorUserId);
  const card = note ? parseNoteCard(note.text) : null;
  const schedule = financeSchedule(today, shows.map((s) => ({ name: s.name, type: s.type, series: seriesOf(s), performanceDate: s.performanceDate, kind: s.kind }))).filter((e) => e.days !== null);

  return (
    <main className="page">
      <header className="topbar greet">
        <h1 className="page-title">嗨，<span className="greet-name">{displayName(me)}</span></h1>
        <span className="wavy desk-only">{formatMonthDay(today)}</span>
        <nav className="quick mobile-only" aria-label="其他入口">
          <Link href="/calendar"><IconCalendar />行程</Link>
          <Link href="/tools"><IconToolbox />工具</Link>
          <Link href="/me" className="quick-me" aria-label={`${displayName(me)}的帳號`}><Character member={me.member_name} /></Link>
        </nav>
      </header>
      <div className="home-grid">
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
            </Bubble>
          ) : (
            <Link href="/shows" className="tile t-orange tile-link"><h2>還沒排下一場演出</h2><p>到「演出」補上日期，這裡就會開始倒數</p></Link>
          )}
          {mine ? <MyMoneyTile mine={mine} link /> : studio ? (
            <Link href="/finance" className="tile t-indigo tile-link tile-head flat"><div><h2>{year} 年大家淨賺</h2><p className="my-figure">{signedMoney(studio.netProfit)}</p></div><Face mood={studio.netProfit < 0 ? "worry" : "laugh"} /></Link>
          ) : null}
          <TurnList items={turn} today={today} />
          <section className="tile">
            <h2>大家手上</h2>
            <ul className="crew">
              {crew.map((c) => <li key={c.name}><Character member={c.name} mood={c.mood} /><b>{c.name}</b><span className="dim">{c.count ? `${c.count} 件` : "沒事"}</span></li>)}
            </ul>
          </section>
        </div>
        <div className="col">
          {week ? (
            <div className="peek-box">
              <div className="peek" aria-hidden="true"><Figure shape="jelly" tone="orange" mood="wow" /><Figure shape="egg" tone="blue" mood="sleep" /><Figure shape="dome" tone="orange" mood="laugh" /></div>
              <section className="tile t-amber">
                <div className="tile-head"><h2>這七天</h2><Link className="more" href="/calendar">行程<IconChevron className="chev" /></Link></div>
                <div className="week">
                  {week.map(({ d, items }) => (
                    <Link key={d} href={`/calendar?m=${d.slice(0, 7)}&d=${d}`} className={d === today ? "now" : undefined} aria-label={`${formatMonthDay(d)}，${items.length ? items.map((i) => `${KIND_LABEL[i.kind]}：${i.title}`).join("、") : "沒有安排"}`}>
                      {weekday(d)}<b>{Number(d.slice(8))}</b><span className="dots">{items.slice(0, 3).map((i, n) => <i key={n} className={`k-${i.kind}`} />)}</span>
                    </Link>
                  ))}
                </div>
                {soon.length ? <ul className="soon">{soon.map((i, n) => <li key={n}><b>{i.d === today ? "今天" : `週${weekday(i.d)}`}{i.time ? ` ${i.time}` : ""}</b><span>{i.kind === "video" ? `上片：${i.title}` : i.title}</span></li>)}</ul> : <p className="soon">這七天沒有安排</p>}
              </section>
            </div>
          ) : null}
          <Link href="/youtube-schedule" className="tile tile-link tile-head flat">
            <div><h3>下一支片</h3>{film ? <p className="tile-text">{film.title}<b>{formatMonthDay(film.date)}</b></p> : <p className="tile-text">還沒排新的片</p>}</div>
            <Face mood={film ? "wow" : "sleep"} />
          </Link>
          {note && card ? (
            <section className="tile">
              <div className="tile-head"><h2>最新筆記</h2><Link className="more" href="/ideas">筆記<IconChevron className="chev" /></Link></div>
              <Link href={`/ideas?note=${note.id}`} className="say">
                <Figure {...characterOf(author?.member_name)} mood="wow" />
                <span className="say-text"><b className="clamp-2">{card.title || card.body}</b><small>{displayName(author)}・{formatTaipeiDateTime(note.createdAt)}</small></span>
              </Link>
            </section>
          ) : null}
          {schedule.length ? <FinanceSchedule events={schedule} /> : null}
        </div>
      </div>
    </main>
  );
}
