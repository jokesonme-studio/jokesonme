// 最後更新：2026-12-14 08:02（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：筆記頁大改版：預設顯示所有未關聯演出筆記，串接搜尋、漏斗篩選（含非演出分類與演出兩段式篩選）、排序與 Google Keep 瀑布流卡片／列表檢視。
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { listIdeas } from "@/lib/ideas";
import {
  filterNotes,
  groupShowOptions,
  isExtraNoteCategory,
  matchingShowIds,
  noteFilterLabel,
  noteFilterOptions,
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
// 預設顯示所有「未關聯演出」的筆記（含一般未分類、廠商資訊、看我笑話營運）；
// 篩選條件反映在網址 ?cat=／?show=／?v=／?sort=／?q=，並延續無效 show 參數不帶入新增表單的防呆。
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
      : sp.v === "all" || filter
        ? "all"
        : "inbox";

  const names = nameMap(users);
  const showNames = new Map(shows.map((s) => [s.id, s.name]));
  const showsById = new Map(shows.map((s) => [s.id, s]));
  const showSeriesById = Object.fromEntries(shows.map((s) => [s.id, seriesOf(s)]));

  const unassigned = active.filter((i) => !i.showId);
  const basePool = view === "archived" ? archived : view === "inbox" ? unassigned : active;
  const list = filterNotes(basePool, filter, showsById);
  const filterLabel = noteFilterLabel(filter, showNames);

  // 篩選彈窗裡的分類與場次筆數：已封存模式統計封存池，其餘統計全部未封存池
  const optionPool = view === "archived" ? archived : active;
  const options = noteFilterOptions(optionPool, shows);
  const showGroups = groupShowOptions(options.shows);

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
      showSeries: show ? seriesOf(show) : null,
      category: i.showId ? null : i.category,
      imageUrl: i.imageUrl,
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
        key={`${view}-${filter ? JSON.stringify(filter) : ""}`}
        notes={notes}
        picker={toPickerData(pickableShows(shows, todayInTaipei()))}
        showSeriesById={showSeriesById}
        showGroups={showGroups}
        categories={options.categories}
        counts={{
          unassigned: unassigned.length,
          allActive: active.length,
          archived: archived.length,
        }}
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
