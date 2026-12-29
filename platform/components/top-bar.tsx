import Link from "next/link";
import { IconChevronLeft } from "@/components/icons";
import { SWITCHES } from "@/lib/sections";

// 每頁頂端（spec mobile-first-ui「Page header economy」）：頁名、同一區的切換、最多一個主要動作；子頁有返回。帳號在導覽裡。
export default function TopBar({ title, back, sub, actions, section, path }: {
  title: React.ReactNode; back?: { href: string; label: string; mobileOnly?: boolean }; sub?: React.ReactNode; actions?: React.ReactNode;
  /** 同一區有兩頁時顯示切換；path 是目前這頁 */
  section?: keyof typeof SWITCHES; path?: string;
}) {
  return (
    <header className={`topbar${section ? " has-switch" : ""}`}>
      <div className="topbar-main">
        {back ? <Link className={`back${back.mobileOnly ? " mobile-only" : ""}`} href={back.href}><IconChevronLeft className="chev" />{back.label}</Link> : null}
        <h1 className="page-title">{title}</h1>
        {sub ? <div className="page-sub">{sub}</div> : null}
      </div>
      {section || actions ? (
        <div className="topbar-actions">
          {section ? (
            <nav className={`seg-tabs${section === "tools" ? " mobile-only" : ""}`} aria-label="切換頁面">
              {SWITCHES[section].map((o) => <Link key={o.href} href={o.href} className={o.href === path ? "on" : undefined} aria-current={o.href === path ? "page" : undefined}>{o.label}</Link>)}
            </nav>
          ) : null}
          {actions}
        </div>
      ) : null}
    </header>
  );
}
