// 新增與編輯演出共用的欄位。
import { SHOW_SERIES } from "@/lib/shows";

export type ShowFieldsValue = { name: string; type: string; series: string | null; performanceDate: string | null; startTime: string | null; venue: string | null };

export default function ShowFields({ show }: { show?: ShowFieldsValue }) {
  return (
    <>
      <label className="field"><span>演出名稱</span><input className="input" name="name" required maxLength={100} defaultValue={show?.name} placeholder="例如：第 2 季 11 月號" /></label>
      <div className="cal-form-row">
        <label className="field">
          <span>類型</span>
          <select className="select" name="type" defaultValue={show?.type ?? "monthly"}>
            <option value="monthly">月號</option>
            <option value="special">專場</option>
            <option value="other">其他</option>
          </select>
        </label>
        <label className="field">
          <span>類別</span>
          <select className="select" name="series" defaultValue={show ? (show.series ?? "") : "看我笑話"} required>
            {show ? <option value="" disabled>選擇類別</option> : null}
            {SHOW_SERIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <div className="cal-form-row">
        <label className="field"><span>演出日期</span><input className="input" type="date" name="performance_date" defaultValue={show?.performanceDate ?? ""} /></label>
        <label className="field"><span>開演時間（選填）</span><input className="input" type="time" name="start_time" defaultValue={show?.startTime ?? ""} /></label>
      </div>
      <p className="pick-hint" style={{ margin: "-8px 0 14px" }}>月號一定要有日期；多場次填最晚一場。</p>
      <label className="field"><span>場地（選填）</span><input className="input" name="venue" maxLength={60} defaultValue={show?.venue ?? ""} placeholder="例如：卡米地大廳" /></label>
    </>
  );
}
