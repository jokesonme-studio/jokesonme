// 最後更新：2026-12-14 09:05（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第五輪：讀預覽專用參數 hs=a|b|c（三大區標題風格），導向新網址時保留它。第四輪：預設排序改回最近更新、傳入工具列三場快捷演出。第三輪：預設全部筆記；分類只剩演出筆記／看笑營運／未分類筆記；舊網址參數（v=、pick=、舊 cat）導向新網址。
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePage } from "@/lib/auth/current";
import { listIdeas } from "@/lib/ideas";
import { filterNotes, isExtraNoteCategory, noteFilterLabel, noteFilterOptions, normalizeIdeasParams, quickUpcomingShows } from "@/lib/note-filter";
import { listPerformances, pickableShows, seriesOf, toPickerData } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";
import { todayInTaipei } from "@/lib/dates";
import { displayName } from "@/lib/auth/users";
import TopBar from "@/components/top-bar";
import NotesBoard, { type NoteCardItem } from "@/components/notes-board";

// 筆記頁（spec idea-library「Idea library page」；資料表與路徑仍叫 ideas）。
// 網址：cat=演出筆記|看笑營運|未分類筆記、show=<演出 id>、archived=1、sort=（預設最近更新不寫）、q=。
// 預設＝全部未封存筆記、依最近更新；選「最近演出」排序時分三區：尚未演出 → 其他筆記（看笑營運＋未分類筆記）→ 已演完。
export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const { hs: hsRaw, ...sp } = await searchParams;
  // 預覽專用：三大區標題風格 hs=a|b|c（柏文選定後拿掉），不參與網址正規化，導向時原樣帶回去
  const hsValue = Array.isArray(hsRaw) ? hsRaw[0] : hsRaw;
  const headerStyle = hsValue === "a" || hsValue === "b" || hsValue === "c" ? hsValue : null;
  const params = normalizeIdeasParams(sp);
  if (params.redirectTo) {
    redirect(headerStyle ? `${params.redirectTo}${params.redirectTo.includes("?") ? "&" : "?"}hs=${headerStyle}` : params.redirectTo);
  }
  const me = await requirePage("ideas", "/ideas");
  const actor = `user:${me.id}` as const;

  const [active, archived, shows, users] = await Promise.all([
    listIdeas(actor, {}),
    listIdeas(actor, { archived: true }),
    listPerformances(actor),
    listUsers(actor),
  ]);

  const { filter, sort, q: initialQuery } = params;
  const today = todayInTaipei();
  const names = nameMap(users);
  const showNames = new Map(shows.map((s) => [s.id, s.name]));
  const showsById = new Map(shows.map((s) => [s.id, s]));
  const showMetaById = Object.fromEntries(
    shows.map((s) => [s.id, { name: s.name, performanceDate: s.performanceDate, series: seriesOf(s) }]),
  );

  const list = filterNotes(params.archived ? archived : active, filter, showsById);
  // 篩選清單的分類與場次筆數一律算未封存的筆記（已封存是清單最下面的一個獨立選項）
  const options = noteFilterOptions(active, shows);
  const selectedShowId = filter?.kind === "show" ? filter.showId : null;
  if (selectedShowId && !options.shows.some((s) => s.id === selectedShowId)) {
    const s = showsById.get(selectedShowId);
    if (s) options.shows.push({ id: s.id, name: s.name, performanceDate: s.performanceDate, series: seriesOf(s), count: 0 });
  }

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
  const composerShowId = selectedShowId && showsById.has(selectedShowId) ? selectedShowId : null;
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
        key={`${params.archived ? "a" : "n"}-${filter ? JSON.stringify(filter) : ""}`}
        notes={notes}
        picker={toPickerData(pickableShows(shows, today))}
        showMetaById={showMetaById}
        options={options}
        counts={{ all: active.length, archived: archived.length }}
        quickShows={quickUpcomingShows(shows, today)}
        today={today}
        headerStyle={headerStyle}
        archived={params.archived}
        filter={filter}
        filterLabel={noteFilterLabel(filter, showNames)}
        initialSort={sort}
        initialQuery={initialQuery}
        composerShowId={composerShowId}
        composerCategory={composerCategory}
        me={displayName(me)}
      />
    </main>
  );
}
