// 最後更新：2026-12-13 16:50（台北時間）
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：「全部」與「已封存」加「篩選」按鈕，可依分類（演出類別）或場次篩選筆記，條件放在網址（cat／show）。
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { listIdeas } from "@/lib/ideas";
import { filterNotes, matchingShowIds, noteFilterOptions, parseNoteFilter, NO_SHOW } from "@/lib/note-filter";
import { listPerformances, pickableShows, toPickerData } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";
import { todayInTaipei } from "@/lib/dates";
import { displayName } from "@/lib/auth/users";
import TopBar from "@/components/top-bar";
import IdeaList, { type IdeaListMode } from "@/components/idea-list";
import NoteFilter from "@/components/note-filter";

// 筆記分頁（spec idea-library「Idea library page」；資料表與路徑仍叫 ideas）：全部（預設）／未分演出／已封存。
// 「全部」與「已封存」可再依分類或場次篩選（spec idea-library「Filter notes by category or show」）。
export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const sp = await searchParams;
  const mode: IdeaListMode = sp.v === "inbox" ? "inbox" : sp.v === "archived" ? "archived" : "all";
  const me = await requirePage("ideas", "/ideas");
  const actor = `user:${me.id}` as const;
  const [active, archived, shows, users] = await Promise.all([
    listIdeas(actor, {}),
    mode === "archived" ? listIdeas(actor, { archived: true }) : Promise.resolve([]),
    listPerformances(actor),
    listUsers(actor),
  ]);
  const names = nameMap(users);
  const showNames = new Map(shows.map((s) => [s.id, s.name]));
  const showsById = new Map(shows.map((s) => [s.id, s]));
  const inbox = active.filter((i) => !i.showId);
  const viewList = mode === "inbox" ? inbox : mode === "all" ? active : archived;

  // 篩選：「未分演出」沒有演出可篩，不提供
  const filter = mode === "inbox" ? null : parseNoteFilter({ cat: sp.cat, show: sp.show });
  const list = filterNotes(viewList, filter, showsById);
  const base = mode === "archived" ? "/ideas?v=archived" : "/ideas";
  const withParam = (k: string, v: string) => `${base}${base.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(v)}`;
  const options = noteFilterOptions(viewList, shows);
  const activeLabel = !filter ? null : filter.kind === "category" ? filter.category : (showNames.get(filter.showId) ?? "這場演出");

  const tab = (v: IdeaListMode, label: React.ReactNode) => (
    <Link className={mode === v ? "on" : ""} href={v === "all" ? "/ideas" : `/ideas?v=${v}`}>{label}</Link>
  );

  return (
    <main className="page">
      <TopBar me={me} title="筆記" />
      <Link href="/ideas/venue-availability" className="venue-entry-link">
        <span><b>2027 場地檔期</b><small>大廳帶狀節目訂場清單與月曆</small></span>
        <span aria-hidden="true">查看 ›</span>
      </Link>
      <nav className="seg-tabs" aria-label="篩選筆記">
        {tab("all", <>全部 <span className="count">{active.length}</span></>)}
        {tab("inbox", <>未分演出 <span className="count">{inbox.length}</span></>)}
        {tab("archived", "已封存")}
      </nav>
      {mode !== "inbox" ? (
        <NoteFilter
          key={`${mode}-${activeLabel ?? ""}`}
          active={activeLabel}
          clearHref={base}
          categories={options.categories
            .filter((c) => c.category !== NO_SHOW)
            .map((c) => ({ label: c.category, count: c.count, href: withParam("cat", c.category), on: filter?.kind === "category" && filter.category === c.category }))}
          shows={options.shows.map((s) => ({ label: s.name, count: s.count, href: withParam("show", s.id), on: filter?.kind === "show" && filter.showId === s.id }))}
        />
      ) : null}
      <div className="content">
        <IdeaList
          key={`${mode}-${filter ? JSON.stringify(filter) : ""}`}
          ideas={list.map((i) => ({
            id: i.id, text: i.text, author: names.get(i.authorUserId ?? "") ?? "成員", when: i.source?.sentAt ?? i.createdAt,
            showId: i.showId, showName: i.showId ? (showNames.get(i.showId) ?? null) : null, viaLine: !!i.source,
          }))}
          picker={toPickerData(pickableShows(shows, todayInTaipei()))}
          mode={mode}
          contextShowId={null}
          composer={mode !== "archived"}
          me={displayName(me)}
          filterShowIds={matchingShowIds(filter, shows)}
          composerShowId={filter?.kind === "show" ? filter.showId : null}
          emptyText={
            filter ? <>沒有符合「{activeLabel}」的筆記。<br /><Link href={base}>清除篩選，看全部筆記</Link></>
            : mode === "archived" ? "沒有封存的筆記" : <>還沒有筆記。<br />在上面直接寫，或在群組打「/筆記 內容」。</>
          }
        />
      </div>
    </main>
  );
}
