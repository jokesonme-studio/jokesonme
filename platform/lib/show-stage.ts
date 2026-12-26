// 演出的五個階段（spec show-management「Show start time, venue and preparation stage」）。
// 資料庫只存演出前的三個；當天是「演出」、之後是「收尾」，都由日期推算，沒人更新也不會停在錯的階段。
export type StoredStage = "ideation" | "preparing" | "on_sale";
export type Stage = StoredStage | "show_day" | "wrap_up";
export const STAGES: readonly { key: Stage; label: string }[] = [
  { key: "ideation", label: "發想" }, { key: "preparing", label: "籌備" }, { key: "on_sale", label: "售票" }, { key: "show_day", label: "演出" }, { key: "wrap_up", label: "收尾" },
];
export const isStoredStage = (v: unknown): v is StoredStage => v === "ideation" || v === "preparing" || v === "on_sale";
export const stageLabel = (s: Stage): string => STAGES.find((x) => x.key === s)!.label;

export function stageOf(show: { stage: StoredStage | null; performanceDate: string | null }, today: string): Stage {
  if (show.performanceDate === today) return "show_day";
  if (show.performanceDate && show.performanceDate < today) return "wrap_up";
  return show.stage ?? "ideation";
}
