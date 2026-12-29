// 八個主要入口與它們底下的頁面（spec workspace-grouping「Main sections」）。導覽、頁首切換與「目前在哪一區」都讀這裡。
import type { Role } from "./auth/access.ts";

export type SectionKey = "home" | "todos" | "shows" | "calendar" | "notes" | "money" | "dev" | "tools";
export type Section = { key: SectionKey; label: string; href: string; paths: readonly string[] };

/** 手機底部放得下的四個，照這個順序；演出與工具在首頁右上角，待辦從首頁「輪到你」進去。錢是大家最常看的，一定要在這裡（Jesse 2026-12-26）。 */
export const PHONE_SECTIONS: readonly SectionKey[] = ["home", "calendar", "money", "notes"];

export const SECTIONS: readonly Section[] = [
  { key: "home", label: "首頁", href: "/home", paths: ["/home"] },
  { key: "todos", label: "待辦", href: "/todos", paths: ["/todos"] },
  { key: "shows", label: "演出", href: "/shows", paths: ["/shows", "/deals"] },
  { key: "money", label: "錢", href: "/finance", paths: ["/finance"] },
  { key: "calendar", label: "行程", href: "/calendar", paths: ["/calendar", "/youtube-schedule"] },
  { key: "notes", label: "筆記", href: "/ideas", paths: ["/ideas"] },
  { key: "dev", label: "開發", href: "/tickets", paths: ["/tickets"] },
  { key: "tools", label: "工具", href: "/tools", paths: ["/tools"] },
];

/** 頁首的切換：同一區的兩頁。工具箱／開發在電腦是左側欄的兩格，切換只在手機出現。 */
export const SWITCHES = {
  shows: [{ href: "/shows", label: "演出" }, { href: "/deals", label: "商演" }],
  calendar: [{ href: "/calendar", label: "月曆" }, { href: "/youtube-schedule", label: "上片規劃" }],
  tools: [{ href: "/tools", label: "工具箱" }, { href: "/tickets", label: "開發" }],
} as const satisfies Partial<Record<SectionKey, readonly { href: string; label: string }[]>>;

/** 網址屬於哪一區；帳號、管理頁不屬於任何一區。 */
export function sectionOf(path: string): SectionKey | null {
  return SECTIONS.find((s) => s.paths.some((p) => path === p || path.startsWith(`${p}/`)))?.key ?? null;
}

/** 這個角色看得到的入口：財務夥伴只有「錢」。 */
export const sectionsFor = (role: Role): Section[] => SECTIONS.filter((s) => role !== "finance_partner" || s.key === "money");
/** 「記一筆」只給成員與管理員（spec quick-capture「Quick capture entry point」）。 */
export const canCapture = (role: Role): boolean => role !== "finance_partner";
