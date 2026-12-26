"use client";
// 頁首的新增鈕：手機是圓形「＋」，電腦寫出要新增什麼。按下去通知頁面上的清單打開新增面板；
// 網址是真的（?new=1），所以另開分頁、貼連結、由程式操作都打得開同一個面板。
import Link from "next/link";
import { useEffect, useRef } from "react";
import { IconPlus } from "@/components/icons";

const EVENT = "jk:add";

export default function AddButton({ label, href, inPage = false }: { label: string; href: string; inPage?: boolean }) {
  return (
    <Link
      className="btn btn-orange add-btn" href={href} aria-label={label} scroll={false}
      onClick={inPage ? (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); window.dispatchEvent(new Event(EVENT)); } : undefined}
    >
      <IconPlus /><span>{label}</span>
    </Link>
  );
}

/** 清單元件用：頁首的新增鈕被按下時執行。 */
export function useAddButton(open: () => void) {
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  useEffect(() => {
    const on = () => latest.current();
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
}
