import Empty from "@/components/empty";
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { listShows, pickableShows, seriesOf } from "@/lib/shows";
import { applyFilter, listTodos } from "@/lib/todos";
import { countPendingLines } from "@/lib/finance/oen";
import { financeSchedule } from "@/lib/finance/schedule";
import { dueUrgency, formatDueStatus, formatMonthDay, todayInTaipei } from "@/lib/dates";
import { listTickets } from "@/lib/tickets/data";
import { turnFor } from "@/lib/tickets/turn";
import { ticketLabel } from "@/lib/tickets/flow";
import { mergedPrs } from "@/lib/tickets/github";
import TopBar from "@/components/top-bar";
import NextShow from "@/components/next-show";
import DateBadge from "@/components/date-badge";
import FinanceSchedule from "@/components/finance-schedule";
import { IconChevron } from "@/components/icons";

// 首頁（2026-11-03 改版）：下一場（與之後幾場）、財務時程、待確認數、我的待辦摘要。待辦清單從這裡的「全部待辦」進。
// 2026-11-22 加「輪到你的開發票」（spec dev-tickets「My turn list」）：沒有輪到自己的票就不顯示這一區。
export default async function HomePage() {
  const me = await requirePage("todos", "/home");
  const actor = `user:${me.id}` as const;
  const [shows, todos, pending, tickets] = await Promise.all([
    listShows(actor), listTodos(actor), countPendingLines(actor).catch(() => 0), listTickets(actor).catch(() => []),
  ]);
  const myTurn = tickets.map((t) => ({ t, turn: turnFor(t, me) })).filter((x) => x.turn !== null).sort((a, b) => a.t.number - b.t.number);
  const merged = myTurn.some((x) => x.turn === "develop") ? await mergedPrs() : new Map();
  const today = todayInTaipei();
  const { next, upcoming } = pickableShows(shows, today);
  const schedule = financeSchedule(today, shows.map((s) => ({ name: s.name, type: s.type, series: seriesOf(s), performanceDate: s.performanceDate, kind: s.kind })));
  const open = todos.filter((t) => !t.doneAt);
  const mine = applyFilter(open, "mine", me.id).sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const overdue = mine.filter((t) => t.dueDate && t.dueDate < today).length;
  const openCount = (id: string) => open.filter((t) => t.show?.id === id).length;

  return (
    <main className="page">
      <TopBar me={me} title="首頁" sub={formatMonthDay(today)} />
      <div className="content">
        {next ? (
          <NextShow show={next} today={today} todos={todos} />
        ) : (
          <Link href="/shows" className="card link-row"><span className="row-main">還沒排下一場演出，到演出補日期</span><IconChevron className="chev" /></Link>
        )}
        {upcoming.length > 1 ? (
          <section>
            <div className="section"><h2>之後</h2><Link href="/shows">演出 <IconChevron className="chev" /></Link></div>
            {upcoming.slice(1, 4).map((s) => (
              <Link key={s.id} href={`/shows/${s.id}`} className="card show-row">
                <DateBadge date={s.performanceDate} />
                <span className="show-row-main">
                  <span className="show-row-name">{s.name}</span>
                  <span className="meta"><span>{formatMonthDay(s.performanceDate!)}</span><span>{seriesOf(s)}</span><span>待辦 {openCount(s.id)}</span></span>
                </span>
                <IconChevron className="chev" />
              </Link>
            ))}
          </section>
        ) : null}

        <div className="section"><h2>財務時程</h2><Link href="/finance">財務 <IconChevron className="chev" /></Link></div>
        <FinanceSchedule events={schedule} />
        <Link className="card link-row" href="/finance/inbox">
          <span className="row-main"><b>待確認 {pending} 筆</b><span className="meta">{pending ? "Oen 明細等待核准入帳" : "沒有待確認的 Oen 明細"}</span></span>
          <IconChevron className="chev" />
        </Link>

        {myTurn.length ? (
          <section>
            <div className="section"><h2>輪到你的開發票</h2><Link href="/tickets?mine=1">開發 <IconChevron className="chev" /></Link></div>
            {myTurn.map(({ t, turn }) => {
              const pr = turn === "develop" ? merged.get(t.number) : undefined;
              return (
                <Link key={t.id} href={`/tickets?t=${t.number}`} className="card show-row">
                  <span className="show-row-main">
                    <span className="show-row-name"><span className="tk-no">{ticketLabel(t.number)}</span> {t.title}</span>
                    <span className="meta">
                      {turn === "review" ? <span className="due soon">等你驗收</span> : pr ? <span className="due soon">PR #{pr.number} 已合併，部署後按交付</span> : <span>你認領、開發中</span>}
                    </span>
                  </span>
                  <IconChevron className="chev" />
                </Link>
              );
            })}
          </section>
        ) : null}

        <section>
          <div className="section"><h2>我的待辦</h2><Link href="/todos?f=all">全部待辦 <IconChevron className="chev" /></Link></div>
          {mine.length === 0 ? <Empty>你目前沒有待辦。</Empty> : mine.slice(0, 6).map((t) => (
            <Link key={t.id} href={`/todos?t=${t.id}`} className="card show-row">
              <span className="show-row-main">
                <span className="show-row-name">{t.title}</span>
                <span className="meta">{t.show ? <span>{t.show.name}</span> : null}{t.dueDate ? <span className={`due ${dueUrgency(t.dueDate, today, false)}`}>{formatDueStatus(t.dueDate, today, false)}</span> : null}</span>
              </span>
              <IconChevron className="chev" />
            </Link>
          ))}
          {mine.length > 6 || overdue ? <Link className="toggle-done" href="/todos">{overdue ? `${overdue} 件已逾期・` : ""}看我的全部 {mine.length} 件</Link> : null}
        </section>
      </div>
    </main>
  );
}
