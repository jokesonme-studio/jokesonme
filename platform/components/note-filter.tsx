// 最後更新：2026-12-13 16:40（台北時間）
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增：筆記頁的「篩選」按鈕，展開後依分類或場次篩選，可一鍵清除。
"use client";
// spec idea-library「Filter notes by category or show」。選項都是連結（條件放在網址，重新整理也保留）；
// 這個元件只管展開／收起。只用 globals.css 既有的 class（tk-filter、filter-chips、field、count）。
import Link from "next/link";
import { useId, useState } from "react";

export type NoteFilterOption = { label: string; count: number; href: string; on: boolean };

export default function NoteFilter(props: {
  /** 目前條件的名稱；null＝沒有篩選 */
  active: string | null;
  categories: NoteFilterOption[];
  shows: NoteFilterOption[];
  clearHref: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const chips = (title: string, list: NoteFilterOption[]) => (
    <div className="field" role="group" aria-label={title}>
      <span>{title}</span>
      <div className="filter-chips">
        {list.map((o) => (
          <Link key={o.href} href={o.href} className={o.on ? "on" : ""} aria-current={o.on ? "true" : undefined} onClick={() => setOpen(false)}>
            {o.label} <span className="count">{o.count}</span>
          </Link>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <div>
        <button
          type="button"
          className={`tk-filter${props.active ? " on" : ""}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          {props.active ? `篩選：${props.active}` : "篩選"}
        </button>{" "}
        {props.active ? (
          <Link className="tk-filter" href={props.clearHref} onClick={() => setOpen(false)}>清除篩選</Link>
        ) : null}
      </div>
      {open ? (
        <div id={panelId}>
          {chips("分類", props.categories)}
          {props.shows.length ? chips("場次", props.shows) : <div className="field"><span>場次</span>這裡的筆記都還沒放到任何一場。</div>}
        </div>
      ) : null}
    </div>
  );
}
