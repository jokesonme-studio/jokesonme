// 對話泡泡（spec brand-design-system「Speech bubble usage」）：一整塊圓角方塊加一個尾巴。樣式在 globals.css 的 .bubble，
// 尾巴位置跟著圓角變數走；scripts/check-bubbles.mjs 會量每個寬度，尾巴不能碰到圓角、分離或被下一個元素蓋住。
import Link from "next/link";

type Props = { tone?: "orange" | "amber" | "blue"; tail?: "l" | "r"; href?: string; className?: string; children: React.ReactNode };

export default function Bubble({ tone = "orange", tail = "l", href, className = "", children }: Props) {
  const cls = `bubble t-${tone} ${className}`.trim();
  const body = (
    <>
      {children}
      <svg className={`bubble-tail ${tail}`} viewBox="0 0 84 62" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0C20 0 30 8 33 20L42 55C43.5 62 52 61 52 54L54 18C55 6 64 0 84 0Z" />
      </svg>
    </>
  );
  return href ? <Link className={cls} href={href}>{body}</Link> : <div className={cls}>{body}</div>;
}
