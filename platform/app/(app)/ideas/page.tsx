// 最後更新：2026-12-14 08:13（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：配合第二輪調整：預設顯示一般未關聯演出筆記、提供「看笑營運」與「演出筆記（全部場次最新在前）」層次、並支援「最近演出」自動展開全部分區。
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { listIdeas } from "@/lib/ideas";
import {
  allShowOptions,
  EXTRA_NOTE_CATEGORIES,
  filterNotes,
  isExtraNoteCategory,
  matchingShowIds,
  noteFilterLabel,
  parseNoteFilter,
  parseNoteSort,
  type IdeasView,
} from "@/lib/note-filter";
import { listPerformances, pickableShows, seriesOf, toPickerData } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";
import { todayInTaipei } from "@/lib/dates";
import { displayName } from "@/lib/auth/users";
import TopBar from "@/components/top-bar";
import NotesBoard, { type NoteCardItem } from "@/components/notes-board";

// 筆記頁（spec idea-library「Idea library page」；資料表與路徑仍叫 ideas）。
// 預設顯示未關聯演出（一般未分類）筆記；兩大分類為「看笑營運」與「演出筆記（含全部場次最新在前）」。
// 若網址指定 sort=nearest_show 且沒有指定 v／cat／show，自動改為全部筆記以顯示三區（尚未演出／已演完／未關聯演出）。
export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const sp = await searchParams;
  const me = await requirePage("ideas", "/ideas");
  const actor = `user:${me.id}` as const;

  const [active, archived, shows, users] = await Promise.all([
    listIdeas(actor, {}),
    listIdeas(actor, { archived: true }),
    listPerformances(actor),
    listUsers(actor),
  ]);

  const filter = parseNoteFilter({ cat: sp.cat, show: sp.show });
  const sort = parseNoteSort(sp.sort);
  const initialQuery = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() ?? "";

  const view: IdeasView =
    sp.v === "archived"
      ? "archived"
      : sp.v === "all" || filter || (sort === "nearest_show" && sp.v !== "inbox")
        ? "all"
        : "inbox";

  const today = todayInTaipei();
  const names = nameMap(users);
  const showNames = new Map(shows.map((s) => [s.id, s.name]));
  const showsById = new Map(shows.map((s) => [s.id, s]));
  const showMetaById = Object.fromEntries(
    shows.map((s) => [s.id, { name: s.name, performanceDate: s.performanceDate, series: seriesOf(s) }]),
  );

  const opsCategory = EXTRA_NOTE_CATEGORIES[0];
  const unassigned = active.filter((i) => !i.showId && !i.category);
  const opsCount = active.filter((i) => !i.showId && i.category === opsCategory).length;
  const showNotesCount = active.filter((i) => !!i.showId).length;

  const basePool = view === "archived" ? archived : view === "inbox" ? unassigned : active;
  const list = filterNotes(basePool, filter, showsById);
  const filterLabel = noteFilterLabel(filter, showNames);

  const optionPool = view === "archived" ? archived : active;
  const allShows = allShowOptions(optionPool, shows);

  const notes: NoteCardItem[] = list.map((i) => {
    const show = i.showId ? showsById.get(i.showId) : undefined;
    return {
      id: i.id,
      text: i.text,
      author: names.get(i.authorUserId ?? "") ?? "成員",
      createdAt: i.source?.sentAt ?? i.createdAt,
      updatedAt: i.updatedAt,
      showId: i.showId,
      showName: show?.name ?? null,
      showDate: show?.performanceDate ?? null,
      showSeries: show ? seriesOf(show) : null,
      category: i.showId ? null : i.category,
      viaLine: !!i.source,
    };
  });

  // 防呆：無效的 show 參數不帶入新增表單的預設演出（延續 1539069）
  const composerShowId = filter?.kind === "show" && showsById.has(filter.showId) ? filter.showId : null;
  const composerCategory = filter?.kind === "category" && isExtraNoteCategory(filter.category) ? filter.category : null;

  return (
    <main className="page">
      <TopBar
        me={me}
        title="筆記"
        actions={
          <Link href="/ideas/venue-availability" className="btn btn-ghost btn-sm">
            2027 場地檔期
          </Link>
        }
      />
      <NotesBoard
        key={`${view}-${filter ? JSON.stringify(filter) : ""}-${sort === "nearest_show" ? "ns" : "std"}`}
        notes={notes}
        picker={toPickerData(pickableShows(shows, today))}
        showMetaById={showMetaById}
        allShows={allShows}
        counts={{
          unassigned: unassigned.length,
          ops: opsCount,
          showNotes: showNotesCount,
          allActive: active.length,
          archived: archived.length,
        }}
        today={today}
        view={view}
        filter={filter}
        filterLabel={filterLabel}
        filterShowIds={matchingShowIds(filter, shows)}
        initialSort={sort}
        initialQuery={initialQuery}
        composerShowId={composerShowId}
        composerCategory={composerCategory}
        me={displayName(me)}
      />
    </main>
  );
}
