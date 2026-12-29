"use client";
// 主要導覽（spec mobile-first-ui「Icon navigation」）：手機是底部浮動長條、中間的角色是「記一筆」；電腦是左邊選單。
// 有哪些入口、誰看得到，規則在 lib/sections.ts。
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import { CaptureButton } from "@/components/capture";
import { Character, Figure } from "@/components/character";
import { IconCalendar, IconDev, IconHome, IconMic, IconMoney, IconNote, IconPlus, IconTodo, IconToolbox } from "@/components/icons";
import type { Role } from "@/lib/auth/access";
import { canCapture, PHONE_SECTIONS, sectionOf, sectionsFor, type Section, type SectionKey } from "@/lib/sections";

const ICONS: Record<SectionKey, typeof IconHome> = { home: IconHome, todos: IconTodo, shows: IconMic, calendar: IconCalendar, notes: IconNote, money: IconMoney, dev: IconDev, tools: IconToolbox };

function Count({ count, label }: { count: Promise<number>; label: string }) {
  const n = use(count);
  return n > 0 ? <span className="nav-count">{n}<span className="visually-hidden"> {label}</span></span> : null;
}

export default function MainNav({ role, name, member, count, pending }: { role: Role; name: string; member: string | null; count: Promise<number>; pending: Promise<number> }) {
  const path = usePathname();
  const here = sectionOf(path);
  const sections = sectionsFor(role);
  const capture = canCapture(role);
  const link = (s: Section, badge = false) => {
    const Icon = ICONS[s.key];
    // 手機底部沒有待辦，它是從首頁進去的，所以在待辦頁時亮首頁
    const on = here === s.key || (!badge && here === "todos" && s.key === "home");
    return (
      <Link key={s.key} href={s.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
        <Icon />{s.label}
        {badge && s.key === "home" ? <Suspense fallback={null}><Count count={count} label="件輪到你" /></Suspense> : null}
        {s.key === "money" ? <Suspense fallback={null}><Count count={pending} label="筆 Oen 等核准" /></Suspense> : null}
      </Link>
    );
  };
  const lower = (s: Section) => s.key === "dev" || s.key === "tools"; // 左側欄下方
  const phone = PHONE_SECTIONS.flatMap((k) => sections.filter((s) => s.key === k));
  const account = (className: string) => (
    <Link href="/me" className={`${className}${path === "/me" ? " on" : ""}`} aria-label={`${name}的帳號`} aria-current={path === "/me" ? "page" : undefined}>
      <Character member={member} /><span>{className === "nav-who" ? name : "帳號"}</span>
    </Link>
  );
  return (
    <>
      <nav className={`tabbar mobile-only${capture ? "" : " two"}`} aria-label="主要導覽">
        {capture ? (
          <>
            {phone.slice(0, 2).map((s) => link(s))}
            <CaptureButton className="tab-capture" label="記一筆"><Figure shape="jelly" tone="orange" mood="laugh" /><i><IconPlus /></i></CaptureButton>
            {phone.slice(2).map((s) => link(s))}
          </>
        ) : <>{sections.map((s) => link(s))}{account("tab-who")}</>}
      </nav>
      <nav className="side desk-only" aria-label="主要導覽">
        {sections.filter((s) => !lower(s)).map((s) => link(s, true))}
        <span className="side-gap" />
        {capture ? <CaptureButton className="side-capture"><Figure shape="jelly" tone="orange" mood="laugh" />記一筆<kbd aria-label="快速鍵 N">N</kbd></CaptureButton> : null}
        {sections.filter(lower).map((s) => link(s))}
        {account("nav-who")}
      </nav>
    </>
  );
}
