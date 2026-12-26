"use client";
// 演出頁的五個階段（spec show-management「Show start time, venue and preparation stage」）。
// 演出前三個可以點；「演出」「收尾」由日期決定，點不了。
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { setShowStage } from "@/app/(app)/shows/actions";
import { isStoredStage, STAGES, type Stage } from "@/lib/show-stage";

export default function ShowStages({ id, stage, editable }: { id: string; stage: Stage; editable: boolean }) {
  const router = useRouter();
  const [now, set] = useOptimistic(stage);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const at = STAGES.findIndex((s) => s.key === now);
  return (
    <>
      <ol className="steps" aria-label="籌備階段">
        {STAGES.map((s, i) => (
          <li key={s.key} className={i === at ? "on" : i < at ? "past" : undefined}>
            {editable && isStoredStage(s.key) ? (
              <button type="button" aria-label={i === at ? `目前階段：${s.label}` : `改成「${s.label}」階段`} aria-pressed={i === at} onClick={() => {
                if (i === at) return;
                setError(null);
                start(async () => {
                  set(s.key);
                  const r = await setShowStage(id, s.key).catch(() => ({ ok: false, error: "沒有存成功，請再試一次" }));
                  if (r.ok) router.refresh(); else setError(r.error ?? "沒有存成功，請再試一次");
                });
              }}>{s.label}</button>
            ) : <span aria-current={i === at ? "step" : undefined}>{s.label}</span>}
          </li>
        ))}
      </ol>
      {error ? <div className="notice" role="alert" style={{ margin: "10px 0 0" }}>{error}</div> : null}
    </>
  );
}
