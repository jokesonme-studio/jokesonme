// 演出分頁（spec show-planning-page「Shows page emphasises only the next show」）：最近兩場是色塊，其他白卡；演完與沒日期的收起來。
import Empty from "@/components/empty";
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { listPerformances, pickableShows, seriesOf, type Show } from "@/lib/shows";
import { listTodos } from "@/lib/todos";
import { formatMonthDay, todayInTaipei } from "@/lib/dates";
import { stageLabel, stageOf } from "@/lib/show-stage";
import { showTitle } from "@/lib/show-name";
import AddButton from "@/components/add-button";
import ShowFields from "@/components/show-fields";
import TopBar from "@/components/top-bar";
import { listIdeas } from "@/lib/ideas";
import { isReminderNote } from "@/lib/templates";
import { createShow } from "./actions";

const ERRORS: Record<string, string> = {
  name: "請填寫演出名稱",
  date: "月號一定要填演出日期",
  series: "請選擇類別",
  details: "開演時間格式要像 19:30，場地最多 60 字",
  dup: "已經有同名的演出",
  save: "儲存失敗，請再試一次",
};
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`;

export default async function ShowsPage({ searchParams }: PageProps<"/shows">) {
  const sp = await searchParams;
  const me = await requirePage("planning", "/shows");
  const today = todayInTaipei();
  const [shows, todos, ideas] = await Promise.all([listPerformances(`user:${me.id}`), listTodos(`user:${me.id}`), listIdeas(`user:${me.id}`, {})]);
  const { upcoming, more } = pickableShows(shows, today);
  const stats = (id: string) => {
    const mine = todos.filter((t) => t.show?.id === id);
    return { done: mine.filter((t) => t.doneAt).length, total: mine.length, notes: ideas.filter((i) => i.showId === id && !isReminderNote(i)).length };
  };
  const err = typeof sp.err === "string" ? ERRORS[sp.err] : undefined;

  return (
    <main className="page">
      <TopBar title="演出" section="shows" path="/shows" actions={<AddButton label="新增演出" href="/shows?new=1" />} />
      {upcoming.length ? (
        <div className="show-grid">{upcoming.map((s, i) => <ShowCard key={s.id} s={s} today={today} color={i < 2} {...stats(s.id)} />)}</div>
      ) : <div className="tile"><Empty>還沒有排日期的演出。點下面的演出、按編輯填日期，或新增一場。</Empty></div>}
      {more.length ? (
        <details className="more-shows">
          <summary>已演出／其他（{more.length}）</summary>
          {more.map((s) => <PastRow key={s.id} s={s} today={today} {...stats(s.id)} />)}
        </details>
      ) : null}

      {sp.new === "1" ? (
        <div className="sheet-backdrop">
          <Link href="/shows" aria-label="關閉" style={{ position: "absolute", inset: 0 }} />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="new-show" style={{ position: "relative" }}>
            <h2 id="new-show">新增演出</h2>
            {err ? <div className="notice" role="alert">{err}</div> : null}
            <form action={createShow}>
              <ShowFields />
              <div className="actions">
                <button className="btn btn-primary" type="submit">新增</button>
                <Link className="btn btn-ghost" href="/shows">取消</Link>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}

type Stats = { done: number; total: number; notes: number };

function ShowCard({ s, today, color, done, total, notes }: Stats & { s: Show; today: string; color: boolean }) {
  const series = seriesOf(s);
  return (
    <Link href={`/shows/${s.id}`} className={`tile show-card${color ? (series === "看我笑話" ? " t-orange" : " t-blue") : ""}`}>
      <span className="show-date">{md(s.performanceDate!)}</span>
      <span className="show-main">
        <small>{series}</small>
        <h2>{showTitle(s.name)}</h2>
        <span className="show-stats">
          <span className="tag">{stageLabel(stageOf(s, today))}</span>
          {total ? <span>準備 {done}/{total}</span> : null}
          <span>筆記 {notes}</span>
        </span>
      </span>
      {total ? <span className="progress" aria-hidden="true"><i style={{ width: `${(done / total) * 100}%` }} /></span> : null}
    </Link>
  );
}

function PastRow({ s, today, done, total, notes }: Stats & { s: Show; today: string }) {
  return (
    <Link href={`/shows/${s.id}`} className="past-row">
      <span className="past-date">{s.performanceDate ? md(s.performanceDate) : "未定"}</span>
      <span className="row-main">
        <b>{showTitle(s.name)}</b>
        <small>{[s.performanceDate ? `${s.performanceDate.slice(0, 4)} 年 ${formatMonthDay(s.performanceDate)}` : null, seriesOf(s), `筆記 ${notes}`, total ? `準備 ${done}/${total}` : null].filter(Boolean).join("・")}</small>
      </span>
      <span className="tag">{s.status === "archived" ? "已歸檔" : stageLabel(stageOf(s, today))}</span>
    </Link>
  );
}
