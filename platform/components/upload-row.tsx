// 一支片一列：哪天、哪支、來自哪一場、狀態。上片規劃與演出頁共用。
import { formatMonthDay } from "@/lib/dates";
import type { ScheduleWeek, UploadStatus } from "@/lib/youtube-schedule";

const TONE: Record<UploadStatus, string> = { 已上片: " blue", 剪輯中: " indigo", 待剪: "", 重點片: " amber", 缺片: " orange" };

export default function UploadRow({ w, status, detail = false }: { w: ScheduleWeek; status: UploadStatus; detail?: boolean }) {
  const [date, day] = formatMonthDay(w.date).split("（");
  return (
    <li>
      <span className="upload-date"><b>{date}</b>（{day}</span>
      <span className="row-main"><b>{w.title}</b><small>{w.series}</small>{detail && w.note ? <small>{w.note}</small> : null}</span>
      <span className={`tag${TONE[status]}`}>{status}</span>
    </li>
  );
}
