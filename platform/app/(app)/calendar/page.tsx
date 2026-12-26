// 月曆（spec team-calendar「Calendar page with three layers」、workspace-grouping「Uploads appear on the calendar」）：
// 演出（公開日曆、唯讀）、內部行程、上片（唯讀）。待辦不放行事曆（2026-12-21 Jesse）。
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { KIND_LABEL, loadAgenda } from "@/lib/calendar/agenda";
import { monthGrid, shiftMonth } from "@/lib/calendar/days";
import type { AgendaItem } from "@/lib/calendar/uploads";
import { formatMonthDay, formatTaipeiStamp, todayInTaipei } from "@/lib/dates";
import Bubble from "@/components/bubble";
import { CaptureButton } from "@/components/capture";
import { Face } from "@/components/character";
import TopBar from "@/components/top-bar";
import { IconChevron, IconChevronLeft, IconPlus } from "@/components/icons";
import { removeEvent, saveEvent } from "./actions";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const sp = await searchParams;
  const me = await requirePage("planning", "/calendar");
  const today = todayInTaipei();
  const month = typeof sp.m === "string" && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : today.slice(0, 7);
  const grid = monthGrid(month);
  const picked = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) && grid.includes(sp.d) ? sp.d : today.startsWith(month) ? today : `${month}-01`;
  const { days, events, feed } = await loadAgenda(`user:${me.id}`, grid[0], grid.at(-1)!);
  const dayItems = days.get(picked) ?? [];
  const editing = typeof sp.edit === "string" ? events.find((e) => e.id === sp.edit) : undefined;
  const sheetOpen = sp.new === "1" || editing;
  const err = typeof sp.err === "string" ? sp.err : undefined;
  const [y, m] = month.split("-").map(Number);
  const href = (q: Record<string, string>) => `/calendar?${new URLSearchParams({ m: month, d: picked, ...q })}`;
  const dayBody = (
    <>
      <div className="tile-head"><h2><b>{Number(picked.slice(5, 7))}/{Number(picked.slice(8))}</b>（{WEEK[new Date(`${picked}T00:00:00Z`).getUTCDay()]}）</h2><Face mood={dayItems.length ? "happy" : "sleep"} /></div>
      {dayItems.length ? <ul className="rows">{dayItems.map((i, n) => <DayRow key={n} item={i} href={i.kind === "event" ? href({ edit: i.id! }) : i.href} />)}</ul> : <p>這天沒事，休息一下</p>}
      <CaptureButton className={`btn btn-sm ${dayItems.length ? "btn-white" : "btn-orange"}`} kind="event" date={picked}><IconPlus />加行程</CaptureButton>
    </>
  );

  return (
    <main className="page">
      <TopBar title="行程" section="calendar" path="/calendar" />
      <div className="cal-split">
        <section className="tile t-amber cal">
          {feed.status === "stale" ? <div className="notice bad">演出資料停在 {formatTaipeiStamp(feed.fetchedAt)}</div> : null}
          {feed.status === "missing" ? <div className="notice bad">演出資料讀不到，目前只顯示內部行程與上片。</div> : null}
          <div className="cal-nav">
            <Link className="btn btn-white btn-sm" href={`/calendar?m=${shiftMonth(month, -1)}`} aria-label="上個月" scroll={false}><IconChevronLeft /></Link>
            <h2>{y} 年 {m} 月</h2>
            <Link className="btn btn-white btn-sm" href={`/calendar?m=${shiftMonth(month, 1)}`} aria-label="下個月" scroll={false}><IconChevron /></Link>
          </div>
          <div className="cal-grid">
            {WEEK.map((w) => <div key={w} className="cal-wd" aria-hidden="true">{w}</div>)}
            {grid.map((d) => {
              const items = days.get(d) ?? [];
              const first = items[0];
              const cls = ["cal-day", d.startsWith(month) ? "" : "out", d === today ? "today" : "", d === picked ? "on" : "", first ? `has-${first.kind}` : ""].filter(Boolean).join(" ");
              return (
                <Link key={d} href={`/calendar?m=${month}&d=${d}`} className={cls} scroll={false} aria-current={d === picked ? "date" : undefined}
                  aria-label={`${formatMonthDay(d)}${d === today ? "，今天" : ""}，${items.length ? items.map((i) => `${KIND_LABEL[i.kind]}：${i.title}`).join("、") : "沒有安排"}`}>
                  <span className="cal-num">{Number(d.slice(8))}</span>
                  {first ? <span className={`cal-pill ${first.kind}`}><em>{first.title}</em></span> : null}
                  {items.length > 1 ? <span className="cal-more desk-only">＋{items.length - 1}</span> : null}
                </Link>
              );
            })}
          </div>
          <p className="cal-legend"><span><i className="show" />演出</span><span><i className="event" />內部行程</span><span><i className="video" />上片</span></p>
        </section>
        {dayItems.length ? <Bubble tone="blue" className="day-card">{dayBody}</Bubble> : <section className="tile day-card">{dayBody}</section>}
      </div>

      {sheetOpen ? (
        <div className="sheet-backdrop">
          <Link href={href({})} aria-label="關閉" style={{ position: "absolute", inset: 0 }} />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="event-sheet" style={{ position: "relative" }}>
            <h2 id="event-sheet">{editing ? "編輯內部行程" : "新增內部行程"}</h2>
            <p className="meta" style={{ marginBottom: 12 }}>只存在平台，不會出現在觀眾看的演出日曆。</p>
            {err ? <div className="notice" role="alert">{err}</div> : null}
            <form action={saveEvent}>
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <label className="field"><span>標題</span><input className="input" name="title" required maxLength={100} defaultValue={editing?.title} placeholder="例如：討論 11 月號" /></label>
              <div className="cal-form-row">
                <label className="field"><span>日期</span><input className="input" type="date" name="date" required defaultValue={editing?.date ?? picked} /></label>
                <label className="field"><span>時間（選填）</span><input className="input" type="time" name="time" defaultValue={editing?.time ?? ""} /></label>
              </div>
              <label className="field"><span>備註（選填）</span><textarea className="input" name="notes" rows={3} maxLength={1000} defaultValue={editing?.notes} /></label>
              <div className="actions">
                <button className="btn btn-primary" type="submit">{editing ? "儲存" : "新增"}</button>
                <Link className="btn btn-ghost" href={href({})}>取消</Link>
              </div>
            </form>
            {editing ? (
              <form action={removeEvent} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={editing.id} />
                <input type="hidden" name="date" value={editing.date} />
                <button className="btn btn-danger" type="submit">刪除這個行程</button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}

function DayRow({ item, href }: { item: AgendaItem; href?: string }) {
  const body = <><b>{item.title}</b><small>{KIND_LABEL[item.kind]}・{item.time ?? "整天"}{item.kind === "event" ? "・點這裡修改" : ""}</small></>;
  return <li>{href ? <Link className="row-main" href={href} scroll={false}>{body}</Link> : <span className="row-main">{body}</span>}</li>;
}
