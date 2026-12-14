// 最後更新：2026-12-14 08:12（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：重構筆記頁互動：搜尋列只留搜尋鈕、下方純 icon 工具列、移除縮圖、階層式分類（看笑營運／演出筆記→各場演出）、「最近演出」三區排序與單行標題字重統一。
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { createIdea, setIdeaArchived, updateIdea } from "@/app/(app)/ideas/actions";
import {
  IconCheck, IconClose, IconEdit, IconFilter, IconGrid, IconList, IconPlus, IconSearch, IconSort,
} from "@/components/icons";
import RichText from "@/components/rich-text";
import ShowPicker, { type PickerData } from "@/components/show-picker";
import { formatMonthDay, formatTaipeiDateTime } from "@/lib/dates";
import {
  EXTRA_NOTE_CATEGORIES,
  groupNotesByNearestShow,
  ideasHref,
  isExtraNoteCategory,
  matchesNoteQuery,
  NO_SHOW,
  NOTE_SORT_OPTIONS,
  parseNoteCard,
  SHOW_NOTES_CATEGORY,
  sortNotes,
  type ExtraNoteCategory,
  type IdeasView,
  type NoteFilter,
  type NoteSort,
  type ShowOption,
} from "@/lib/note-filter";
import { SHOW_SERIES, type ShowSeries } from "@/lib/shows";

export type NoteCardItem = {
  id: string;
  text: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  showId: string | null;
  showName: string | null;
  showDate: string | null;
  showSeries: ShowSeries | null;
  category: ExtraNoteCategory | null;
  viaLine: boolean;
};

type ViewMode = "cards" | "list";
const VIEW_STORAGE_KEY = "jk_notes_view";
const viewModeListeners = new Set<() => void>();

function subscribeViewMode(cb: () => void) {
  viewModeListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === VIEW_STORAGE_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    viewModeListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function readViewMode(): ViewMode {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

const getServerViewMode = (): ViewMode => "cards";

type Patch =
  | { kind: "add"; note: NoteCardItem }
  | {
      kind: "update";
      id: string;
      text?: string;
      showId?: string | null;
      showName?: string | null;
      showDate?: string | null;
      showSeries?: ShowSeries | null;
      category?: ExtraNoteCategory | null;
      updatedAt?: string;
    }
  | { kind: "remove"; id: string };

function applyPatch(list: NoteCardItem[], p: Patch): NoteCardItem[] {
  if (p.kind === "add") return [p.note, ...list];
  if (p.kind === "remove") return list.filter((i) => i.id !== p.id);
  return list.map((i) =>
    i.id === p.id
      ? {
          ...i,
          ...(p.text !== undefined ? { text: p.text } : {}),
          ...(p.showId !== undefined
            ? { showId: p.showId, showName: p.showName ?? null, showDate: p.showDate ?? null, showSeries: p.showSeries ?? null }
            : {}),
          ...(p.category !== undefined ? { category: p.category } : {}),
          ...(p.updatedAt !== undefined ? { updatedAt: p.updatedAt } : {}),
        }
      : i,
  );
}

function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

function fdOf(o: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}

export default function NotesBoard(props: {
  notes: NoteCardItem[];
  picker: PickerData;
  showMetaById: Record<string, { name: string; performanceDate: string | null; series: ShowSeries }>;
  allShows: ShowOption[];
  counts: { unassigned: number; ops: number; showNotes: number; allActive: number; archived: number };
  today: string;
  view: IdeasView;
  filter: NoteFilter | null;
  filterLabel: string | null;
  filterShowIds: string[] | null;
  initialSort: NoteSort;
  initialQuery: string;
  composerShowId: string | null;
  composerCategory: ExtraNoteCategory | null;
  me: string;
}) {
  const router = useRouter();
  const [notes, patch] = useOptimistic(props.notes, applyPatch);
  const [, start] = useTransition();
  const [query, setQuery] = useState(props.initialQuery);
  const [sort, setSort] = useState<NoteSort>(props.initialSort);
  const viewMode = useSyncExternalStore(subscribeViewMode, readViewMode, getServerViewMode);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingDetail, setEditingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chooseViewMode = (mode: ViewMode) => {
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    for (const cb of viewModeListeners) cb();
  };

  const syncUrl = (nextSort: NoteSort, nextQuery: string) => {
    const href = ideasHref({ view: props.view, filter: props.filter, sort: nextSort, q: nextQuery });
    window.history.replaceState(null, "", href);
  };

  const handleQueryChange = (val: string) => {
    setQuery(val);
    syncUrl(sort, val);
  };

  const handleSortChange = (nextSort: NoteSort) => {
    setSortOpen(false);
    // 預設篩選（未關聯演出）下選「最近演出」：自動切換為顯示全部筆記（三區都有），並在網址參數反映
    if (nextSort === "nearest_show" && props.view === "inbox" && !props.filter) {
      setSort(nextSort);
      router.push(ideasHref({ view: "all", sort: "nearest_show", q: query }));
      return;
    }
    setSort(nextSort);
    syncUrl(nextSort, query);
  };

  const fitsCurrentScope = (showId: string | null, category: ExtraNoteCategory | null): boolean => {
    if (props.view === "inbox" && !props.filter) return showId === null && category === null;
    if (!props.filter) return true;
    if (props.filter.kind === "show") return showId === props.filter.showId;
    if (props.filter.kind === "shows") return showId !== null;
    if (props.filter.category === NO_SHOW) return showId === null && category === null;
    if (isExtraNoteCategory(props.filter.category)) return showId === null && category === props.filter.category;
    return showId !== null && (props.filterShowIds?.includes(showId) ?? false);
  };

  const run = (fn: () => Promise<void>, p?: Patch) => {
    setError(null);
    start(async () => {
      if (p) patch(p);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : "剛剛的操作沒有存成功，請再試一次");
      }
    });
  };

  const searchedNotes = useMemo(
    () => (query.trim() ? notes.filter((n) => matchesNoteQuery(n.text, query)) : notes),
    [notes, query],
  );

  const visibleNotes = useMemo(() => sortNotes(searchedNotes, sort), [searchedNotes, sort]);

  const nearestSections = useMemo(
    () => (sort === "nearest_show" ? groupNotesByNearestShow(searchedNotes, props.today) : null),
    [searchedNotes, sort, props.today],
  );

  const selectedNote = useMemo(() => notes.find((n) => n.id === selectedId) ?? null, [notes, selectedId]);

  const sortLabel = NOTE_SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "最近更新";
  const hasNonDefaultFilter = !!props.filter || props.view !== "inbox";
  const hasNonDefaultSort = sort !== "updated_desc";

  const scopeTitle = props.filter
    ? `${props.view === "archived" ? "已封存・" : ""}${props.filterLabel ?? ""}`
    : props.view === "archived"
      ? "已封存"
      : props.view === "all"
        ? "全部筆記"
        : "未關聯演出";

  const countText = query.trim()
    ? `${scopeTitle}・符合 ${searchedNotes.length} / ${notes.length} 則`
    : `${scopeTitle}・${notes.length} 則`;

  const openDetail = (note: NoteCardItem) => {
    setSelectedId(note.id);
    setEditingDetail(false);
  };

  const closeDetail = () => {
    setSelectedId(null);
    setEditingDetail(false);
  };

  const renderBadge = (note: NoteCardItem) => {
    if (note.showName) {
      const label = sort === "nearest_show" && note.showDate ? `${formatMonthDay(note.showDate)}・${note.showName}` : note.showName;
      return <span className="tag free">{label}</span>;
    }
    if (note.category) return <span className="tag">{note.category}</span>;
    return null;
  };

  const renderCollection = (list: NoteCardItem[]) =>
    viewMode === "cards" ? (
      <div className="note-masonry" data-view="cards">
        {list.map((note) => {
          const preview = parseNoteCard(note.text);
          const displayTime = sort === "created_desc" || sort === "created_asc" ? note.createdAt : note.updatedAt;
          const badge = renderBadge(note);
          return (
            <article
              key={note.id}
              className="note-card"
              role="button"
              tabIndex={0}
              onClick={() => openDetail(note)}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                  e.preventDefault();
                  openDetail(note);
                }
              }}
            >
              <div className="note-card-content">
                {preview.title ? <h3 className="note-card-title">{preview.title}</h3> : null}
                {preview.body ? (
                  <p className={preview.title ? "note-card-body" : "note-card-lead"}>{preview.body}</p>
                ) : null}
              </div>
              <div className="note-card-foot">
                {badge || note.viaLine ? (
                  <div className="note-card-badges">
                    {badge}
                    {note.viaLine ? <span className="tag">LINE</span> : null}
                  </div>
                ) : null}
                <div className="note-card-meta">
                  <span>{note.author}</span>
                  <span>{formatTaipeiDateTime(displayTime)}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div className="note-list-view" data-view="list">
        {list.map((note) => {
          const preview = parseNoteCard(note.text);
          const displayTime = sort === "created_desc" || sort === "created_asc" ? note.createdAt : note.updatedAt;
          const badge = renderBadge(note);
          return (
            <article
              key={note.id}
              className="note-list-row"
              role="button"
              tabIndex={0}
              onClick={() => openDetail(note)}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                  e.preventDefault();
                  openDetail(note);
                }
              }}
            >
              <div className="note-list-main">
                {preview.title ? <h3 className="note-list-title">{preview.title}</h3> : null}
                {preview.body ? (
                  <p className={preview.title ? "note-list-excerpt" : "note-list-title"}>{preview.body}</p>
                ) : null}
                <div className="meta">
                  {badge}
                  {note.viaLine ? <span className="tag">LINE</span> : null}
                  <span>{note.author}</span>
                  <span>{formatTaipeiDateTime(displayTime)}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );

  return (
    <div className="notes-board">
      {/* 頂部搜尋列：右邊只放一顆「搜尋」按鈕 */}
      <form
        className="notes-search-row"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          syncUrl(sort, query);
        }}
      >
        <div className="notes-search">
          <IconSearch className="notes-search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="搜尋筆記標題或內文…"
            aria-label="搜尋筆記"
          />
          {query ? (
            <button
              type="button"
              className="notes-search-clear"
              onClick={() => handleQueryChange("")}
              aria-label="清除搜尋"
              title="清除搜尋"
            >
              <IconClose />
            </button>
          ) : null}
        </div>
        <button type="submit" className="btn btn-primary notes-search-submit">搜尋</button>
      </form>

      {/* 搜尋列下方工具列：左邊狀態文字，右邊純 icon 按鈕（漏斗、排序｜卡片／列表｜橘色圓形＋） */}
      <div className="notes-toolbar">
        <span className="notes-count" aria-live="polite">{countText}</span>
        <div className="notes-toolbar-actions">
          <button
            type="button"
            className={`icon-btn notes-icon-tool${hasNonDefaultFilter ? " active" : ""}`}
            onClick={() => setFilterOpen(true)}
            aria-label={hasNonDefaultFilter ? `篩選筆記（目前：${scopeTitle}）` : "篩選筆記（目前：未關聯演出）"}
            aria-haspopup="dialog"
            title={hasNonDefaultFilter ? `篩選：${scopeTitle}` : "篩選分類與演出"}
          >
            <IconFilter />
            {hasNonDefaultFilter ? <span className="notes-tool-dot" aria-hidden="true" /> : null}
          </button>

          <button
            type="button"
            className={`icon-btn notes-icon-tool${hasNonDefaultSort ? " active" : ""}`}
            onClick={() => setSortOpen(true)}
            aria-label={`排序方式（目前：${sortLabel}）`}
            aria-haspopup="dialog"
            title={`排序：${sortLabel}`}
          >
            <IconSort />
            {hasNonDefaultSort ? <span className="notes-tool-dot" aria-hidden="true" /> : null}
          </button>

          <span className="notes-toolbar-sep" aria-hidden="true" />

          <div className="notes-view-toggle" role="group" aria-label="檢視方式">
            <button
              type="button"
              className={viewMode === "cards" ? "on" : ""}
              aria-pressed={viewMode === "cards"}
              aria-label="卡片檢視"
              title="卡片檢視"
              onClick={() => chooseViewMode("cards")}
            >
              <IconGrid />
            </button>
            <button
              type="button"
              className={viewMode === "list" ? "on" : ""}
              aria-pressed={viewMode === "list"}
              aria-label="列表檢視"
              title="列表檢視"
              onClick={() => chooseViewMode("list")}
            >
              <IconList />
            </button>
          </div>

          {props.view !== "archived" ? (
            <>
              <span className="notes-toolbar-sep" aria-hidden="true" />
              <button
                type="button"
                className="notes-add-btn"
                onClick={() => setCreating(true)}
                aria-label="新增筆記"
                title="新增筆記"
              >
                <IconPlus />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* 啟用非預設篩選時顯示完整條件條（名稱長可自動換行，不截斷） */}
      {hasNonDefaultFilter ? (
        <div className="note-filter-bar notes-active-banner" role="status">
          <p>
            {props.view === "archived" ? "已封存" : ""}
            {props.view === "archived" && props.filter ? "・" : ""}
            {props.filter ? (
              <>
                <b>{props.filterLabel}</b>
                {props.filter.kind === "category" && (SHOW_SERIES as readonly string[]).includes(props.filter.category)
                  ? "（這類全部場次）"
                  : ""}
                的筆記
              </>
            ) : props.view === "all" ? (
              <><b>全部筆記</b>{sort === "nearest_show" ? "（依最近演出分區）" : "（含演出與營運）"}</>
            ) : (
              <>的筆記</>
            )}
          </p>
          <span className="note-filter-actions">
            <button type="button" className="notes-banner-btn" onClick={() => setFilterOpen(true)}>換篩選</button>
            <Link href={ideasHref({ q: query })}>回預設</Link>
          </span>
        </div>
      ) : null}

      {error ? <div className="notice" role="alert">{error}</div> : null}

      {/* 空狀態或筆記清單 */}
      {searchedNotes.length === 0 ? (
        <div className="empty notes-empty">
          {query.trim() ? (
            <>
              找不到包含「{query.trim()}」的筆記。<br />
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => handleQueryChange("")}>清除搜尋</button>
            </>
          ) : props.filter ? (
            <>
              沒有符合「{props.filterLabel}」的筆記。<br />
              <Link href={ideasHref()} className="notes-empty-link">回到未關聯演出</Link>
            </>
          ) : props.view === "archived" ? (
            "沒有封存的筆記。"
          ) : (
            <>
              還沒有筆記。<br />
              點右上角「＋」直接寫，或在群組打「/筆記 內容」。
            </>
          )}
        </div>
      ) : nearestSections ? (
        <div className="notes-sections" data-sort="nearest_show">
          {nearestSections.map((sec) => (
            <section key={sec.key} className="notes-group" data-section={sec.key} aria-label={sec.title}>
              <div className="notes-group-head">
                <h2>{sec.title}</h2>
                <span>{sec.notes.length} 則</span>
              </div>
              {renderCollection(sec.notes)}
            </section>
          ))}
        </div>
      ) : (
        renderCollection(visibleNotes)
      )}

      {/* 篩選彈窗（階層式：未關聯演出／看笑營運／演出筆記→各場演出） */}
      {filterOpen ? (
        <NoteFilterSheet
          view={props.view}
          filter={props.filter}
          sort={sort}
          query={query}
          counts={props.counts}
          allShows={props.allShows}
          onClose={() => setFilterOpen(false)}
        />
      ) : null}

      {/* 排序彈窗 */}
      {sortOpen ? (
        <NoteSortSheet sort={sort} onSelect={handleSortChange} onClose={() => setSortOpen(false)} />
      ) : null}

      {/* 新增筆記彈窗 */}
      {creating ? (
        <NoteFormSheet
          title="新增筆記"
          submitLabel="儲存筆記"
          initialText=""
          initialShowId={props.composerShowId}
          initialCategory={props.composerCategory}
          picker={props.picker}
          onClose={() => setCreating(false)}
          onSubmit={({ text, showId, category }) => {
            setCreating(false);
            const now = new Date().toISOString();
            const normalizedCategory = showId ? null : category;
            const showMeta = showId ? props.showMetaById[showId] : undefined;
            const temp: NoteCardItem = {
              id: `tmp-${Date.now()}`,
              text,
              author: props.me,
              createdAt: now,
              updatedAt: now,
              showId,
              showName: showMeta?.name ?? null,
              showDate: showMeta?.performanceDate ?? null,
              showSeries: showMeta?.series ?? null,
              category: normalizedCategory,
              viaLine: false,
            };
            const stays = fitsCurrentScope(showId, normalizedCategory);
            run(
              () => createIdea(fdOf({ text, show_id: showId ?? "", category: normalizedCategory ?? "" })),
              stays ? { kind: "add", note: temp } : undefined,
            );
          }}
        />
      ) : null}

      {/* 筆記詳情與編輯彈窗 */}
      {selectedNote ? (
        editingDetail && props.view !== "archived" ? (
          <NoteFormSheet
            title="編輯筆記"
            submitLabel="儲存變更"
            initialText={selectedNote.text}
            initialShowId={selectedNote.showId}
            initialCategory={selectedNote.category}
            picker={props.picker}
            onClose={() => setEditingDetail(false)}
            onArchive={() => {
              const target = selectedNote;
              closeDetail();
              run(
                () => setIdeaArchived(fdOf({ id: target.id, archive: "1", show_id: target.showId ?? "" })),
                { kind: "remove", id: target.id },
              );
            }}
            onSubmit={({ text, showId, category }) => {
              const target = selectedNote;
              setEditingDetail(false);
              const normalizedCategory = showId ? null : category;
              const showMeta = showId ? props.showMetaById[showId] : undefined;
              const stays = fitsCurrentScope(showId, normalizedCategory);
              if (!stays) closeDetail();
              run(
                () =>
                  updateIdea(
                    fdOf({
                      id: target.id,
                      text,
                      set_scope: "1",
                      show_id: showId ?? "",
                      from_show_id: target.showId ?? "",
                      category: normalizedCategory ?? "",
                    }),
                  ),
                stays
                  ? {
                      kind: "update",
                      id: target.id,
                      text,
                      showId,
                      showName: showMeta?.name ?? null,
                      showDate: showMeta?.performanceDate ?? null,
                      showSeries: showMeta?.series ?? null,
                      category: normalizedCategory,
                      updatedAt: new Date().toISOString(),
                    }
                  : { kind: "remove", id: target.id },
              );
            }}
          />
        ) : (
          <NoteDetailSheet
            note={selectedNote}
            archived={props.view === "archived"}
            onClose={closeDetail}
            onEdit={() => setEditingDetail(true)}
            onArchive={() => {
              const target = selectedNote;
              closeDetail();
              run(
                () => setIdeaArchived(fdOf({ id: target.id, archive: "1", show_id: target.showId ?? "" })),
                { kind: "remove", id: target.id },
              );
            }}
            onRestore={() => {
              const target = selectedNote;
              closeDetail();
              run(
                () => setIdeaArchived(fdOf({ id: target.id, archive: "0", show_id: target.showId ?? "" })),
                { kind: "remove", id: target.id },
              );
            }}
          />
        )
      ) : null}
    </div>
  );
}

function NoteFilterSheet(props: {
  view: IdeasView;
  filter: NoteFilter | null;
  sort: NoteSort;
  query: string;
  counts: { unassigned: number; ops: number; showNotes: number; allActive: number; archived: number };
  allShows: ShowOption[];
  onClose: () => void;
}) {
  useEscapeClose(true, props.onClose);

  // 演出筆記子清單可選按演出類別細看，預設「全部演出」從最新開始往前排
  const initialSeries: ShowSeries | "ALL" =
    props.filter?.kind === "category" && (SHOW_SERIES as readonly string[]).includes(props.filter.category)
      ? (props.filter.category as ShowSeries)
      : "ALL";
  const [seriesTab, setSeriesTab] = useState<ShowSeries | "ALL">(initialSeries);

  const visibleShows = seriesTab === "ALL" ? props.allShows : props.allShows.filter((s) => s.category === seriesTab);
  const baseView: IdeasView = props.view === "archived" ? "archived" : "all";
  const opsCategory = EXTRA_NOTE_CATEGORIES[0];

  const linkRow = (href: string, active: boolean, label: string, meta: string, subBadge?: string) => (
    <Link key={href} href={href} className={`pick-row${active ? " on" : ""}`} aria-current={active ? "true" : undefined} onClick={props.onClose}>
      <span className="pick-row-title">
        <span>{label}</span>
        {subBadge ? <small className="pick-row-sub">{subBadge}</small> : null}
      </span>
      <em>{meta}</em>
    </Link>
  );

  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet show-modal" role="dialog" aria-modal="true" aria-labelledby="filter-sheet-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="filter-sheet-title">篩選筆記</h2>
          <button type="button" className="icon-btn" onClick={props.onClose} aria-label="關閉"><IconClose /></button>
        </div>

        <section className="filter-section" aria-label="基本檢視">
          <h3>預設與全部</h3>
          <div className="pick-more">
            {linkRow(ideasHref({ view: "inbox", q: props.query }), props.view === "inbox" && !props.filter, "未關聯演出（預設）", `${props.counts.unassigned} 則`)}
            {linkRow(ideasHref({ view: "all", sort: props.sort, q: props.query }), props.view === "all" && !props.filter, "全部筆記", `${props.counts.allActive} 則`)}
            {linkRow(ideasHref({ view: "archived", sort: props.sort }), props.view === "archived" && !props.filter, "已封存", `${props.counts.archived} 則`)}
          </div>
        </section>

        <section className="filter-section" aria-label="看笑營運">
          <h3>{opsCategory}</h3>
          <div className="pick-more">
            {linkRow(
              ideasHref({ view: baseView, filter: { kind: "category", category: opsCategory }, sort: props.sort, q: props.query }),
              props.filter?.kind === "category" && props.filter.category === opsCategory,
              opsCategory,
              `${props.counts.ops} 則`,
            )}
          </div>
        </section>

        <section className="filter-section" aria-label={SHOW_NOTES_CATEGORY}>
          <h3>{SHOW_NOTES_CATEGORY}</h3>
          <div className="filter-chips" role="tablist" aria-label="演出分類篩選">
            <button type="button" role="tab" aria-selected={seriesTab === "ALL"} className={seriesTab === "ALL" ? "on" : ""} onClick={() => setSeriesTab("ALL")}>
              全部演出（{props.counts.showNotes}）
            </button>
            {SHOW_SERIES.map((series) => {
              const cnt = props.allShows.filter((s) => s.category === series).reduce((acc, s) => acc + s.count, 0);
              return (
                <button
                  key={series}
                  type="button"
                  role="tab"
                  aria-selected={seriesTab === series}
                  className={seriesTab === series ? "on" : ""}
                  onClick={() => setSeriesTab(series)}
                >
                  {series}（{cnt}）
                </button>
              );
            })}
          </div>
          <div className="pick-more">
            {seriesTab === "ALL"
              ? linkRow(
                  ideasHref({ view: baseView, filter: { kind: "shows" }, sort: props.sort, q: props.query }),
                  props.filter?.kind === "shows",
                  "全部演出筆記",
                  `${props.counts.showNotes} 則`,
                )
              : linkRow(
                  ideasHref({ view: baseView, filter: { kind: "category", category: seriesTab }, sort: props.sort, q: props.query }),
                  props.filter?.kind === "category" && props.filter.category === seriesTab,
                  `「${seriesTab}」全部場次`,
                  `${visibleShows.reduce((acc, s) => acc + s.count, 0)} 則`,
                )}
            {visibleShows.length > 0 ? (
              visibleShows.map((s) =>
                linkRow(
                  ideasHref({ view: baseView, filter: { kind: "show", showId: s.id }, sort: props.sort, q: props.query }),
                  props.filter?.kind === "show" && props.filter.showId === s.id,
                  s.name,
                  `${s.performanceDate ? `${formatMonthDay(s.performanceDate)}・` : ""}${s.count} 則`,
                  seriesTab === "ALL" ? s.category : undefined,
                ),
              )
            ) : (
              <div className="pick-row pick-row-muted">
                <span>這個分類目前沒有演出場次</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function NoteSortSheet(props: { sort: NoteSort; onSelect: (sort: NoteSort) => void; onClose: () => void }) {
  useEscapeClose(true, props.onClose);
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet note-sort-sheet" role="dialog" aria-modal="true" aria-labelledby="sort-sheet-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="sort-sheet-title">排序方式</h2>
          <button type="button" className="icon-btn" onClick={props.onClose} aria-label="關閉"><IconClose /></button>
        </div>
        <div className="pick-more">
          {NOTE_SORT_OPTIONS.map((opt) => {
            const on = props.sort === opt.value;
            return (
              <button key={opt.value} type="button" className={`pick-row${on ? " on" : ""}`} aria-pressed={on} onClick={() => props.onSelect(opt.value)}>
                <span>{opt.label}</span>
                {on ? <IconCheck className="sort-check" /> : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function NoteDetailSheet(props: {
  note: NoteCardItem;
  archived: boolean;
  onClose: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  useEscapeClose(true, props.onClose);
  const { note } = props;
  const editable = !props.archived && !note.id.startsWith("tmp-");
  const updatedDiffers = note.updatedAt !== note.createdAt;

  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet note-detail-sheet" role="dialog" aria-modal="true" aria-labelledby="note-detail-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="note-detail-title">筆記內容</h2>
          <button type="button" className="icon-btn" onClick={props.onClose} aria-label="關閉"><IconClose /></button>
        </div>

        <div className="note-detail-meta">
          {note.showName ? (
            <span className="tag free">
              {note.showDate ? `${formatMonthDay(note.showDate)}・` : ""}
              {note.showName}
            </span>
          ) : null}
          {!note.showName && note.category ? <span className="tag">{note.category}</span> : null}
          {!note.showName && !note.category ? <span className="tag">未關聯演出</span> : null}
          {note.viaLine ? <span className="tag">LINE</span> : null}
          <span>{note.author}</span>
          <span>建立 {formatTaipeiDateTime(note.createdAt)}</span>
          {updatedDiffers ? <span>更新 {formatTaipeiDateTime(note.updatedAt)}</span> : null}
        </div>

        <div className="note-detail-body">
          <RichText text={note.text} />
        </div>

        <div className="actions note-detail-actions">
          {editable ? (
            <>
              <button type="button" className="btn btn-primary" onClick={props.onEdit}>
                <IconEdit />
                編輯
              </button>
              <button type="button" className="btn btn-ghost" onClick={props.onClose}>關閉</button>
              <span className="spacer" />
              <button type="button" className="btn btn-danger" onClick={props.onArchive}>封存</button>
            </>
          ) : props.archived ? (
            <>
              <button type="button" className="btn btn-primary" onClick={props.onRestore}>還原筆記</button>
              <button type="button" className="btn btn-ghost" onClick={props.onClose}>關閉</button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={props.onClose}>關閉</button>
          )}
        </div>
      </div>
    </div>
  );
}

function NoteFormSheet(props: {
  title: string;
  submitLabel: string;
  initialText: string;
  initialShowId: string | null;
  initialCategory: ExtraNoteCategory | null;
  picker: PickerData;
  onClose: () => void;
  onArchive?: () => void;
  onSubmit: (v: { text: string; showId: string | null; category: ExtraNoteCategory | null }) => void;
}) {
  useEscapeClose(true, props.onClose);
  const [text, setText] = useState(props.initialText);
  const [showId, setShowId] = useState<string | null>(props.initialShowId);
  const [category, setCategory] = useState<ExtraNoteCategory | null>(props.initialShowId ? null : props.initialCategory);
  const [formError, setFormError] = useState<string | null>(null);

  const selectCategory = (cat: ExtraNoteCategory | null) => {
    setShowId(null);
    setCategory(cat);
  };

  const selectShow = (nextShowId: string | null) => {
    setShowId(nextShowId);
    if (nextShowId) setCategory(null);
  };

  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="note-form-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="note-form-title">{props.title}</h2>
          <button type="button" className="icon-btn" onClick={props.onClose} aria-label="關閉"><IconClose /></button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = text.trim();
            if (!trimmed) {
              setFormError("請填寫筆記內容");
              return;
            }
            setFormError(null);
            props.onSubmit({ text: trimmed, showId, category: showId ? null : category });
          }}
        >
          {formError ? <div className="notice" role="alert">{formError}</div> : null}

          <label className="field">
            <span>內容（第一行或 # 開頭會作為卡片標題，支援 Markdown）</span>
            <textarea
              className="textarea"
              name="text"
              required
              maxLength={4000}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"# 標題\n寫下重點、營運備忘或段子靈感…"}
              style={{ minHeight: 160 }}
            />
          </label>

          <div className="field">
            <span>分類（不掛演出時選用）</span>
            <div className="filter-chips" style={{ marginBottom: 0 }}>
              <button type="button" className={!showId && category === null ? "on" : ""} onClick={() => selectCategory(null)}>
                未關聯演出（一般）
              </button>
              {EXTRA_NOTE_CATEGORIES.map((cat) => (
                <button key={cat} type="button" className={!showId && category === cat ? "on" : ""} onClick={() => selectCategory(cat)}>
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>或關聯到演出筆記</span>
            <ShowPicker data={props.picker} value={showId} onChange={selectShow} />
          </div>

          <div className="actions">
            <button className="btn btn-primary" type="submit">{props.submitLabel}</button>
            <button className="btn btn-ghost" type="button" onClick={props.onClose}>取消</button>
          </div>
        </form>

        {props.onArchive ? (
          <div className="actions" style={{ marginTop: 16 }}>
            <button className="btn btn-danger" type="button" onClick={props.onArchive}>封存這則筆記</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
