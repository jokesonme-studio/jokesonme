// 上片規劃（spec workspace-grouping「Upload plan shows which video goes out on which day」）：先說下一支，再照月份列每週哪天上哪支片。
// 內容寫在 lib/youtube-schedule.ts，首頁、月曆、演出頁讀同一份。
import { requirePage } from "@/lib/auth/current";
import { GAP_OPTIONS, nextUpload, SCHEDULE_PRINCIPLE, SCHEDULE_SOURCE, scheduleByMonth, uploadStatus, YOUTUBE_SCHEDULE } from "@/lib/youtube-schedule";
import { formatMonthDay, todayInTaipei } from "@/lib/dates";
import Bubble from "@/components/bubble";
import { CaptureButton } from "@/components/capture";
import { Face } from "@/components/character";
import TopBar from "@/components/top-bar";
import UploadRow from "@/components/upload-row";

export default async function UploadPlanPage() {
  await requirePage("planning", "/youtube-schedule");
  const today = todayInTaipei();
  const next = nextUpload(today);
  const gaps = YOUTUBE_SCHEDULE.filter((w) => uploadStatus(w, today) === "缺片" && w.date >= today);
  return (
    <main className="page">
      <TopBar title="行程" section="calendar" path="/youtube-schedule" />
      <div className="plan-grid">
        <div className="col">
          <Bubble tone="blue" className="lead">
            <div className="tile-head flat">
              {next ? <div><p>下一支 <b>{formatMonthDay(next.date)}</b></p><h2>{next.title}</h2><p className="dim">{next.series}・{uploadStatus(next, today)}</p></div>
                : <div><h2>排程用完了</h2><p className="dim">還沒排新的片</p></div>}
              <Face mood={next ? "wow" : "sleep"} />
            </div>
          </Bubble>
          {gaps.length ? (
            <section className="tile t-orange plan-gap">
              <div className="tile-head"><div><h2>{gaps.map((g) => formatMonthDay(g.date)).join("、")} 還缺一支</h2><p className="dim">可以拿這些來補</p></div><Face mood="worry" /></div>
              <ul className="rows">{GAP_OPTIONS.map((o) => <li key={o.no}><span className="row-main"><b>{o.title}</b><small>{o.detail}</small></span></li>)}</ul>
              <CaptureButton className="btn btn-primary btn-sm" kind="note">想別的</CaptureButton>
            </section>
          ) : null}
        </div>
        <div className="col plan-list">
          {scheduleByMonth().map(({ month, weeks }) => (
            <section key={month} className="tile">
              <h2>{month.slice(0, 4)} 年 {Number(month.slice(5))} 月</h2>
              <ul className="rows">{weeks.map((w) => <UploadRow key={w.date} w={w} status={uploadStatus(w, today)} detail />)}</ul>
            </section>
          ))}
          <p className="fine">{SCHEDULE_PRINCIPLE}資料來源：{SCHEDULE_SOURCE}。</p>
        </div>
      </div>
    </main>
  );
}
