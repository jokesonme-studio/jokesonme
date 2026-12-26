"use client";
// 演出頁的手機切換（電腦一次全部顯示）。每一格都有固定網址 ?tab=…，貼連結或由程式打開會停在同一格。
import { useState } from "react";
import { SHOW_TABS, type ShowTab } from "@/lib/show-tabs";

export default function ShowTabs({ initial, videos, children }: { initial: ShowTab; videos: boolean; children: React.ReactNode }) {
  const [tab, setTab] = useState<ShowTab>(initial);
  const choose = (t: ShowTab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "all") url.searchParams.delete("tab"); else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  };
  return (
    <div className="hub-wrap" data-tab={tab}>
      <div className="seg-tabs mobile-only" role="group" aria-label="這場演出">
        {SHOW_TABS.filter(([k]) => k !== "videos" || videos).map(([k, label]) => <button key={k} type="button" className={tab === k ? "on" : undefined} aria-pressed={tab === k} onClick={() => choose(k)}>{label}</button>)}
      </div>
      {children}
    </div>
  );
}
