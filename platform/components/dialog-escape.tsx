// 最後更新：2026-12-13 16:30（台北時間）
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增：由網址開關的彈跳視窗加上 Esc 關閉、開啟時把焦點移進視窗。
"use client";
// 給伺服器畫的彈跳視窗用（開關放在網址）：視窗本身不靠 JavaScript 也能開、能關；
// 這個元件只補兩件要 JavaScript 的事：按 Esc 回到 closeHref、開啟時焦點移到視窗。
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DialogEscape({ closeHref, dialogId }: { closeHref: string; dialogId: string }) {
  const router = useRouter();
  useEffect(() => {
    document.getElementById(dialogId)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.replace(closeHref, { scroll: false });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router, closeHref, dialogId]);
  return null;
}
