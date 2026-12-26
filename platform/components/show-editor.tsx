"use client";
// 演出頁的互動：編輯演出資訊（演出文件連結 2026-10-22 拿掉，spec show-planning-page REMOVED「Show document links」）。
import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { updateShow } from "@/app/(app)/shows/actions";
import { IconEdit } from "@/components/icons";
import ShowFields, { type ShowFieldsValue } from "@/components/show-fields";

export function ShowInfoButton({ show }: { show: ShowFieldsValue & { id: string; status: string } }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button className="icon-btn" type="button" onClick={() => setOpen(true)} aria-label="編輯演出資訊" title="編輯演出資訊"><IconEdit /></button>
      {/* 掛到 body：按鈕在彩色泡泡裡，表單留在裡面會繼承泡泡的白字 */}
      {open ? createPortal(
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="show-edit" onClick={(e) => e.stopPropagation()}>
            <h2 id="show-edit">編輯演出資訊</h2>
            {err ? <div className="notice" role="alert">{err}</div> : null}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                start(async () => {
                  const r = await updateShow(fd).catch(() => ({ ok: false, error: "儲存失敗，請再試一次" }));
                  if (r.ok) setOpen(false);
                  else setErr(r.error ?? "儲存失敗");
                });
              }}
            >
              <input type="hidden" name="id" value={show.id} />
              <ShowFields show={show} />
              <label className="check-line">
                <input type="checkbox" name="archived" value="1" defaultChecked={show.status === "archived"} />
                已演出，歸檔（不再出現在「接下來」與下一場捷徑；財務頁仍看得到）
              </label>
              <div className="actions">
                <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "儲存中…" : "儲存"}</button>
                <button className="btn btn-ghost" type="button" onClick={() => setOpen(false)}>取消</button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
