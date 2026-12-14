// 最後更新：2026-12-14 09:30（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第七輪：詳情視窗改成 Keep 式版面（大標題、內文直接放底色、分類 tag 左下、作者時間右下、底部精簡 icon 操作列）；新增／編輯表單的分類改成跟篩選面板同一套清單（演出筆記／看笑營運／未分類筆記單選，演出筆記展開今年＋即將演出、其他年份彈窗），未選場次不能存。第六輪：區塊標題定案風格 B（拿掉 A／C 與 hs 預覽參數）；卡片只留標題、摘要與分類 tag（tag 統一低調樣式）；詳情視窗以筆記標題當標題，分類／作者／建立時間移到內容下方小區塊。第五輪：三大區標題改成三種克制風格（預覽參數 hs=a|b|c 切換，預設 A）；最近演出第一次進來只展開尚未演出；演出清單只列即將演出＋今年，其他年份改用「其他年份…」彈窗（年份切換＋搜尋）。第四輪：預設最近更新；工具列三場快捷演出 chip；最近演出三大區可收合（記在 localStorage）並加橘色區隔；演出清單改成搜尋＋即將演出＋依年份收合、在固定高度內捲動。第三輪：分類清單式篩選（手機底部抽屜／桌機漏斗 popover，演出筆記可展開各場）、預設全部＋最近演出三區且每場一組加場次小標題、工具列顯示目前分類並可一鍵回全部筆記。
"use client";

import Link from "next/link";
import { useEffect, useMemo, useOptimistic, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createIdea, setIdeaArchived, updateIdea } from "@/app/(app)/ideas/actions";
import {
  IconArchive, IconCheck, IconChevron, IconChevronLeft, IconClose, IconEdit, IconFilter, IconGrid, IconList, IconPlus, IconRestore, IconSearch, IconSort,
} from "@/components/icons";
import RichText from "@/components/rich-text";
import type { PickerData } from "@/components/show-picker";
import { formatMonthDay, formatTaipeiDateTime } from "@/lib/dates";
import {
  DEFAULT_NOTE_SORT,
  groupNotesByNearestShow,
  matchesShowQuery,
  ideasHref,
  matchesNoteQuery,
  noteCategory,
  noteDetailParts,
  NOTE_SORT_OPTIONS,
  OPS_NOTES,
  OTHER_NOTES,
  parseNoteCard,
  SHOW_NOTES,
  shortShowName,
  sortNotes,
  splitShowPicker,
  type CategoryOption,
  type ExtraNoteCategory,
  type NearestShowGroup,
  type NoteCategory,
  type NoteFilter,
  type NoteSort,
  type QuickShow,
  type ShowOption,
} from "@/lib/note-filter";
import type { ShowSeries } from "@/lib/shows";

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

// 「最近演出」三大區的收合狀態：存成收合中的區塊 key 陣列（JSON）。
// 沒存過（第一次進來）＝只展開「尚未演出」，其他筆記與已演完先收合；使用者點過後照存的狀態。
// 第五輪換新 key（v2），第四輪留下的舊值（當時預設全展開）不沿用。
const SECTIONS_STORAGE_KEY = "jk_notes_collapsed_sections_v2";
const DEFAULT_COLLAPSED = JSON.stringify(["others", "past"]);
const sectionListeners = new Set<() => void>();
function subscribeSections(cb: () => void) {
  sectionListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SECTIONS_STORAGE_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    sectionListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}
function readSections(): string {
  try {
    return window.localStorage.getItem(SECTIONS_STORAGE_KEY) ?? DEFAULT_COLLAPSED;
  } catch {
    return DEFAULT_COLLAPSED;
  }
}
const getServerSections = () => DEFAULT_COLLAPSED;
function parseCollapsed(raw: string): Set<string> {
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}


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
  options: { categories: CategoryOption[]; shows: ShowOption[] };
  counts: { all: number; archived: number };
  quickShows: QuickShow[];
  today: string;
  archived: boolean;
  filter: NoteFilter | null;
  filterLabel: string;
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
  const collapsedRaw = useSyncExternalStore(subscribeSections, readSections, getServerSections);
  const collapsed = useMemo(() => parseCollapsed(collapsedRaw), [collapsedRaw]);
  const toggleSection = (key: string) => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    try {
      window.localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // ignore
    }
    for (const cb of sectionListeners) cb();
  };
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
    const href = ideasHref({ archived: props.archived, filter: props.filter, sort: nextSort, q: nextQuery });
    window.history.replaceState(null, "", href);
  };

  const handleQueryChange = (val: string) => {
    setQuery(val);
    syncUrl(sort, val);
  };

  const handleSortChange = (nextSort: NoteSort) => {
    setSortOpen(false);
    setSort(nextSort);
    syncUrl(nextSort, query);
  };

  /** 新增或改分類後，這則還在不在目前的分類裡（不在就從畫面拿掉）。 */
  const fitsCurrentScope = (showId: string | null, category: ExtraNoteCategory | null): boolean => {
    const f = props.filter;
    if (!f) return true;
    if (f.kind === "show") return showId === f.showId;
    if (f.kind === "category") return noteCategory(showId, category) === f.category;
    return showId !== null;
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

  // 筆記表單可掛的演出（伺服器算好的 pickableShows：演出類、含已演完），轉成篩選清單同一種格式
  const formShows = useMemo<ShowOption[]>(() => {
    const seen = new Set<string>();
    const out: ShowOption[] = [];
    for (const s of [...props.picker.upcoming, ...props.picker.more]) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      out.push({ id: s.id, name: s.name, performanceDate: s.performanceDate, series: props.showMetaById[s.id]?.series ?? "看我笑話", count: 0 });
    }
    return out;
  }, [props.picker, props.showMetaById]);

  const sortLabel = NOTE_SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "最近演出";
  const hasNonDefaultFilter = !!props.filter || props.archived;
  const hasNonDefaultSort = sort !== DEFAULT_NOTE_SORT;

  const scopeTitle = props.archived ? (props.filter ? `已封存・${props.filterLabel}` : "已封存") : props.filterLabel;
  const countText = query.trim() ? `符合 ${searchedNotes.length} / ${notes.length} 則` : `${notes.length} 則`;

  const openDetail = (note: NoteCardItem) => {
    setSelectedId(note.id);
    setEditingDetail(false);
  };

  const closeDetail = () => {
    setSelectedId(null);
    setEditingDetail(false);
  };

  // 卡片標籤：演出筆記標場次（在「最近演出」的場次群組裡已有小標題就不重複），其餘標分類名；全部同一種低調樣式（.note-tag）
  const renderBadge = (note: NoteCardItem, inShowGroup: boolean) => {
    if (note.showId) return inShowGroup ? null : <span className="note-tag">{note.showName ?? SHOW_NOTES}</span>;
    return <span className="note-tag">{noteCategory(null, note.category)}</span>;
  };

  const renderCollection = (list: NoteCardItem[], inShowGroup = false) =>
    viewMode === "cards" ? (
      <div className="note-masonry" data-view="cards">
        {list.map((note) => {
          const preview = parseNoteCard(note.text);
          const badge = renderBadge(note, inShowGroup);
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
              {/* 卡片只留標題、摘要與分類 tag；作者、時間、LINE 來源在詳情視窗最下方 */}
              {badge ? (
                <div className="note-card-foot">
                  <div className="note-card-badges">{badge}</div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    ) : (
      <div className="note-list-view" data-view="list">
        {list.map((note) => {
          const preview = parseNoteCard(note.text);
          const displayTime = sort === "created_desc" || sort === "created_asc" ? note.createdAt : note.updatedAt;
          const badge = renderBadge(note, inShowGroup);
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
                  {note.viaLine ? <span className="note-tag">LINE</span> : null}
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
        <div className="notes-status" aria-live="polite">
          <b className="notes-status-name" title={scopeTitle}>{scopeTitle}</b>
          <span className="notes-count">・{countText}</span>
          {hasNonDefaultFilter ? (
            <Link href={ideasHref({ sort, q: query })} className="notes-reset" aria-label="回全部筆記">
              <IconClose />
              <span>全部筆記</span>
            </Link>
          ) : null}
        </div>
        {props.quickShows.length > 0 && !props.archived ? (
          <nav className="notes-quick" aria-label="即將演出的快捷篩選">
            {props.quickShows.map((s) => {
              const on = props.filter?.kind === "show" && props.filter.showId === s.id;
              const dateText = s.label.slice(0, s.label.indexOf(" "));
              const nameText = s.label.slice(s.label.indexOf(" ") + 1);
              return (
                <Link
                  key={s.id}
                  href={on ? ideasHref({ sort, q: query }) : ideasHref({ filter: { kind: "show", showId: s.id }, sort, q: query })}
                  replace
                  scroll={false}
                  className={`notes-quick-chip${on ? " on" : ""}`}
                  aria-current={on ? "true" : undefined}
                  aria-label={on ? `取消篩選：${s.performanceDate} ${s.name}` : `只看 ${s.performanceDate} ${s.name} 的筆記`}
                  title={`${s.performanceDate} ${s.name}`}
                >
                  <b>{dateText}</b>
                  <span>{nameText}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}
        <div className="notes-toolbar-actions">
          <div className="notes-filter-anchor">
            <button
              type="button"
              className={`icon-btn notes-icon-tool${hasNonDefaultFilter ? " active" : ""}`}
              onClick={() => setFilterOpen((v) => !v)}
              aria-label={`篩選分類（目前：${scopeTitle}）`}
              aria-haspopup="dialog"
              aria-expanded={filterOpen}
              title={`分類：${scopeTitle}`}
            >
              <IconFilter />
              {hasNonDefaultFilter ? <span className="notes-tool-dot" aria-hidden="true" /> : null}
            </button>
            {filterOpen ? (
              <NoteFilterMenu
                archived={props.archived}
                filter={props.filter}
                sort={sort}
                query={query}
                counts={props.counts}
                options={props.options}
                today={props.today}
                onClose={() => setFilterOpen(false)}
              />
            ) : null}
          </div>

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

          {!props.archived ? (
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
              「{props.filterLabel}」{props.archived ? "沒有封存的筆記" : "還沒有筆記"}。<br />
              <Link href={ideasHref({ sort })} className="notes-empty-link">回全部筆記</Link>
            </>
          ) : props.archived ? (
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
            <section
              key={sec.key}
              className={`notes-group notes-section${collapsed.has(sec.key) ? " collapsed" : ""}`}
              data-section={sec.key}
              aria-label={sec.title}
            >
              {/* 只有「其他筆記」一區（例如篩看笑營運）時，區塊標題多餘就不顯示、也不能收合 */}
              {sec.key === "others" && nearestSections.length === 1 ? null : (
                <h2 className="notes-section-title">
                  <button
                    type="button"
                    className="notes-section-head"
                    aria-expanded={!collapsed.has(sec.key)}
                    aria-controls={`notes-sec-${sec.key}`}
                    onClick={() => toggleSection(sec.key)}
                  >
                    <IconChevron className="notes-section-chev" />
                    <span className="notes-section-name">{sec.title}</span>
                    <span className="notes-section-rule" aria-hidden="true" />
                    <span className="notes-section-count">{sec.count} 則</span>
                  </button>
                </h2>
              )}
              {collapsed.has(sec.key) && !(sec.key === "others" && nearestSections.length === 1) ? null : (
                <div className="notes-section-body" id={`notes-sec-${sec.key}`}>
                  {sec.groups.length > 0
                    ? sec.groups.map((g) => (
                        <div key={g.showId} className="notes-show-group" data-show-id={g.showId}>
                          <ShowGroupHead group={g} />
                          {renderCollection(g.notes, true)}
                        </div>
                      ))
                    : renderCollection(sec.notes)}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        renderCollection(visibleNotes)
      )}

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
          shows={formShows}
          showMetaById={props.showMetaById}
          today={props.today}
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
        editingDetail && !props.archived ? (
          <NoteFormSheet
            title="編輯筆記"
            submitLabel="儲存變更"
            initialText={selectedNote.text}
            initialShowId={selectedNote.showId}
            initialCategory={selectedNote.category}
            shows={formShows}
            showMetaById={props.showMetaById}
            today={props.today}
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
            archived={props.archived}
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

/** 「最近演出」裡每場演出的小標題：日期＋演出名＋筆數。 */
function ShowGroupHead({ group }: { group: NearestShowGroup<NoteCardItem> }) {
  return (
    <h3 className="notes-show-head">
      <span className="notes-show-date">{group.showDate ? formatMonthDay(group.showDate) : "未定日期"}</span>
      <span className="notes-show-name">{group.showName ?? "演出"}</span>
      <span className="notes-show-count">{group.notes.length}</span>
    </h3>
  );
}

/**
 * 分類篩選清單（像 Apple Notes 資料夾／Keep 標籤）：全部筆記、演出筆記（可展開各場演出，最新場次在前）、看笑營運、
 * 未分類筆記，最下面一個不起眼的「已封存」。每列右側筆數、選中的高亮＋勾選；點一下就套用並關閉。
 * 手機是底部抽屜，桌機（≥900px）是從漏斗往下展開的 popover（同一份 DOM，靠 CSS 切換）。
 */
/** 篩選面板與筆記表單共用的清單列內容：左邊（小字日期＋）名稱，右邊筆數（可省略）與勾選。外層由呼叫端包成連結或按鈕，class 都是 .nf-row。 */
function NfRowBody(props: { on: boolean; label: string; sub?: string; count?: number | null; extra?: ReactNode }) {
  return (
    <>
      <span className="nf-label">
        {props.sub ? <small className="nf-sub">{props.sub}</small> : null}
        <span className="nf-name">{props.label}</span>
        {props.extra}
      </span>
      <span className="nf-count">{props.count ?? ""}</span>
      <span className="nf-check" aria-hidden="true">{props.on ? <IconCheck /> : null}</span>
    </>
  );
}

/** 場次列的日期小字：今年用 M/D（週），跨年度用 YYYY/MM/DD，沒日期寫「未定日期」。 */
function showRowSub(s: Pick<ShowOption, "performanceDate">, fullDate?: boolean): string {
  if (!s.performanceDate) return "未定日期";
  return fullDate ? s.performanceDate.replaceAll("-", "/") : formatMonthDay(s.performanceDate);
}

function NoteFilterMenu(props: {
  archived: boolean;
  filter: NoteFilter | null;
  sort: NoteSort;
  query: string;
  counts: { all: number; archived: number };
  options: { categories: CategoryOption[]; shows: ShowOption[] };
  today: string;
  onClose: () => void;
}) {
  const [yearsOpen, setYearsOpen] = useState(false);
  useEscapeClose(!yearsOpen, props.onClose);
  const f = props.archived ? null : props.filter;
  const selectedCategory: NoteCategory | null = f?.kind === "category" ? f.category : null;
  const selectedShow = f?.kind === "show" ? f.showId : null;
  const [showsOpen, setShowsOpen] = useState(selectedCategory === SHOW_NOTES || selectedShow !== null);
  const count = (c: NoteCategory) => props.options.categories.find((o) => o.category === c)?.count ?? 0;
  const href = (filter: NoteFilter | null, archived = false) => ideasHref({ filter, archived, sort: props.sort, q: props.query });

  const row = (o: { href: string; on: boolean; label: string; count: number; className?: string; sub?: string }) => (
    <Link
      key={o.href}
      href={o.href}
      replace
      scroll={false}
      className={`nf-row${o.on ? " on" : ""}${o.className ? ` ${o.className}` : ""}`}
      aria-current={o.on ? "true" : undefined}
      onClick={props.onClose}
    >
      <NfRowBody on={o.on} label={o.label} sub={o.sub} count={o.count} />
    </Link>
  );

  return (
    <>
      <div className="nf-backdrop" onClick={props.onClose} aria-hidden="true" />
      <div className="nf-menu" role="dialog" aria-modal="true" aria-labelledby="nf-title">
        <div className="nf-head">
          <h2 id="nf-title">分類</h2>
          <button type="button" className="icon-btn nf-close" onClick={props.onClose} aria-label="關閉"><IconClose /></button>
        </div>
        <nav className="nf-list" aria-label="筆記分類">
          {row({ href: href(null), on: !props.archived && !f, label: "全部筆記", count: props.counts.all })}
          <div className={`nf-folder${showsOpen ? " open" : ""}`}>
            <button
              type="button"
              className="nf-toggle"
              aria-expanded={showsOpen}
              aria-controls="nf-shows"
              aria-label={showsOpen ? "收合各場演出" : "展開各場演出"}
              onClick={() => setShowsOpen((v) => !v)}
            >
              <IconChevron />
            </button>
            {row({ href: href({ kind: "category", category: SHOW_NOTES }), on: selectedCategory === SHOW_NOTES, label: SHOW_NOTES, count: count(SHOW_NOTES), className: "nf-row-folder" })}
          </div>
          {showsOpen ? (
            <ShowPickerList
              shows={props.options.shows}
              today={props.today}
              selectedShow={selectedShow}
              onOpenOtherYears={() => setYearsOpen(true)}
              renderRow={(s, fullDate) =>
                row({
                  href: href({ kind: "show", showId: s.id }),
                  on: selectedShow === s.id,
                  label: s.name,
                  sub: showRowSub(s, fullDate),
                  count: s.count,
                  className: "nf-row-show",
                })
              }
            />
          ) : null}
          {row({ href: href({ kind: "category", category: OPS_NOTES }), on: selectedCategory === OPS_NOTES, label: OPS_NOTES, count: count(OPS_NOTES) })}
          {row({ href: href({ kind: "category", category: OTHER_NOTES }), on: selectedCategory === OTHER_NOTES, label: OTHER_NOTES, count: count(OTHER_NOTES) })}
          {row({ href: href(null, true), on: props.archived, label: "已封存", count: props.counts.archived, className: "nf-row-muted" })}
        </nav>
      </div>
      {yearsOpen ? (
        <OtherYearsModal
          shows={props.options.shows}
          today={props.today}
          selectedShow={selectedShow}
          onBack={() => setYearsOpen(false)}
          renderRow={(s) => {
            const on = selectedShow === s.id;
            return (
              <Link
                key={s.id}
                href={href({ kind: "show", showId: s.id })}
                replace
                scroll={false}
                className={`nf-row nf-row-show${on ? " on" : ""}`}
                aria-current={on ? "true" : undefined}
                onClick={props.onClose}
              >
                <NfRowBody on={on} label={s.name} sub={showRowSub(s)} count={s.count} />
              </Link>
            );
          }}
        />
      ) : null}
    </>
  );
}

/**
 * 「演出筆記」展開後的演出清單：只列「即將演出」（含跨到明年）與「今年已演完」，
 * 其他年份收在最底下一顆「其他年份…」按鈕，點了開 OtherYearsModal（年份切換＋搜尋）。
 * 如果目前選的那場在其他年份，也會補在清單裡（顯示完整日期），讓使用者看得到勾選。
 */
function ShowPickerList(props: {
  shows: ShowOption[];
  today: string;
  selectedShow: string | null;
  onOpenOtherYears: () => void;
  renderRow: (s: ShowOption, fullDate?: boolean) => ReactNode;
  id?: string;
  className?: string;
  emptyText?: string;
}) {
  const split = useMemo(() => splitShowPicker(props.shows, props.today), [props.shows, props.today]);
  const year = props.today.slice(0, 4);
  const selectedOther = useMemo(
    () => split.otherYears.flatMap((y) => y.shows).find((s) => s.id === props.selectedShow) ?? null,
    [split, props.selectedShow],
  );

  return (
    <div className={`nf-shows${props.className ? ` ${props.className}` : ""}`} id={props.id ?? "nf-shows"} role="group" aria-label="各場演出">
      {props.shows.length === 0 ? (
        <p className="nf-empty">{props.emptyText ?? "還沒有掛到演出的筆記"}</p>
      ) : (
        <>
          {split.upcoming.length > 0 ? (
            <div className="nf-year" data-year="upcoming">
              <p className="nf-year-label">即將演出</p>
              {split.upcoming.map((s) => props.renderRow(s, s.performanceDate!.slice(0, 4) !== year))}
            </div>
          ) : null}
          {split.thisYear.length > 0 ? (
            <div className="nf-year" data-year={year}>
              <p className="nf-year-label">{year} 年已演完</p>
              {split.thisYear.map((s) => props.renderRow(s))}
            </div>
          ) : null}
          {selectedOther ? (
            <div className="nf-year" data-year="selected">
              <p className="nf-year-label">目前選取</p>
              {props.renderRow(selectedOther, true)}
            </div>
          ) : null}
          {split.otherCount > 0 ? (
            <button type="button" className="nf-more-years" onClick={props.onOpenOtherYears} aria-haspopup="dialog">
              <span>其他年份…</span>
              <em>{split.otherCount} 場</em>
              <IconChevron className="nf-more-chev" />
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * 「其他年份…」彈窗：上方年份 chip（全部＋各年份，預設最近的一年）＋搜尋框（名稱或日期），下方場次清單。
 * 選某一場由 renderRow 決定（篩選面板＝套用 ?show= 並關閉兩個視窗；筆記表單＝選取該場並回到表單）。手機是全螢幕，桌機是置中 modal。Esc／返回只關這個彈窗。
 */
function OtherYearsModal(props: {
  shows: ShowOption[];
  today: string;
  selectedShow: string | null;
  onBack: () => void;
  /** 每一場的列（篩選面板是套用 ?show= 的連結，筆記表單是選取按鈕）；選了之後由呼叫端負責關閉彈窗。 */
  renderRow: (s: ShowOption) => ReactNode;
}) {
  useEscapeClose(true, props.onBack);
  const { otherYears } = useMemo(() => splitShowPicker(props.shows, props.today), [props.shows, props.today]);
  const initialYear = useMemo(() => {
    const hit = otherYears.find((y) => y.shows.some((s) => s.id === props.selectedShow));
    return hit?.year ?? otherYears[0]?.year ?? "all";
  }, [otherYears, props.selectedShow]);
  const [year, setYear] = useState<string>(initialYear);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  // 有打字時搜尋所有其他年份（不受年份 chip 限制），結果仍依年份分組
  const groups = otherYears
    .filter((y) => searching || year === "all" || y.year === year)
    .map((y) => ({ ...y, shows: y.shows.filter((s) => matchesShowQuery(s, query)) }))
    .filter((y) => y.shows.length > 0);
  const total = groups.reduce((n, y) => n + y.shows.length, 0);

  return (
    <>
      <div className="oy-backdrop" onClick={props.onBack} aria-hidden="true" />
      <div className="oy-modal" role="dialog" aria-modal="true" aria-labelledby="oy-title">
        <div className="oy-head">
          <button type="button" className="icon-btn oy-back" onClick={props.onBack} aria-label="返回分類">
            <IconChevronLeft />
          </button>
          <h2 id="oy-title">其他年份的演出</h2>
          <button type="button" className="icon-btn oy-close" onClick={props.onBack} aria-label="關閉">
            <IconClose />
          </button>
        </div>
        <div className="oy-tools">
          <div className="oy-years" role="tablist" aria-label="年份">
            {[{ year: "all", label: "全部" }, ...otherYears.map((y) => ({ year: y.year, label: y.year }))].map((y) => (
              <button
                key={y.year}
                type="button"
                role="tab"
                aria-selected={!searching && year === y.year}
                className={`oy-year${!searching && year === y.year ? " on" : ""}`}
                onClick={() => {
                  setYear(y.year);
                  setQuery("");
                }}
              >
                {y.label}
              </button>
            ))}
          </div>
          <div className="nf-search oy-search">
            <IconSearch className="nf-search-icon" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋演出名稱或日期（例如 2023-07）"
              aria-label="搜尋其他年份的演出"
            />
          </div>
        </div>
        <div className="oy-list">
          {total === 0 ? (
            <p className="nf-empty">{searching ? `找不到符合「${query.trim()}」的演出` : "這一年沒有演出筆記"}</p>
          ) : (
            groups.map((y) => (
              <div key={y.year} className="oy-group" data-year={y.year}>
                <p className="nf-year-label">{y.year === "未定日期" ? y.year : `${y.year} 年`}<em>{y.shows.length} 場</em></p>
                {y.shows.map(props.renderRow)}
              </div>
            ))
          )}
        </div>
      </div>
    </>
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

/**
 * 筆記詳情（參考 Google Keep 的筆記檢視，視覺用站內 Soft UI token）：
 * 大字標題置頂 → 內文直接放在視窗底色上（保留換行、網址自動成連結）→ 左下分類 tag、右下灰色小字作者與時間 →
 * 底部一排精簡操作：編輯、封存（或還原）是 icon 按鈕，右側「關閉」文字按鈕。手機接近全螢幕，操作列固定在底部。
 */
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
  const edited = note.updatedAt !== note.createdAt;
  const parts = useMemo(() => noteDetailParts(note.text), [note.text]);
  const timeText = edited ? `上次編輯 ${formatTaipeiDateTime(note.updatedAt)}` : `建立 ${formatTaipeiDateTime(note.createdAt)}`;

  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet note-detail-sheet" role="dialog" aria-modal="true" aria-labelledby="note-detail-title" onClick={(e) => e.stopPropagation()}>
        <div className="note-detail-scroll">
          <h2 id="note-detail-title" className="note-detail-title">{parts.title}</h2>
          {parts.body ? (
            <div className="note-detail-body">
              <RichText text={parts.body} />
            </div>
          ) : null}
          <footer className="note-detail-foot">
            <div className="note-detail-tags">
              {note.showId ? (
                <span className="note-tag">
                  {note.showDate ? `${formatMonthDay(note.showDate)}・` : ""}
                  {note.showName ?? SHOW_NOTES}
                </span>
              ) : (
                <span className="note-tag">{noteCategory(null, note.category)}</span>
              )}
            </div>
            <p className="note-detail-meta" title={edited ? `建立 ${formatTaipeiDateTime(note.createdAt)}` : undefined}>
              {note.author}・{timeText}
              {note.viaLine ? "・來自 LINE" : ""}
            </p>
          </footer>
        </div>

        <div className="note-detail-bar" role="toolbar" aria-label="筆記操作">
          {editable ? (
            <>
              <button type="button" className="note-detail-icon" onClick={props.onEdit} aria-label="編輯" title="編輯"><IconEdit /></button>
              <button type="button" className="note-detail-icon danger" onClick={props.onArchive} aria-label="封存" title="封存"><IconArchive /></button>
            </>
          ) : props.archived ? (
            <button type="button" className="note-detail-icon" onClick={props.onRestore} aria-label="還原筆記" title="還原筆記"><IconRestore /></button>
          ) : null}
          <span className="spacer" />
          <button type="button" className="note-detail-close" onClick={props.onClose}>關閉</button>
        </div>
      </div>
    </div>
  );
}

type FormScope = "show" | "ops" | "other";

/**
 * 新增／編輯筆記表單。分類用跟篩選面板同一套清單（.nf-row）：演出筆記／看笑營運／未分類筆記單選；
 * 選演出筆記時展開演出清單（今年＋即將演出，其他年份走同款彈窗），一定要選一場才能儲存。
 * 資料規則不變：掛演出＝演出筆記（category 清空）；看笑營運存 category；未分類筆記兩者皆空。
 */
function NoteFormSheet(props: {
  title: string;
  submitLabel: string;
  initialText: string;
  initialShowId: string | null;
  initialCategory: ExtraNoteCategory | null;
  shows: ShowOption[];
  showMetaById: Record<string, { name: string; performanceDate: string | null; series: ShowSeries }>;
  today: string;
  onClose: () => void;
  onArchive?: () => void;
  onSubmit: (v: { text: string; showId: string | null; category: ExtraNoteCategory | null }) => void;
}) {
  const [yearsOpen, setYearsOpen] = useState(false);
  useEscapeClose(!yearsOpen, props.onClose);
  const [text, setText] = useState(props.initialText);
  const [scope, setScope] = useState<FormScope>(props.initialShowId ? "show" : props.initialCategory === OPS_NOTES ? "ops" : "other");
  const [showId, setShowId] = useState<string | null>(props.initialShowId);
  const [formError, setFormError] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);

  // 目前掛的那場若不在可選清單（例如非演出類），也補進來，才看得到勾選
  const shows = useMemo(() => {
    if (!showId || props.shows.some((s) => s.id === showId)) return props.shows;
    const meta = props.showMetaById[showId];
    return meta ? [...props.shows, { id: showId, name: meta.name, performanceDate: meta.performanceDate, series: meta.series, count: 0 }] : props.shows;
  }, [props.shows, props.showMetaById, showId]);
  const selected = shows.find((s) => s.id === showId) ?? null;
  const selectedLabel = selected ? `${selected.performanceDate ? `${formatMonthDay(selected.performanceDate)} ` : ""}${shortShowName(selected.name)}` : null;

  const chooseScope = (next: FormScope) => {
    setScope(next);
    if (next !== "show") setShowId(null);
    setShowMissing(false);
  };
  const chooseShow = (id: string) => {
    setScope("show");
    setShowId(id);
    setShowMissing(false);
    setFormError(null);
  };

  const scopeRow = (value: FormScope, label: string, extra?: ReactNode) => {
    const on = scope === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        className={`nf-row${on ? " on" : ""}${value === "show" ? " nf-row-folder" : ""}`}
        onClick={() => chooseScope(value)}
        data-scope={value}
      >
        <NfRowBody on={on} label={label} extra={extra} />
      </button>
    );
  };
  const showRow = (s: ShowOption, fullDate?: boolean, afterPick?: () => void) => {
    const on = showId === s.id;
    return (
      <button
        key={s.id}
        type="button"
        role="radio"
        aria-checked={on}
        className={`nf-row nf-row-show${on ? " on" : ""}`}
        onClick={() => {
          chooseShow(s.id);
          afterPick?.();
        }}
      >
        <NfRowBody on={on} label={s.name} sub={showRowSub(s, fullDate)} />
      </button>
    );
  };

  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet note-form-sheet" role="dialog" aria-modal="true" aria-labelledby="note-form-title" onClick={(e) => e.stopPropagation()}>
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
            if (scope === "show" && !showId) {
              setShowMissing(true);
              setFormError("選了「演出筆記」，請在下方選要掛哪一場演出");
              return;
            }
            setFormError(null);
            props.onSubmit({
              text: trimmed,
              showId: scope === "show" ? showId : null,
              category: scope === "ops" ? OPS_NOTES : null,
            });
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

          <div className="field nform-scope">
            <span id="nform-scope-label">分類</span>
            <div className="nf-list nform-list" role="radiogroup" aria-labelledby="nform-scope-label">
              {scopeRow(
                "show",
                SHOW_NOTES,
                scope === "show" ? (
                  <em className={`nform-picked${selectedLabel ? "" : " missing"}`}>{selectedLabel ?? "請選一場"}</em>
                ) : null,
              )}
              {scope === "show" ? (
                <div className={`nform-shows-wrap${showMissing ? " missing" : ""}`}>
                  <ShowPickerList
                    id="nform-shows"
                    className="nform-shows"
                    shows={shows}
                    today={props.today}
                    selectedShow={showId}
                    onOpenOtherYears={() => setYearsOpen(true)}
                    emptyText="目前沒有可以掛的演出"
                    renderRow={(s, fullDate) => showRow(s, fullDate)}
                  />
                  {showMissing ? <p className="nform-hint" role="alert">選一場演出後才能儲存</p> : null}
                </div>
              ) : null}
              {scopeRow("ops", OPS_NOTES)}
              {scopeRow("other", OTHER_NOTES)}
            </div>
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
      {yearsOpen
        ? createPortal(
            <div onClick={(e) => e.stopPropagation()}>
              <OtherYearsModal
                shows={shows}
                today={props.today}
                selectedShow={showId}
                onBack={() => setYearsOpen(false)}
                renderRow={(s) => showRow(s, false, () => setYearsOpen(false))}
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
