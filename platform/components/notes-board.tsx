// 最後更新：2026-12-14 08:00（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：全新改版筆記頁主元件：支援 Google Keep 瀑布流卡片／列表切換、即時搜尋、漏斗兩段式篩選、排序與詳情／編輯面板。
"use client";

import Link from "next/link";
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
  ideasHref,
  isExtraNoteCategory,
  matchesNoteQuery,
  NO_SHOW,
  NOTE_SORT_OPTIONS,
  parseNoteCard,
  sortNotes,
  type CategoryOption,
  type ExtraNoteCategory,
  type IdeasView,
  type NoteFilter,
  type NoteSort,
  type ShowGroup,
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
  showSeries: ShowSeries | null;
  category: ExtraNoteCategory | null;
  imageUrl: string | null;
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
      showSeries?: ShowSeries | null;
      category?: ExtraNoteCategory | null;
      imageUrl?: string | null;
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
          ...(p.showId !== undefined ? { showId: p.showId, showName: p.showName ?? null, showSeries: p.showSeries ?? null } : {}),
          ...(p.category !== undefined ? { category: p.category } : {}),
          ...(p.imageUrl !== undefined ? { imageUrl: p.imageUrl } : {}),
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
  showSeriesById: Record<string, ShowSeries>;
  showGroups: ShowGroup[];
  categories: CategoryOption[];
  counts: { unassigned: number; allActive: number; archived: number };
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

  // 即時把排序與搜尋字同步到網址列（不觸發整頁重載）
  const syncUrl = (nextSort: NoteSort, nextQuery: string) => {
    const href = ideasHref({ view: props.view, filter: props.filter, sort: nextSort, q: nextQuery });
    window.history.replaceState(null, "", href);
  };

  const handleQueryChange = (val: string) => {
    setQuery(val);
    syncUrl(sort, val);
  };

  const handleSortChange = (nextSort: NoteSort) => {
    setSort(nextSort);
    setSortOpen(false);
    syncUrl(nextSort, query);
  };

  const allShows = useMemo(
    () => [props.picker.next, ...props.picker.upcoming, ...props.picker.more].filter((s): s is NonNullable<typeof s> => !!s),
    [props.picker],
  );
  const showNameOf = (id: string | null) => (id ? (allShows.find((s) => s.id === id)?.name ?? null) : null);

  const fitsCurrentScope = (showId: string | null, category: ExtraNoteCategory | null): boolean => {
    if (props.view === "inbox" && !props.filter) return showId === null;
    if (!props.filter) return true;
    if (props.filter.kind === "show") return showId === props.filter.showId;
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

  const visibleNotes = useMemo(() => {
    const searched = query.trim() ? notes.filter((n) => matchesNoteQuery(n.text, query)) : notes;
    return sortNotes(searched, sort);
  }, [notes, query, sort]);

  const selectedNote = useMemo(() => notes.find((n) => n.id === selectedId) ?? null, [notes, selectedId]);

  const sortLabel = NOTE_SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "最近更新";
  const hasNonDefaultFilter = !!props.filter || props.view !== "inbox";

  const scopeTitle = props.filter
    ? `${props.view === "archived" ? "已封存・" : ""}${props.filterLabel ?? ""}`
    : props.view === "archived"
      ? "已封存"
      : props.view === "all"
        ? "全部筆記"
        : "未關聯演出";

  const countText = query.trim()
    ? `${scopeTitle}・符合 ${visibleNotes.length} / ${notes.length} 則`
    : `${scopeTitle}・${notes.length} 則`;

  const openDetail = (note: NoteCardItem) => {
    setSelectedId(note.id);
    setEditingDetail(false);
  };

  const closeDetail = () => {
    setSelectedId(null);
    setEditingDetail(false);
  };

  return (
    <div className="notes-board">
      {/* 頂部搜尋列＋篩選漏斗 */}
      <div className="notes-search-row">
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
            >
              <IconClose />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          className={`icon-btn notes-filter-btn${hasNonDefaultFilter ? " active" : ""}`}
          onClick={() => setFilterOpen(true)}
          aria-label={hasNonDefaultFilter ? `篩選筆記（目前：${scopeTitle}）` : "篩選筆記（目前：未關聯演出）"}
          aria-haspopup="dialog"
          title="篩選分類與演出"
        >
          <IconFilter />
          {hasNonDefaultFilter ? <span className="notes-filter-dot" aria-hidden="true" /> : null}
        </button>
      </div>

      {/* 工具列：筆數摘要在左，排序、卡片／列表切換、新增在右 */}
      <div className="notes-toolbar">
        <span className="notes-count" aria-live="polite">{countText}</span>
        <div className="notes-toolbar-actions">
          <button
            type="button"
            className="notes-tool-pill"
            onClick={() => setSortOpen(true)}
            aria-haspopup="dialog"
            aria-label={`排序：${sortLabel}`}
            title={`排序：${sortLabel}`}
          >
            <IconSort />
            <span className="desk-only">{sortLabel}</span>
          </button>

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
            <button
              type="button"
              className="notes-add-btn"
              onClick={() => setCreating(true)}
              aria-label="新增筆記"
              title="新增筆記"
            >
              <IconPlus />
              <span className="desk-only">新增</span>
            </button>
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
              <><b>全部筆記</b>（含所有演出與分類）</>
            ) : (
              <>的筆記</>
            )}
          </p>
          <span className="note-filter-actions">
            <button type="button" className="notes-banner-btn" onClick={() => setFilterOpen(true)}>換篩選</button>
            <Link href={ideasHref({ sort, q: query })}>回預設</Link>
          </span>
        </div>
      ) : null}

      {error ? <div className="notice" role="alert">{error}</div> : null}

      {/* 空狀態 */}
      {visibleNotes.length === 0 ? (
        <div className="empty notes-empty">
          {query.trim() ? (
            <>
              找不到包含「{query.trim()}」的筆記。<br />
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => handleQueryChange("")}>清除搜尋</button>
            </>
          ) : props.filter ? (
            <>
              沒有符合「{props.filterLabel}」的筆記。<br />
              <Link href={ideasHref({ sort })} className="notes-empty-link">回到未關聯演出</Link>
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
      ) : viewMode === "cards" ? (
        /* Google Keep 式瀑布流卡片 */
        <div className="note-masonry" data-view="cards">
          {visibleNotes.map((note) => {
            const preview = parseNoteCard(note.text, note.imageUrl);
            const displayTime = sort === "updated_desc" ? note.updatedAt : note.createdAt;
            const badge = note.showName ?? note.category;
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
                {preview.thumbnail ? (
                  <div className="note-card-thumb">
                    <img src={preview.thumbnail} alt="" loading="lazy" />
                  </div>
                ) : null}
                <div className="note-card-content">
                  {preview.title ? <h3 className="note-card-title">{preview.title}</h3> : null}
                  {preview.body ? (
                    <p className={preview.title ? "note-card-body" : "note-card-lead"}>{preview.body}</p>
                  ) : null}
                </div>
                <div className="note-card-foot">
                  <div className="note-card-badges">
                    {badge ? <span className={`tag${note.showId ? " free" : ""}`}>{badge}</span> : null}
                    {note.viaLine ? <span className="tag">LINE</span> : null}
                  </div>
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
        /* 精簡列表檢視 */
        <div className="note-list-view" data-view="list">
          {visibleNotes.map((note) => {
            const preview = parseNoteCard(note.text, note.imageUrl);
            const displayTime = sort === "updated_desc" ? note.updatedAt : note.createdAt;
            const badge = note.showName ?? note.category;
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
                    {badge ? <span className={`tag${note.showId ? " free" : ""}`}>{badge}</span> : null}
                    {note.viaLine ? <span className="tag">LINE</span> : null}
                    <span>{note.author}</span>
                    <span>{formatTaipeiDateTime(displayTime)}</span>
                  </div>
                </div>
                {preview.thumbnail ? (
                  <div className="note-list-thumb">
                    <img src={preview.thumbnail} alt="" loading="lazy" />
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* 篩選彈窗（漏斗圖示開啟） */}
      {filterOpen ? (
        <NoteFilterSheet
          view={props.view}
          filter={props.filter}
          sort={sort}
          query={query}
          counts={props.counts}
          categories={props.categories}
          showGroups={props.showGroups}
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
          initialImageUrl=""
          picker={props.picker}
          onClose={() => setCreating(false)}
          onSubmit={({ text, showId, category, imageUrl }) => {
            setCreating(false);
            const now = new Date().toISOString();
            const normalizedCategory = showId ? null : category;
            const temp: NoteCardItem = {
              id: `tmp-${Date.now()}`,
              text,
              author: props.me,
              createdAt: now,
              updatedAt: now,
              showId,
              showName: showNameOf(showId),
              showSeries: showId ? (props.showSeriesById[showId] ?? null) : null,
              category: normalizedCategory,
              imageUrl,
              viaLine: false,
            };
            const stays = fitsCurrentScope(showId, normalizedCategory);
            run(
              () => createIdea(fdOf({ text, show_id: showId ?? "", category: normalizedCategory ?? "", image_url: imageUrl ?? "" })),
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
            initialImageUrl={selectedNote.imageUrl ?? ""}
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
            onSubmit={({ text, showId, category, imageUrl }) => {
              const target = selectedNote;
              setEditingDetail(false);
              const normalizedCategory = showId ? null : category;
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
                      image_url: imageUrl ?? "",
                    }),
                  ),
                stays
                  ? {
                      kind: "update",
                      id: target.id,
                      text,
                      showId,
                      showName: showNameOf(showId),
                      showSeries: showId ? (props.showSeriesById[showId] ?? null) : null,
                      category: normalizedCategory,
                      imageUrl,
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
  counts: { unassigned: number; allActive: number; archived: number };
  categories: CategoryOption[];
  showGroups: ShowGroup[];
  onClose: () => void;
}) {
  useEscapeClose(true, props.onClose);

  // 預設選中目前篩選所屬的演出分類，否則選第一個有筆記的演出分類
  const initialSeries: ShowSeries = (() => {
    if (props.filter?.kind === "category" && (SHOW_SERIES as readonly string[]).includes(props.filter.category)) {
      return props.filter.category as ShowSeries;
    }
    if (props.filter?.kind === "show") {
      const targetShowId = props.filter.showId;
      const found = props.showGroups.find((g) => g.shows.some((s) => s.id === targetShowId));
      if (found) return found.category;
    }
    return props.showGroups[0]?.category ?? SHOW_SERIES[0];
  })();

  const [selectedSeries, setSelectedSeries] = useState<ShowSeries>(initialSeries);
  const countOf = (cat: string) => props.categories.find((c) => c.category === cat)?.count ?? 0;
  const activeGroup = props.showGroups.find((g) => g.category === selectedSeries) ?? null;
  const baseView: IdeasView = props.view === "archived" ? "archived" : "all";

  const linkRow = (href: string, active: boolean, label: string, meta: string) => (
    <Link key={href} href={href} className={`pick-row${active ? " on" : ""}`} aria-current={active ? "true" : undefined} onClick={props.onClose}>
      <span>{label}</span>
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

        <section className="filter-section" aria-label="基本範圍">
          <h3>範圍</h3>
          <div className="pick-more">
            {linkRow(ideasHref({ view: "inbox", sort: props.sort, q: props.query }), props.view === "inbox" && !props.filter, "未關聯演出（預設）", `${props.counts.unassigned} 則`)}
            {linkRow(ideasHref({ view: "all", sort: props.sort, q: props.query }), props.view === "all" && !props.filter, "全部筆記（含演出）", `${props.counts.allActive} 則`)}
            {linkRow(ideasHref({ view: "archived", sort: props.sort }), props.view === "archived" && !props.filter, "已封存的筆記", `${props.counts.archived} 則`)}
          </div>
        </section>

        <section className="filter-section" aria-label="其他分類">
          <h3>其他分類</h3>
          <div className="pick-more">
            {EXTRA_NOTE_CATEGORIES.map((cat) =>
              linkRow(
                ideasHref({ view: baseView, filter: { kind: "category", category: cat }, sort: props.sort, q: props.query }),
                props.filter?.kind === "category" && props.filter.category === cat,
                cat,
                `${countOf(cat)} 則`,
              ),
            )}
            {linkRow(
              ideasHref({ view: baseView, filter: { kind: "category", category: NO_SHOW }, sort: props.sort, q: props.query }),
              props.filter?.kind === "category" && props.filter.category === NO_SHOW,
              "一般未分類（無演出）",
              `${countOf(NO_SHOW)} 則`,
            )}
          </div>
        </section>

        <section className="filter-section" aria-label="演出分類與場次">
          <h3>演出分類與場次</h3>
          <div className="filter-chips" role="tablist" aria-label="演出分類">
            {SHOW_SERIES.map((series) => (
              <button
                key={series}
                type="button"
                role="tab"
                aria-selected={selectedSeries === series}
                className={selectedSeries === series ? "on" : ""}
                onClick={() => setSelectedSeries(series)}
              >
                {series}（{countOf(series)}）
              </button>
            ))}
          </div>
          <div className="pick-more">
            {linkRow(
              ideasHref({ view: baseView, filter: { kind: "category", category: selectedSeries }, sort: props.sort, q: props.query }),
              props.filter?.kind === "category" && props.filter.category === selectedSeries,
              `「${selectedSeries}」全部場次`,
              `${countOf(selectedSeries)} 則`,
            )}
            {activeGroup && activeGroup.shows.length > 0 ? (
              activeGroup.shows.map((s) =>
                linkRow(
                  ideasHref({ view: baseView, filter: { kind: "show", showId: s.id }, sort: props.sort, q: props.query }),
                  props.filter?.kind === "show" && props.filter.showId === s.id,
                  s.name,
                  `${s.performanceDate ? `${formatMonthDay(s.performanceDate)}・` : ""}${s.count} 則`,
                ),
              )
            ) : (
              <div className="pick-row pick-row-muted">
                <span>這個分類目前還沒有關聯到場次的筆記</span>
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

        {note.imageUrl ? (
          <div className="note-detail-cover">
            <img src={note.imageUrl} alt="" />
          </div>
        ) : null}

        <div className="note-detail-meta">
          {note.showName ? <span className="tag free">{note.showName}</span> : null}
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
  initialImageUrl: string;
  picker: PickerData;
  onClose: () => void;
  onArchive?: () => void;
  onSubmit: (v: { text: string; showId: string | null; category: ExtraNoteCategory | null; imageUrl: string | null }) => void;
}) {
  useEscapeClose(true, props.onClose);
  const [text, setText] = useState(props.initialText);
  const [showId, setShowId] = useState<string | null>(props.initialShowId);
  const [category, setCategory] = useState<ExtraNoteCategory | null>(props.initialShowId ? null : props.initialCategory);
  const [imageUrl, setImageUrl] = useState(props.initialImageUrl);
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
            const img = imageUrl.trim();
            if (img && !/^(?:https?:\/\/|\/(?!\/))\S+$/.test(img)) {
              setFormError("縮圖網址需以 https://、http:// 或 / 開頭");
              return;
            }
            setFormError(null);
            props.onSubmit({ text: trimmed, showId, category: showId ? null : category, imageUrl: img || null });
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
              placeholder={"# 標題\n寫下重點、聯絡方式或段子靈感…"}
              style={{ minHeight: 160 }}
            />
          </label>

          <div className="field">
            <span>非演出分類（不掛演出時選用）</span>
            <div className="filter-chips" style={{ marginBottom: 0 }}>
              <button type="button" className={!showId && category === null ? "on" : ""} onClick={() => selectCategory(null)}>
                一般未分類
              </button>
              {EXTRA_NOTE_CATEGORIES.map((cat) => (
                <button key={cat} type="button" className={!showId && category === cat ? "on" : ""} onClick={() => selectCategory(cat)}>
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>或關聯到演出場次</span>
            <ShowPicker data={props.picker} value={showId} onChange={selectShow} />
          </div>

          <label className="field">
            <span>縮圖網址（選填）</span>
            <input
              className="input"
              type="text"
              name="image_url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... 或 /...（也可在內文寫 ![說明](網址)）"
            />
          </label>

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
