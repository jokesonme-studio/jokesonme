// 找不到頁面：沿用全站樣式，給一個回首頁的按鈕。
import Link from "next/link";
import { Face } from "@/components/character";

export default function NotFound() {
  return (
    <main className="center">
      <div className="empty">
        <Face mood="worry" />
        <h1 className="page-title">找不到這一頁</h1>
        <p>網址可能打錯，或這筆資料已經刪除。</p>
        <Link className="btn btn-primary" href="/">回首頁</Link>
      </div>
    </main>
  );
}
