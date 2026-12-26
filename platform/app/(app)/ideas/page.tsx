// 最後更新：2026-12-14 15:12（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：自訂分類：讀分類表（idea_categories）傳給篩選清單與筆記表單，?cat= 支援自訂分類。第八輪：在「演出筆記」篩選下新增時預帶最近一場即將演出；傳入伺服器時間（卡片相對時間）與登入者 id（自動儲存草稿分人存）。第六輪：區塊標題定案風格 B，拿掉預覽參數 hs。第四輪：預設排序改回最近更新、傳入工具列三場快捷演出。第三輪：預設全部筆記；分類只剩演出筆記／看笑營運／未分類筆記；舊網址參數（v=、pick=、舊 cat）導向新網址。
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePage } from "@/lib/auth/current";
import { listIdeas, listNoteCategories } from "@/lib/ideas";
import {
  filterNotes, ideasHref, isExtraNoteCategory, NOTE_CATEGORIES, noteFilterLabel, noteFilterOptions, normalizeIdeasParams, quickUpcomingShows, SHOW_NOTES,
} from "@/lib/note-filter";
import { listPerformances, pickableShows, seriesOf, toPickerData } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";
import { todayInTaipei } from "@/lib/dates";
import { isReminderNote } from "@/lib/templates";
import { displayName } from "@/lib/auth/users";
import AddButton from "@/components/add-button";
import TopBar from "@/components/top-bar";
import NotesBoard, { type NoteCardItem } from "@/components/notes-board";

// 筆記頁（spec idea-library「Idea library page」；資料表與路徑仍叫 ideas）。
// 網址：cat=演出筆記|看笑營運|<自訂分類>|未分類筆記、show=<演出 id>、archived=1、sort=（預設最近更新不寫）、q=。
// 預設＝全部未封存筆記、依最近更新；選「最近演出」排序時分三區：尚未演出 → 其他筆記（看笑營運、自訂分類、未分類筆記）→ 已演完。
export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const sp = await searchParams;
  const params = normalizeIdeasParams(sp);
  if (params.redirectTo) redirect(params.redirectTo);
  const me = await requirePage("ideas", "/ideas");
  const actor = `user:${me.id}` as const;

  const [allActive, archived, shows, users, categories] = await Promise.all([
    listIdeas(actor, {}),
    listIdeas(actor, { archived: true }),
    listPerformances(actor),
    listUsers(actor),
    listNoteCategories(actor),
  ]);

  const active = allActive.filter((i) => !isReminderNote(i)); // 提醒筆記只在演出頁看；封存的仍列在「已封存」才救得回來
  const { filter, sort, q: initialQuery } = params;
  // ?cat= 是格式正確但不存在的自訂分類 → 導回全部筆記（保留其他參數）
  if (filter?.kind === "category" && !(NOTE_CATEGORIES as readonly string[]).includes(filter.category) && !categories.includes(filter.category)) {
    redirect(ideasHref({ archived: params.archived, sort, q: initialQuery }));
  }
  const today = todayInTaipei();
  const names = nameMap(users);
  const members = new Map(users.map((u) => [u.id, u.member_name]));
  const showNames = new Map(shows.map((s) => [s.id, s.name]));
  const showsById = new Map(shows.map((s) => [s.id, s]));
  const showMetaById = Object.fromEntries(
    shows.map((s) => [s.id, { name: s.name, performanceDate: s.performanceDate, series: seriesOf(s) }]),
  );

  const list = filterNotes(params.archived ? archived : active, filter, showsById);
  // 篩選清單的分類與場次筆數一律算未封存的筆記（已封存是清單最下面的一個獨立選項）
  const options = noteFilterOptions(active, shows, categories);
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
      author: names.get(i.authorUserId ?? "") ?? (isReminderNote(i) ? "自動提醒" : "成員"),
      member: members.get(i.authorUserId ?? "") ?? null,
      mine: i.authorUserId === me.id,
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

  // 防呆：無效的 show 參數不帶入新增表單的預設演出（延續 1539069）。
  // 在「演出筆記」分類下新增：預帶最近一場即將演出（使用者可改；沒有即將演出就讓使用者自己挑）
  const quickShows = quickUpcomingShows(shows, today);
  const composerShowId =
    selectedShowId && showsById.has(selectedShowId)
      ? selectedShowId
      : filter?.kind === "category" && filter.category === SHOW_NOTES
        ? (quickShows[0]?.id ?? null)
        : null;
  const composerCategory =
    filter?.kind === "category" && isExtraNoteCategory(filter.category) && categories.includes(filter.category) ? filter.category : null;

  return (
    <main className="page">
      <TopBar
        title="筆記"
        actions={
          <>
            <Link href="/ideas/venue-availability" className="btn btn-ghost btn-sm">場地檔期</Link>
            {params.archived ? null : <AddButton label="寫一則" href="/ideas?new=1" inPage />}
          </>
        }
      />
      <NotesBoard
        key={`${params.archived ? "a" : "n"}-${filter ? JSON.stringify(filter) : ""}`}
        notes={notes}
        picker={toPickerData(pickableShows(shows, today))}
        showMetaById={showMetaById}
        options={options}
        categories={categories}
        counts={{ all: active.length, archived: archived.length }}
        quickShows={quickShows}
        today={today}
        now={new Date().toISOString()}
        archived={params.archived}
        filter={filter}
        filterLabel={noteFilterLabel(filter, showNames)}
        initialSort={sort}
        initialQuery={initialQuery}
        composerShowId={composerShowId}
        composerCategory={composerCategory}
        me={displayName(me)}
        open={params.open}
        meMember={me.member_name}
        meId={me.id}
      />
    </main>
  );
}
