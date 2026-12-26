"use client";
// 某一頁讀取失敗：導覽還在，說清楚怎麼辦，不要丟出英文的系統錯誤。
import Link from "next/link";
import { Face } from "@/components/character";

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <div className="empty" role="alert">
        <Face mood="worry" />
        <h1 className="page-title">這一頁沒有打開</h1>
        <p>可能是連線斷了一下，再試一次通常就好。</p>
        <div className="actions"><button type="button" className="btn btn-primary" onClick={reset}>再試一次</button><Link className="btn btn-ghost" href="/">回首頁</Link></div>
      </div>
    </main>
  );
}
