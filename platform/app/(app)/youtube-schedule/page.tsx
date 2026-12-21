// 最後更新：2026-12-21
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增 YouTube 頻道影片排程頁：重點摘要卡、篩選切換（?f=）、14 週每週三上片排程清單、3/17 空窗期補片方案、資料來源說明。
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import {
  GAP_OPTIONS, SCHEDULE_FILTERS, SCHEDULE_PRINCIPLE, SCHEDULE_SOURCE, SCHEDULE_SUMMARY,
  parseScheduleFilter, scheduleByFilter, scheduleCounts, type ScheduleWeek,
} from "@/lib/youtube-schedule";
import TopBar from "@/components/top-bar";

// YouTube 頻道影片排程（/youtube-schedule）：靜態內容，不讀資料庫。權限比照商演合作，沿用 planning 區域。
// 篩選用網址參數 ?f=（all／scheduled／upcoming／gap），伺服器端直接渲染，不需要 client 元件。
export default async function YoutubeSchedulePage({ searchParams }: PageProps<"/youtube-schedule">) {
  const me = await requirePage("planning", "/youtube-schedule");
  const sp = await searchParams;
  const filter = parseScheduleFilter(sp.f);
  const counts = scheduleCounts();
  const weeks = scheduleByFilter(filter);

  return (
    <main className="page">
      <TopBar me={me} title="YouTube 頻道影片排程" sub={`每週三上片，共 ${counts.all} 週（2026/12/23～2027/03/24）`} />
      <div className="content">
        <div className="yt-summary">
          {SCHEDULE_SUMMARY.map((c) => (
            <div key={c.key} className={`card yt-sum${c.tone ? ` ${c.tone}` : ""}`}>
              <span className="yt-sum-label">{c.label}</span>
              <b className="yt-sum-value">{c.value}</b>
              <span className="yt-sum-sub">{c.sub}</span>
            </div>
          ))}
        </div>

        <div className="section"><h2>14 週每週三上片排程</h2><span>{weeks.length} 筆</span></div>
        <nav className="filter-chips" aria-label="篩選">
          {SCHEDULE_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? "/youtube-schedule" : `/youtube-schedule?f=${f.key}`}
              className={f.key === filter ? "on" : undefined}
              aria-current={f.key === filter ? "true" : undefined}
              scroll={false}
            >
              {f.label}（{counts[f.key]}）
            </Link>
          ))}
        </nav>

        <ol className="yt-list">
          {weeks.map((w) => <WeekRow key={w.no} w={w} />)}
        </ol>

        <section id="gap-options" className="deal-anchor">
          <div className="section"><h2>3/17 空窗期補片方案</h2><span>{GAP_OPTIONS.length} 個方案</span></div>
          <div className="card">
            <ol className="deal-list">
              {GAP_OPTIONS.map((o) => <li key={o.no}><b>{o.title}</b>：{o.detail}</li>)}
            </ol>
          </div>
        </section>

        <p className="yt-source">
          資料來源：{SCHEDULE_SOURCE}。<br />原則：{SCHEDULE_PRINCIPLE}
        </p>
      </div>
    </main>
  );
}

function WeekRow({ w }: { w: ScheduleWeek }) {
  return (
    <li className={`card yt-row${w.highlight ? ` ${w.highlight}` : ""}`}>
      <div className="yt-row-head">
        <span className="yt-no">{w.no}</span>
        <b className="yt-date">{w.dateLabel}</b>
        <span className={`yt-status ${w.tone}`}>{w.status}</span>
        {w.highlight === "focus" ? <span className="yt-flag">焦點</span> : null}
        {w.highlight === "gap" ? <span className="yt-flag gap">空窗</span> : null}
      </div>
      <p className="yt-title">{w.title}</p>
      <div className="meta"><span className="tag">{w.series}</span></div>
      <p className="deal-line"><b>備註</b>{w.note}</p>
    </li>
  );
}
