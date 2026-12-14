// 最後更新：2026-12-14 15:55（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：自訂分類：表單分類清單列出看笑營運與自訂分類、可「＋ 新增分類」並直接套用；篩選清單動態列出所有分類；自動儲存每個請求帶登入者 userId（換帳號回 401 停止重試）。第八輪（依 UX 評估）：新增／編輯改成「打到哪裡、存到哪裡」自動儲存（停頓存、關閉／切分頁立刻存、離線重試、localStorage 草稿還原、兩分頁衝突提示），「取消」改「完成」；封存／還原／儲存統一底部提示條（可復原），新卡片高亮捲到可視；彈窗焦點陷阱＋背景 inert＋關閉還原焦點；手機右下懸浮＋；篩選切換有載入中提示；卡片加淡色相對時間、改成由左到右逐列排；拿掉搜尋鈕、命中字標示與命中前後文；輸入框自動長高與字數；場次標籤日期＋短名、觸控區 ≥44px；已封存工具列不跳動、「← 回全部筆記」與封存區說明；手機場次清單改全螢幕二級頁；快捷鍵 N、/、⌘／Ctrl＋Enter；演出筆記篩選下新增預帶最近一場。第七輪：詳情 Keep 式版面、表單分類清單。第六輪以前：見 git 紀錄。
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useSyncExternalStore, useTransition,
  type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { addNoteCategory, setIdeaArchived } from "@/app/(app)/ideas/actions";
import {
  IconArchive, IconCheck, IconChevron, IconChevronLeft, IconClose, IconEdit, IconFilter, IconGrid, IconList, IconMore, IconPlus, IconRestore, IconSearch, IconSort,
} from "@/components/icons";
import RichText from "@/components/rich-text";
import type { PickerData } from "@/components/show-picker";
import { formatMonthDay, formatTaipeiDateTime } from "@/lib/dates";
import {
  isRestorable, NoteSaver, parseDraft, type NoteDraftValue, type NoteScope, type SaveRequest, type SaveResult, type SaverStorage,
} from "@/lib/note-autosave";
import {
  DEFAULT_NOTE_SORT,
  groupNotesByNearestShow,
  highlightSegments,
  matchesShowQuery,
  ideasHref,
  matchesNoteQuery,
  noteCategory,
  noteDetailParts,
  noteHitSnippet,
  NOTE_MAX_LENGTH,
  NOTE_SORT_OPTIONS,
  OTHER_NOTES,
  CATEGORY_NAME_MAX,
  validateCategoryName,
  parseNoteCard,
  relativeTime,
  SHOW_NOTES,
  showTagLabel,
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

type ShowMeta = Record<string, { name: string; performanceDate: string | null; series: ShowSeries }>;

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

/** 手機（< 900px）判斷：場次清單在手機改成全螢幕二級頁。 */
const MOBILE_MQ = "(max-width: 899.98px)";
function subscribeMobile(cb: () => void) {
  const m = window.matchMedia(MOBILE_MQ);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const readMobile = () => window.matchMedia(MOBILE_MQ).matches;
const useIsMobile = () => useSyncExternalStore(subscribeMobile, readMobile, () => false);

// ===== 自動儲存：送出、草稿、全頁事件 =====

/** 這個分頁的代號（存在 sessionStorage：重新整理還是同一個，草稿可以馬上還原）。 */
let tabIdCache: string | null = null;
function tabId(): string {
  if (tabIdCache) return tabIdCache;
  try {
    tabIdCache = window.sessionStorage.getItem("jk_tab_id");
    if (!tabIdCache) {
      tabIdCache = Math.random().toString(36).slice(2, 10);
      window.sessionStorage.setItem("jk_tab_id", tabIdCache);
    }
  } catch {
    tabIdCache = Math.random().toString(36).slice(2, 10);
  }
  return tabIdCache;
}

const browserStorage: SaverStorage = {
  get: (k) => window.localStorage.getItem(k),
  set: (k, v) => window.localStorage.setItem(k, v),
  remove: (k) => window.localStorage.removeItem(k),
};

async function sendAutosave(req: SaveRequest, opts: { keepalive: boolean }): Promise<SaveResult> {
  let res: Response;
  try {
    res = await fetch("/api/notes/autosave", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
      keepalive: opts.keepalive,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    return { ok: false, kind: "offline" };
  }
  let data: { ok?: boolean; id?: string; updatedAt?: string; createdAt?: string; created?: boolean; error?: string } | null = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.ok && data?.ok && data.id && data.updatedAt) {
    return { ok: true, id: data.id, updatedAt: data.updatedAt, createdAt: data.createdAt ?? data.updatedAt, created: !!data.created };
  }
  if (res.status === 409) return { ok: false, kind: "conflict", message: data?.error };
  if (res.status === 404) return { ok: false, kind: "gone", message: data?.error };
  if (res.status >= 500) return { ok: false, kind: "server", message: "伺服器暫時沒有回應" };
  return { ok: false, kind: "invalid", message: data?.error ?? "沒有存成功" };
}

const saverDeps = {
  send: sendAutosave,
  get storage() {
    try {
      return typeof window !== "undefined" && window.localStorage ? browserStorage : null;
    } catch {
      return null;
    }
  },
  setTimer: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
  clearTimer: (h: unknown) => window.clearTimeout(h as number),
  now: () => Date.now(),
};

/** 還在工作的自動儲存（含已關閉但還在背景重試的）：關分頁／切走時全部立刻送出，連線恢復時全部重試。 */
const liveSavers = new Set<NoteSaver>();
let pageEventsInstalled = false;
function installPageEvents() {
  if (pageEventsInstalled) return;
  pageEventsInstalled = true;
  const flushAll = () => {
    for (const s of liveSavers) void s.flush({ keepalive: true });
  };
  window.addEventListener("pagehide", flushAll);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAll();
  });
  window.addEventListener("online", () => {
    for (const s of liveSavers) s.retryNow();
  });
}

const draftPrefix = (meId: string) => `jk_note_draft:${meId}:`;

/** 新筆記的 id 先在瀏覽器產生（uuid v4），建立請求重送也只會是同一則。 */
function newNoteId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function useSaverSnapshot(saver: NoteSaver) {
  const subscribe = useCallback((cb: () => void) => saver.subscribe(cb), [saver]);
  const snap = useSyncExternalStore(
    subscribe,
    () => `${saver.status}|${saver.message ?? ""}|${saver.id ?? ""}`,
    () => "idle||",
  );
  const [status, message, id] = snap.split("|");
  return { status: status as NoteSaver["status"], message: message || null, id: id || null };
}

// ===== 彈窗無障礙：焦點移入、Tab 在裡面循環、背景 inert、關閉還原焦點 =====

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest("[inert]") && el.getClientRects().length > 0);
}

/**
 * 給 role="dialog" 的元素用：開啟時把焦點移進去（[data-autofocus] 優先，否則第一個可聚焦元素），
 * 對背景（從彈窗往上每一層的兄弟元素）加 inert，Tab／Shift+Tab 在彈窗內循環；關閉時拿掉 inert 並把焦點還給原本的元素。
 * 遮罩（data-backdrop）與提示條（data-toast-region）不加 inert，才點得到。疊在上面的彈窗會把下面的彈窗也 inert。
 */
function useDialogFocus(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const inerted: Element[] = [];
    let node: Element | null = el;
    while (node && node.parentElement && node !== document.body) {
      for (const sib of Array.from(node.parentElement.children)) {
        if (sib === node || sib.hasAttribute("inert") || sib.matches("[data-backdrop], [data-toast-region], script, style, template")) continue;
        sib.setAttribute("inert", "");
        inerted.push(sib);
      }
      node = node.parentElement;
    }
    if (!el.contains(document.activeElement)) {
      const target = el.querySelector<HTMLElement>("[data-autofocus]") ?? focusables(el)[0] ?? el;
      target.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || el.closest("[inert]")) return;
      const list = focusables(el);
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !el.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      for (const s of inerted) s.removeAttribute("inert");
      if (prev && prev.isConnected && !prev.closest("[inert]")) prev.focus({ preventScroll: true });
    };
  }, [ref]);
}

type Patch =
  | { kind: "add"; note: NoteCardItem }
  | { kind: "remove"; id: string };

function applyPatch(list: NoteCardItem[], p: Patch): NoteCardItem[] {
  if (p.kind === "add") return list.some((i) => i.id === p.note.id) ? list : [p.note, ...list];
  return list.filter((i) => i.id !== p.id);
}

function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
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

/** 搜尋命中字標示（<mark>）。 */
function Hl({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  return (
    <>
      {highlightSegments(text, query).map((s, i) => (s.hit ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
    </>
  );
}

/** 一般點擊才攔下來走 transition（Ctrl／⌘／中鍵開新分頁照瀏覽器預設）。 */
const isPlainClick = (e: ReactMouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

type FormSession = {
  mode: "new" | "edit";
  saver: NoteSaver;
  restored: boolean;
};

export default function NotesBoard(props: {
  notes: NoteCardItem[];
  picker: PickerData;
  showMetaById: ShowMeta;
  options: { categories: CategoryOption[]; shows: ShowOption[] };
  counts: { all: number; archived: number };
  quickShows: QuickShow[];
  today: string;
  now: string;
  archived: boolean;
  filter: NoteFilter | null;
  filterLabel: string;
  initialSort: NoteSort;
  initialQuery: string;
  composerShowId: string | null;
  composerCategory: ExtraNoteCategory | null;
  /** 看笑營運與自訂分類（依建立順序），給筆記表單的分類清單用。 */
  categories: string[];
  me: string;
  meId: string;
}) {
  const router = useRouter();
  // 分類清單：剛在表單新增的分類先放進來（伺服器重新整理後以伺服器為準）
  const [addedCategories, setAddedCategories] = useState<string[]>([]);
  const categories = useMemo(
    () => [...props.categories, ...addedCategories.filter((c) => !props.categories.includes(c))],
    [props.categories, addedCategories],
  );
  const addCategory = useCallback(async (name: string) => {
    const out = await addNoteCategory(name);
    if (out.ok) setAddedCategories((cur) => (cur.includes(out.name) ? cur : [...cur, out.name]));
    return out;
  }, []);
  // 自動儲存成功後先在本機套用（不用等整頁重新整理）；伺服器資料比較新時以伺服器為準
  const [overlay, setOverlay] = useState<Record<string, NoteCardItem>>({});
  const merged = useMemo(() => mergeOverlay(props.notes, overlay, props.archived ? () => false : (n) => fitsScope(props.filter, n.showId, n.category)), [props.notes, overlay, props.archived, props.filter]);
  const [notes, patch] = useOptimistic(merged, applyPatch);
  const [, start] = useTransition();
  const [navPending, startNav] = useTransition();
  const [navTarget, setNavTarget] = useState<{ href: string; label: string } | null>(null);
  const [query, setQuery] = useState(props.initialQuery);
  const [sort, setSort] = useState<NoteSort>(props.initialSort);
  const viewMode = useSyncExternalStore(subscribeViewMode, readViewMode, getServerViewMode);
  const collapsedRaw = useSyncExternalStore(subscribeSections, readSections, getServerSections);
  const collapsed = useMemo(() => parseCollapsed(collapsedRaw), [collapsedRaw]);
  const [nowMs, setNowMs] = useState(() => Date.parse(props.now));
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
  const [form, setForm] = useState<FormSession | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef(notes);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    installPageEvents();
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // 提示條 7 秒後自動收起
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), 7000);
    return () => window.clearTimeout(t);
  }, [toast]);
  const showToast = useCallback((text: string, action?: Toast["action"]) => setToast({ id: Date.now() + Math.random(), text, action }), []);

  // 新卡片：捲到可視位置並短暫高亮
  useEffect(() => {
    if (!flashId) return;
    const raf = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(flashId)}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
    const t = window.setTimeout(() => setFlashId(null), 2600);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [flashId]);

  // 篩選切換完成（同一頁沒有重新掛載時）才關掉篩選面板
  useEffect(() => {
    if (navPending || !navTarget) return;
    const t = window.setTimeout(() => {
      setNavTarget(null);
      setFilterOpen(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [navPending, navTarget]);

  const navigate = (href: string, label: string) => {
    setNavTarget({ href, label });
    startNav(() => router.replace(href, { scroll: false }));
  };
  const navClick = (href: string, label: string) => (e: ReactMouseEvent) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    navigate(href, label);
  };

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
    start(() => setSort(nextSort));
    syncUrl(nextSort, query);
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

  const openDetail = (note: NoteCardItem) => setSelectedId(note.id);
  const closeDetail = () => setSelectedId(null);

  // ----- 自動儲存的筆記表單 -----

  /** 存成功後把這則套到本機清單（新增的會出現、改分類的會移動）。 */
  const applySaved = useCallback(
    (res: Extract<SaveResult, { ok: true }>, req: SaveRequest) => {
      setOverlay((cur) => {
        const existing = cur[res.id] ?? notesRef.current.find((n) => n.id === res.id) ?? props.notes.find((n) => n.id === res.id);
        const showId = req.setScope ? req.showId : (existing?.showId ?? null);
        const category = req.setScope ? (req.showId ? null : req.category) : (existing?.category ?? null);
        const meta = showId ? props.showMetaById[showId] : undefined;
        const item: NoteCardItem = {
          id: res.id,
          text: req.text,
          author: existing?.author ?? props.me,
          createdAt: existing?.createdAt ?? res.createdAt,
          updatedAt: res.updatedAt,
          showId,
          showName: meta?.name ?? (showId ? (existing?.showName ?? null) : null),
          showDate: meta?.performanceDate ?? (showId ? (existing?.showDate ?? null) : null),
          showSeries: meta?.series ?? (showId ? (existing?.showSeries ?? null) : null),
          category,
          viaLine: existing?.viaLine ?? false,
        };
        return { ...cur, [res.id]: item };
      });
    },
    [props.me, props.notes, props.showMetaById],
  );

  const makeSaver = (o: { isNew: boolean; draftKey: string; id: string | null; newId?: string | null; base: string | null; server: NoteDraftValue | null; value: NoteDraftValue }) => {
    const saver = new NoteSaver(saverDeps, {
      draftKey: o.draftKey,
      tab: tabId(),
      userId: props.meId,
      isNew: o.isNew,
      id: o.id,
      newId: o.isNew ? (o.newId ?? newNoteId()) : null,
      baseUpdatedAt: o.base,
      serverValue: o.server,
      value: o.value,
      onSaved: (res, _value, req) => applySaved(res, req),
    });
    liveSavers.add(saver);
    return saver;
  };

  const openNew = () => {
    if (props.archived) return;
    setSelectedId(null);
    const prefix = `${draftPrefix(props.meId)}new:`;
    // 背景還在重試的新增（例如離線時關掉）→ 直接接回同一個
    const live = [...liveSavers].find((s) => s.isNew && s.draftKey.startsWith(prefix) && s.hasUnsaved());
    if (live) {
      setForm({ mode: "new", saver: live, restored: true });
      return;
    }
    let restoredDraft: { key: string; d: NonNullable<ReturnType<typeof parseDraft>> } | null = null;
    try {
      const now = Date.now();
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        const d = parseDraft(window.localStorage.getItem(key));
        if (!isRestorable(d, tabId(), now)) continue;
        // 草稿的內容其實已經存上去了（例如關分頁時送出的請求成功、但頁面沒等到回應）→ 直接清掉，不用還原
        const savedNote = notesRef.current.find((n) => n.id === (d.id ?? d.newId));
        if (savedNote && savedNote.text.trim() === d.text.trim()) {
          window.localStorage.removeItem(key);
          i -= 1;
          continue;
        }
        if (!restoredDraft || d.at > restoredDraft.d.at) restoredDraft = { key, d };
      }
    } catch {
      restoredDraft = null;
    }
    if (restoredDraft) {
      const { key, d } = restoredDraft;
      setForm({
        mode: "new",
        restored: true,
        saver: makeSaver({ isNew: true, draftKey: key, id: d.id, newId: d.newId, base: d.base, server: null, value: { text: d.text, scope: d.scope, showId: d.showId, category: d.category ?? null } }),
      });
      return;
    }
    const scope: NoteScope = props.composerShowId ? "show" : props.composerCategory ? "category" : "other";
    const value: NoteDraftValue = { text: "", scope, showId: props.composerShowId, category: props.composerShowId ? null : props.composerCategory };
    const key = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setForm({ mode: "new", restored: false, saver: makeSaver({ isNew: true, draftKey: key, id: null, base: null, server: null, value }) });
  };

  const openEdit = (note: NoteCardItem) => {
    const key = `${draftPrefix(props.meId)}${note.id}`;
    const server: NoteDraftValue = {
      text: note.text, scope: note.showId ? "show" : note.category ? "category" : "other", showId: note.showId, category: note.showId ? null : note.category,
    };
    const live = [...liveSavers].find((s) => s.draftKey === key);
    if (live) {
      setForm({ mode: "edit", saver: live, restored: live.hasUnsaved() });
      return;
    }
    let value = server;
    let base = note.updatedAt;
    let restored = false;
    try {
      const d = parseDraft(window.localStorage.getItem(key));
      if (
        isRestorable(d, tabId(), Date.now()) &&
        (d.text.trim() !== note.text.trim() || d.scope !== server.scope || d.showId !== server.showId || (d.category ?? null) !== (server.category ?? null))
      ) {
        value = { text: d.text, scope: d.scope, showId: d.showId, category: d.category ?? null };
        base = d.base ?? note.updatedAt;
        restored = true;
      } else if (d) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // 讀不到草稿就照伺服器內容
    }
    setForm({ mode: "edit", restored, saver: makeSaver({ isNew: false, draftKey: key, id: note.id, base, server, value }) });
  };

  const scopeName = (showId: string | null, category: ExtraNoteCategory | null) => noteCategory(showId, category);

  const archiveNote = (note: NoteCardItem) => {
    setOverlay((cur) => {
      if (!(note.id in cur)) return cur;
      const next = { ...cur };
      delete next[note.id];
      return next;
    });
    run(() => setIdeaArchived(fdOf({ id: note.id, archive: "1", show_id: note.showId ?? "" })), { kind: "remove", id: note.id });
    showToast("已封存", {
      label: "復原",
      run: () => {
        run(
          () => setIdeaArchived(fdOf({ id: note.id, archive: "0", show_id: note.showId ?? "" })),
          fitsScope(props.filter, note.showId, note.category) ? { kind: "add", note } : undefined,
        );
        showToast("已還原");
      },
    });
  };

  const restoreNote = (note: NoteCardItem) => {
    run(() => setIdeaArchived(fdOf({ id: note.id, archive: "0", show_id: note.showId ?? "" })), { kind: "remove", id: note.id });
    showToast("已還原", {
      label: "復原",
      run: () => {
        run(() => setIdeaArchived(fdOf({ id: note.id, archive: "1", show_id: note.showId ?? "" })), { kind: "add", note });
        showToast("已重新封存");
      },
    });
  };

  /** 關閉表單（Esc、點遮罩、×、完成、⌘／Ctrl＋Enter）：立刻送出最後內容，存好後給提示。 */
  const closeForm = () => {
    const session = form;
    if (!session) return;
    setForm(null);
    const { saver, mode } = session;
    const value = saver.current;
    void saver.flush().then(() => {
      const finish = () => {
        liveSavers.delete(saver);
        if (saver.savedOnce) start(() => router.refresh());
      };
      if (saver.hasUnsaved()) {
        // 離線或伺服器錯誤：草稿在這台裝置，背景繼續重試；存好再提示
        showToast("還沒連上伺服器：內容已暫存在這台裝置，連線恢復後會自動存");
        const off = saver.subscribe(() => {
          if (saver.status === "saved") {
            off();
            finish();
            showToast(mode === "new" ? "剛剛暫存的筆記已存好" : "剛剛暫存的修改已存好");
          }
        });
        return;
      }
      finish();
      const id = saver.id;
      if (!id) return; // 完全空白：不建立
      if (mode === "new") {
        if (!value.text.trim() && saver.createdId) {
          // 打了字又全部刪掉：這次建立的那則直接封存（可復原）
          const n = notesRef.current.find((x) => x.id === id);
          if (n) archiveNote(n);
          else run(() => setIdeaArchived(fdOf({ id, archive: "1", show_id: "" })));
          return;
        }
        if (!saver.savedOnce) return;
        const noShow = value.scope === "show" && !value.showId;
        const showId = value.scope === "show" ? value.showId : null;
        const category = value.scope === "category" ? (value.category ?? null) : null;
        if (noShow) showToast(`沒選場次，已存成「${OTHER_NOTES}」`);
        else if (!props.archived && fitsScope(props.filter, showId, category)) showToast("已新增筆記");
        else showToast(`已存到「${scopeName(showId, category)}」（目前篩選看不到）`);
        setFlashId(id);
      } else {
        if (!value.text.trim()) {
          showToast("內容是空的，沒有儲存（保留上一版）");
          return;
        }
        if (!saver.savedOnce) return;
        const showId = value.scope === "show" ? value.showId : null;
        const category = value.scope === "category" ? (value.category ?? null) : null;
        const keepsScope = value.scope === "show" && !value.showId;
        if (!keepsScope && !fitsScope(props.filter, showId, category)) {
          setSelectedId(null);
          showToast(`已更新，移到「${scopeName(showId, category)}」（目前篩選看不到）`);
        } else {
          showToast("已更新");
        }
      }
    });
  };

  const archiveFromForm = () => {
    const session = form;
    if (!session) return;
    const { saver } = session;
    setForm(null);
    setSelectedId(null);
    void saver.flush().then(() => {
      liveSavers.delete(saver);
      const id = saver.id;
      if (!id) return;
      const n = notesRef.current.find((x) => x.id === id);
      archiveNote(
        n ?? {
          id, text: saver.current.text, author: props.me, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          showId: null, showName: null, showDate: null, showSeries: null, category: null, viaLine: false,
        },
      );
    });
  };

  // 全域快捷鍵：N 新增、/ 聚焦搜尋（輸入框裡、輸入法組字中、有彈窗開著時不作用）
  const openNewRef = useRef(openNew);
  useEffect(() => {
    openNewRef.current = openNew;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openNewRef.current();
      } else if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 卡片標籤：演出筆記標「日期＋短名」（在「最近演出」的場次群組裡已有小標題就不重複），其餘標分類名
  const renderBadge = (note: NoteCardItem, inShowGroup: boolean) => {
    if (note.showId) {
      if (inShowGroup) return null;
      return <span className="note-tag" title={note.showName ?? SHOW_NOTES}>{showTagLabel(note.showName, note.showDate)}</span>;
    }
    return <span className="note-tag">{noteCategory(null, note.category)}</span>;
  };

  const timeOf = (note: NoteCardItem) => (sort === "created_desc" || sort === "created_asc" ? note.createdAt : note.updatedAt);
  const timeVerb = sort === "created_desc" || sort === "created_asc" ? "建立" : "更新";

  const cardProps = (note: NoteCardItem) => ({
    "data-note-id": note.id,
    role: "button" as const,
    tabIndex: 0,
    onClick: () => openDetail(note),
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
        e.preventDefault();
        openDetail(note);
      }
    },
  });

  const renderCollection = (list: NoteCardItem[], inShowGroup = false) =>
    viewMode === "cards" ? (
      <div className="note-masonry" data-view="cards">
        {list.map((note) => {
          const preview = parseNoteCard(note.text);
          const badge = renderBadge(note, inShowGroup);
          const snippet = query.trim() ? noteHitSnippet(note.text, query) : null;
          const t = timeOf(note);
          return (
            <article key={note.id} className={`note-card${flashId === note.id ? " flash" : ""}`} {...cardProps(note)}>
              <div className="note-card-content">
                {preview.title ? <h3 className="note-card-title"><Hl text={preview.title} query={query} /></h3> : null}
                {preview.body ? (
                  <p className={preview.title ? "note-card-body" : "note-card-lead"}><Hl text={preview.body} query={query} /></p>
                ) : null}
                {snippet ? <p className="note-card-snippet"><Hl text={snippet} query={query} /></p> : null}
              </div>
              <div className="note-card-foot">
                {badge ? <div className="note-card-badges">{badge}</div> : null}
                <time className="note-card-time" dateTime={t} title={`${timeVerb} ${formatTaipeiDateTime(t)}`}>
                  {relativeTime(t, nowMs)}
                </time>
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div className="note-list-view" data-view="list">
        {list.map((note) => {
          const preview = parseNoteCard(note.text);
          const badge = renderBadge(note, inShowGroup);
          const snippet = query.trim() ? noteHitSnippet(note.text, query) : null;
          return (
            <article key={note.id} className={`note-list-row${flashId === note.id ? " flash" : ""}`} {...cardProps(note)}>
              <div className="note-list-main">
                {preview.title ? <h3 className="note-list-title"><Hl text={preview.title} query={query} /></h3> : null}
                {preview.body ? (
                  <p className={preview.title ? "note-list-excerpt" : "note-list-title"}><Hl text={preview.body} query={query} /></p>
                ) : null}
                {snippet ? <p className="note-card-snippet"><Hl text={snippet} query={query} /></p> : null}
                <div className="meta">
                  {badge}
                  {note.viaLine ? <span className="note-tag">LINE</span> : null}
                  <span>{note.author}</span>
                  <span>{formatTaipeiDateTime(timeOf(note))}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );

  const resetHref = ideasHref({ sort, q: query });

  return (
    <div className="notes-board" aria-busy={navPending || undefined}>
      {navPending ? <div className="notes-progress" role="progressbar" aria-label="載入中" /> : null}
      {/* 頂部搜尋列：輸入即時過濾（Enter 只同步網址），不另放搜尋鈕 */}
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
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="搜尋筆記標題或內文…（按 / 快速搜尋）"
            aria-label="搜尋筆記"
            enterKeyHint="search"
          />
          {query ? (
            <button type="button" className="notes-search-clear" onClick={() => handleQueryChange("")} aria-label="清除搜尋" title="清除搜尋">
              <IconClose />
            </button>
          ) : null}
        </div>
      </form>

      {/* 工具列：左邊狀態文字；即將演出快捷；右邊 icon 按鈕。已封存時位置不變，不能用的鈕改成停用。 */}
      <div className="notes-toolbar">
        <div className="notes-status" aria-live="polite">
          {navPending && navTarget ? (
            <span className="notes-loading">
              <span className="notes-spinner" aria-hidden="true" />
              載入「{navTarget.label}」…
            </span>
          ) : (
            <>
              <b className="notes-status-name" title={scopeTitle}>{scopeTitle}</b>
              <span className="notes-count">・{countText}</span>
            </>
          )}
          {hasNonDefaultFilter ? (
            <Link href={resetHref} className="notes-reset" onClick={navClick(resetHref, "全部筆記")}>
              <IconChevronLeft />
              <span>回全部筆記</span>
            </Link>
          ) : null}
        </div>
        {props.quickShows.length > 0 ? (
          <nav className="notes-quick" aria-label="即將演出的快捷篩選">
            {props.quickShows.map((s) => {
              const on = !props.archived && props.filter?.kind === "show" && props.filter.showId === s.id;
              const label = showTagLabel(s.name, s.performanceDate);
              const dateText = label.slice(0, label.indexOf(" "));
              const nameText = label.slice(label.indexOf(" ") + 1);
              if (props.archived) {
                return (
                  <span key={s.id} className="notes-quick-chip disabled" aria-disabled="true" title="已封存的筆記不分場次快捷">
                    <b>{dateText}</b>
                    <span>{nameText}</span>
                  </span>
                );
              }
              const href = on ? resetHref : ideasHref({ filter: { kind: "show", showId: s.id }, sort, q: query });
              const pending = navPending && navTarget?.href === href;
              return (
                <Link
                  key={s.id}
                  href={href}
                  replace
                  scroll={false}
                  onClick={navClick(href, on ? "全部筆記" : `${s.performanceDate} ${s.name}`)}
                  className={`notes-quick-chip${on ? " on" : ""}${pending ? " pending" : ""}`}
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
                pendingHref={navPending ? (navTarget?.href ?? null) : null}
                onNavigate={navigate}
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
            <button type="button" className={viewMode === "cards" ? "on" : ""} aria-pressed={viewMode === "cards"} aria-label="卡片檢視" title="卡片檢視" onClick={() => chooseViewMode("cards")}>
              <IconGrid />
            </button>
            <button type="button" className={viewMode === "list" ? "on" : ""} aria-pressed={viewMode === "list"} aria-label="列表檢視" title="列表檢視" onClick={() => chooseViewMode("list")}>
              <IconList />
            </button>
          </div>

          <span className="notes-toolbar-sep" aria-hidden="true" />
          <button
            type="button"
            className="notes-add-btn"
            onClick={openNew}
            disabled={props.archived}
            aria-label={props.archived ? "新增筆記（已封存的筆記裡不能新增）" : "新增筆記（快捷鍵 N）"}
            title={props.archived ? "已封存的筆記裡不能新增" : "新增筆記（N）"}
          >
            <IconPlus />
          </button>
        </div>
      </div>

      {props.archived ? <p className="notes-archived-hint">這裡是已封存的筆記，點開可還原。</p> : null}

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
              <Link href={ideasHref({ sort })} className="notes-empty-link" onClick={navClick(ideasHref({ sort }), "全部筆記")}>回全部筆記</Link>
            </>
          ) : props.archived ? (
            "沒有封存的筆記。"
          ) : (
            <>
              還沒有筆記。<br />
              點「＋」直接寫（打字會自動儲存），或在群組打「/筆記 內容」。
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

      {/* 手機右下懸浮「＋」（在底部導覽列上方，拇指搆得到）；已封存時不顯示 */}
      {!props.archived ? (
        <button type="button" className="fab notes-fab mobile-only" onClick={openNew} aria-label="新增筆記">
          <IconPlus />
        </button>
      ) : null}

      {/* 排序彈窗 */}
      {sortOpen ? <NoteSortSheet sort={sort} onSelect={handleSortChange} onClose={() => setSortOpen(false)} /> : null}

      {/* 新增／編輯筆記（自動儲存） */}
      {form ? (
        <NoteFormSheet
          key={form.saver.draftKey}
          mode={form.mode}
          saver={form.saver}
          restored={form.restored}
          shows={formShows}
          showMetaById={props.showMetaById}
          today={props.today}
          categories={categories}
          onAddCategory={addCategory}
          onClose={closeForm}
          onArchive={archiveFromForm}
        />
      ) : null}

      {/* 筆記詳情 */}
      {selectedNote && !form ? (
        <NoteDetailSheet
          note={selectedNote}
          archived={props.archived}
          onClose={closeDetail}
          onEdit={() => openEdit(selectedNote)}
          onArchive={() => {
            const target = selectedNote;
            closeDetail();
            archiveNote(target);
          }}
          onRestore={() => {
            const target = selectedNote;
            closeDetail();
            restoreNote(target);
          }}
        />
      ) : null}

      <ToastRegion toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/** 新增或改分類後，這則還在不在目前的分類裡。 */
function fitsScope(f: NoteFilter | null, showId: string | null, category: ExtraNoteCategory | null): boolean {
  if (!f) return true;
  if (f.kind === "show") return showId === f.showId;
  if (f.kind === "category") return noteCategory(showId, category) === f.category;
  return showId !== null;
}

/** 伺服器清單＋本機剛存好的內容：同一則取 updated_at 較新的；本機新增的放最前面；不符合目前分類的拿掉。 */
function mergeOverlay(list: NoteCardItem[], overlay: Record<string, NoteCardItem>, fits: (n: NoteCardItem) => boolean): NoteCardItem[] {
  const ids = Object.keys(overlay);
  if (ids.length === 0) return list;
  const seen = new Set<string>();
  const out: NoteCardItem[] = [];
  for (const n of list) {
    seen.add(n.id);
    const o = overlay[n.id];
    if (!o || n.updatedAt >= o.updatedAt) {
      out.push(n);
      continue;
    }
    if (fits(o)) out.push(o);
  }
  const added = ids.filter((id) => !seen.has(id)).map((id) => overlay[id]).filter(fits);
  return added.length ? [...added, ...out] : out;
}

/** 底部提示條（已封存・復原／已新增筆記／已更新／已還原…）。掛在 body 底下，彈窗開著也點得到。 */
function ToastRegion({ toast, onClose }: { toast: Toast | null; onClose: () => void }) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return null;
  return createPortal(
    <div className="notes-toast-region" data-toast-region aria-live="polite" role="status">
      {toast ? (
        <div className="notes-toast" key={toast.id}>
          <span className="notes-toast-text">{toast.text}</span>
          {toast.action ? (
            <button
              type="button"
              className="notes-toast-action"
              onClick={() => {
                const a = toast.action!;
                onClose();
                a.run();
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
          <button type="button" className="notes-toast-close" onClick={onClose} aria-label="關閉提示"><IconClose /></button>
        </div>
      ) : null}
    </div>,
    document.body,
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

/** 篩選面板與筆記表單共用的清單列內容：左邊（小字日期＋）名稱，右邊筆數（可省略）與勾選。外層由呼叫端包成連結或按鈕，class 都是 .nf-row。 */
function NfRowBody(props: { on: boolean; label: string; sub?: string; count?: number | null; extra?: ReactNode; pending?: boolean }) {
  return (
    <>
      <span className="nf-label">
        {props.sub ? <small className="nf-sub">{props.sub}</small> : null}
        <span className="nf-name">{props.label}</span>
        {props.extra}
      </span>
      <span className="nf-count">{props.count ?? ""}</span>
      <span className="nf-check" aria-hidden="true">{props.pending ? <span className="notes-spinner" /> : props.on ? <IconCheck /> : null}</span>
    </>
  );
}

/** 場次列的日期小字：今年用 M/D（週），跨年度用 YYYY/MM/DD，沒日期寫「未定日期」。 */
function showRowSub(s: Pick<ShowOption, "performanceDate">, fullDate?: boolean): string {
  if (!s.performanceDate) return "未定日期";
  return fullDate ? s.performanceDate.replaceAll("-", "/") : formatMonthDay(s.performanceDate);
}

/**
 * 分類篩選清單（像 Apple Notes 資料夾／Keep 標籤）：全部筆記、演出筆記（可展開各場演出）、看笑營運、自訂分類、未分類筆記，最下面「已封存」。
 * 點一下就開始切換：被點的那列先顯示載入中，切換完成才關閉（慢網路也知道有點到）。手機是底部抽屜（底部另有「關閉」），桌機是 popover。
 */
function NoteFilterMenu(props: {
  archived: boolean;
  filter: NoteFilter | null;
  sort: NoteSort;
  query: string;
  counts: { all: number; archived: number };
  options: { categories: CategoryOption[]; shows: ShowOption[] };
  today: string;
  pendingHref: string | null;
  onNavigate: (href: string, label: string) => void;
  onClose: () => void;
}) {
  const [yearsOpen, setYearsOpen] = useState(false);
  useEscapeClose(!yearsOpen, props.onClose);
  const menuRef = useRef<HTMLDivElement>(null);
  useDialogFocus(menuRef);
  const f = props.archived ? null : props.filter;
  const selectedCategory: NoteCategory | null = f?.kind === "category" ? f.category : null;
  const selectedShow = f?.kind === "show" ? f.showId : null;
  const [showsOpen, setShowsOpen] = useState(selectedCategory === SHOW_NOTES || selectedShow !== null);
  const count = (c: NoteCategory) => props.options.categories.find((o) => o.category === c)?.count ?? 0;
  const href = (filter: NoteFilter | null, archived = false) => ideasHref({ filter, archived, sort: props.sort, q: props.query });

  const row = (o: { href: string; on: boolean; label: string; count: number; className?: string; sub?: string; pendingLabel?: string; onPicked?: () => void }) => {
    const pending = props.pendingHref === o.href;
    return (
      <Link
        key={o.href}
        href={o.href}
        replace
        scroll={false}
        className={`nf-row${o.on ? " on" : ""}${pending ? " pending" : ""}${o.className ? ` ${o.className}` : ""}`}
        aria-current={o.on ? "true" : undefined}
        data-autofocus={o.on ? "" : undefined}
        onClick={(e) => {
          if (!isPlainClick(e)) return;
          e.preventDefault();
          o.onPicked?.();
          if (o.on) {
            props.onClose();
            return;
          }
          props.onNavigate(o.href, o.pendingLabel ?? o.label);
        }}
      >
        <NfRowBody on={o.on} label={o.label} sub={o.sub} count={o.count} pending={pending} />
      </Link>
    );
  };

  return (
    <>
      <div className="nf-backdrop" data-backdrop onClick={props.onClose} aria-hidden="true" />
      <div className="nf-menu" role="dialog" aria-modal="true" aria-labelledby="nf-title" ref={menuRef}>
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
                  pendingLabel: `${s.performanceDate ?? ""} ${s.name}`.trim(),
                })
              }
            />
          ) : null}
          {/* 看笑營運、成員自訂的分類（依建立順序）、未分類筆記 */}
          {props.options.categories
            .filter((o) => o.category !== SHOW_NOTES)
            .map((o) => row({ href: href({ kind: "category", category: o.category }), on: selectedCategory === o.category, label: o.category, count: o.count }))}
          {row({ href: href(null, true), on: props.archived, label: "已封存", count: props.counts.archived, className: "nf-row-muted" })}
        </nav>
        <div className="sheet-foot mobile-only">
          <button type="button" className="btn btn-ghost sheet-foot-btn" onClick={props.onClose}>關閉</button>
        </div>
      </div>
      {yearsOpen ? (
        <OtherYearsModal
          shows={props.options.shows}
          today={props.today}
          selectedShow={selectedShow}
          onBack={() => setYearsOpen(false)}
          renderRow={(s) =>
            row({
              href: href({ kind: "show", showId: s.id }),
              on: selectedShow === s.id,
              label: s.name,
              sub: showRowSub(s),
              count: s.count,
              className: "nf-row-show",
              pendingLabel: `${s.performanceDate ?? ""} ${s.name}`.trim(),
              onPicked: () => setYearsOpen(false),
            })
          }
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
 * 手機是全螢幕，桌機是置中 modal。Esc／返回只關這個彈窗。
 */
function OtherYearsModal(props: {
  shows: ShowOption[];
  today: string;
  selectedShow: string | null;
  onBack: () => void;
  renderRow: (s: ShowOption) => ReactNode;
}) {
  useEscapeClose(true, props.onBack);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  const { otherYears } = useMemo(() => splitShowPicker(props.shows, props.today), [props.shows, props.today]);
  const initialYear = useMemo(() => {
    const hit = otherYears.find((y) => y.shows.some((s) => s.id === props.selectedShow));
    return hit?.year ?? otherYears[0]?.year ?? "all";
  }, [otherYears, props.selectedShow]);
  const [year, setYear] = useState<string>(initialYear);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  const groups = otherYears
    .filter((y) => searching || year === "all" || y.year === year)
    .map((y) => ({ ...y, shows: y.shows.filter((s) => matchesShowQuery(s, query)) }))
    .filter((y) => y.shows.length > 0);
  const total = groups.reduce((n, y) => n + y.shows.length, 0);

  return (
    <>
      <div className="oy-backdrop" data-backdrop onClick={props.onBack} aria-hidden="true" />
      <div className="oy-modal" role="dialog" aria-modal="true" aria-labelledby="oy-title" ref={ref}>
        <div className="oy-head">
          <button type="button" className="icon-btn oy-back" onClick={props.onBack} aria-label="返回">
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
                data-autofocus={!searching && year === y.year ? "" : undefined}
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
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋演出名稱或日期（例如 2023-07）" aria-label="搜尋其他年份的演出" />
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
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  return (
    <div className="sheet-backdrop" data-backdrop onClick={props.onClose}>
      <div className="sheet note-sort-sheet" role="dialog" aria-modal="true" aria-labelledby="sort-sheet-title" onClick={(e) => e.stopPropagation()} ref={ref}>
        <div className="sheet-head">
          <h2 id="sort-sheet-title">排序方式</h2>
          <button type="button" className="icon-btn" onClick={props.onClose} aria-label="關閉"><IconClose /></button>
        </div>
        <div className="pick-more">
          {NOTE_SORT_OPTIONS.map((opt) => {
            const on = props.sort === opt.value;
            return (
              <button key={opt.value} type="button" className={`pick-row${on ? " on" : ""}`} aria-pressed={on} data-autofocus={on ? "" : undefined} onClick={() => props.onSelect(opt.value)}>
                <span>{opt.label}</span>
                {on ? <IconCheck className="sort-check" /> : null}
              </button>
            );
          })}
        </div>
        <div className="sheet-foot mobile-only">
          <button type="button" className="btn btn-ghost sheet-foot-btn" onClick={props.onClose}>關閉</button>
        </div>
      </div>
    </div>
  );
}

/**
 * 筆記詳情（Keep 式）：大字標題（首行很長時完整顯示、內文不重複）→ 內文 → 左下分類 tag、右下作者與時間 →
 * 底部操作列：「編輯」「封存」都有文字、彼此拉開距離（手機把封存收進「…」選單，避免誤觸），右側「關閉」。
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
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  const [moreOpen, setMoreOpen] = useState(false);
  const { note } = props;
  const editable = !props.archived;
  const edited = note.updatedAt !== note.createdAt;
  const parts = useMemo(() => noteDetailParts(note.text), [note.text]);
  const timeText = edited ? `上次編輯 ${formatTaipeiDateTime(note.updatedAt)}` : `建立 ${formatTaipeiDateTime(note.createdAt)}`;

  return (
    <div className="sheet-backdrop" data-backdrop onClick={props.onClose}>
      <div className="sheet note-detail-sheet" role="dialog" aria-modal="true" aria-labelledby="note-detail-title" onClick={(e) => e.stopPropagation()} ref={ref}>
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
                <span className="note-tag" title={note.showName ?? SHOW_NOTES}>{showTagLabel(note.showName, note.showDate)}</span>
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
              <button type="button" className="note-detail-act" onClick={props.onEdit} data-autofocus>
                <IconEdit />
                <span>編輯</span>
              </button>
              <button type="button" className="note-detail-act danger desk-only" onClick={props.onArchive}>
                <IconArchive />
                <span>封存</span>
              </button>
              <div className="note-detail-more mobile-only">
                <button type="button" className="note-detail-icon" onClick={() => setMoreOpen((v) => !v)} aria-label="更多操作" aria-haspopup="menu" aria-expanded={moreOpen}>
                  <IconMore />
                </button>
                {moreOpen ? (
                  <div className="note-detail-menu" role="menu">
                    <button type="button" role="menuitem" className="danger" onClick={props.onArchive}>
                      <IconArchive />
                      <span>封存這則筆記</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : props.archived ? (
            <button type="button" className="note-detail-act" onClick={props.onRestore} data-autofocus>
              <IconRestore />
              <span>還原筆記</span>
            </button>
          ) : null}
          <span className="spacer" />
          <button type="button" className="note-detail-close" onClick={props.onClose}>關閉</button>
        </div>
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<NoteSaver["status"], string> = {
  idle: "打字就會自動儲存",
  pending: "儲存中…",
  saving: "儲存中…",
  saved: "已儲存",
  offline: "離線，稍後重試",
  retrying: "儲存失敗，稍後重試",
  conflict: "別處也改了這則",
  error: "沒有存成功",
  empty: "內容是空的，不會儲存",
};

/**
 * 新增／編輯筆記（自動儲存，打到哪裡存到哪裡）：停頓約 0.9 秒就存，關閉時立刻存最後內容；
 * 標題列顯示「儲存中…／已儲存／離線，稍後重試」。沒有「儲存」鈕，底部是「完成」（⌘／Ctrl＋Enter）。
 * 分類用跟篩選面板同一套清單；選演出筆記時桌機展開場次清單、手機開全螢幕的「選擇演出」頁。
 * 還沒選場次也照樣存：新增先存成未分類筆記，編輯先保留原本的分類，不會丟字。
 */
function NoteFormSheet(props: {
  mode: "new" | "edit";
  saver: NoteSaver;
  restored: boolean;
  shows: ShowOption[];
  showMetaById: ShowMeta;
  today: string;
  /** 看笑營運與自訂分類（依建立順序）。 */
  categories: string[];
  onAddCategory: (name: string) => Promise<{ ok: true; name: string; created: boolean } | { ok: false; error: string }>;
  onClose: () => void;
  onArchive: () => void;
}) {
  const { saver } = props;
  const isMobile = useIsMobile();
  const [yearsOpen, setYearsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  useEscapeClose(!yearsOpen && !pickerOpen, props.onClose);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const initial = saver.current;
  const [text, setText] = useState(initial.text);
  const [scope, setScope] = useState<NoteScope>(initial.scope);
  const [showId, setShowId] = useState<string | null>(initial.showId);
  const [category, setCategory] = useState<string | null>(initial.scope === "category" ? (initial.category ?? null) : null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const { status, message, id } = useSaverSnapshot(saver);

  const commit = (next: Partial<NoteDraftValue>) => {
    const value: NoteDraftValue = { text, scope, showId, category, ...next };
    saver.update(value);
  };

  // 打開時游標放在內容最後面（還原草稿、編輯時接著寫）
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    const end = ta.value.length;
    ta.setSelectionRange(end, end);
  }, []);

  // 輸入框隨內容長高（上限由 CSS max-height 決定，超過才在框內捲動）
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight + 2}px`;
  }, [text]);

  // 目前掛的那場若不在可選清單（例如非演出類），也補進來，才看得到勾選
  const shows = useMemo(() => {
    if (!showId || props.shows.some((s) => s.id === showId)) return props.shows;
    const meta = props.showMetaById[showId];
    return meta ? [...props.shows, { id: showId, name: meta.name, performanceDate: meta.performanceDate, series: meta.series, count: 0 }] : props.shows;
  }, [props.shows, props.showMetaById, showId]);
  const selected = shows.find((s) => s.id === showId) ?? null;
  const selectedLabel = selected ? showTagLabel(selected.name, selected.performanceDate) : null;

  const chooseScope = (next: Exclude<NoteScope, "category">) => {
    const nextShow = next === "show" ? showId : null;
    setScope(next);
    setShowId(nextShow);
    setCategory(null);
    commit({ scope: next, showId: nextShow, category: null });
    if (next === "show" && isMobile) setPickerOpen(true);
  };
  const chooseCategory = (name: string) => {
    setScope("category");
    setShowId(null);
    setCategory(name);
    commit({ scope: "category", showId: null, category: name });
  };
  const chooseShow = (sid: string) => {
    setScope("show");
    setShowId(sid);
    setCategory(null);
    commit({ scope: "show", showId: sid, category: null });
  };

  /** 「＋ 新增分類」：新增成功（或同名已存在）就直接套用到這則筆記。 */
  const submitNewCategory = async () => {
    if (addBusy) return;
    const checked = validateCategoryName(newName);
    if (!checked.ok) {
      setAddError(checked.error);
      return;
    }
    setAddBusy(true);
    setAddError(null);
    try {
      const out = await props.onAddCategory(checked.value);
      if (!out.ok) {
        setAddError(out.error);
        return;
      }
      chooseCategory(out.name);
      setAdding(false);
      setNewName("");
    } catch {
      setAddError("沒有新增成功，請稍後再試");
    } finally {
      setAddBusy(false);
    }
  };

  const scopeRow = (value: Exclude<NoteScope, "category">, label: string, extra?: ReactNode) => {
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
  const categoryRow = (name: string) => {
    const on = scope === "category" && category === name;
    return (
      <button
        key={`cat:${name}`}
        type="button"
        role="radio"
        aria-checked={on}
        className={`nf-row${on ? " on" : ""}`}
        onClick={() => chooseCategory(name)}
        data-scope="category"
        data-category={name}
      >
        <NfRowBody on={on} label={name} />
      </button>
    );
  };
  // 目前這則的分類若不在清單（例如剛被別人新增、頁面還沒重新整理），也補進來
  const categoryList = category && !props.categories.includes(category) ? [...props.categories, category] : props.categories;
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

  const len = [...text].length;
  const noShow = scope === "show" && !showId;
  const statusText = status === "error" && message ? message : STATUS_TEXT[status];

  return (
    <div className="sheet-backdrop" data-backdrop onClick={props.onClose}>
      <div
        className="sheet note-form-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="note-form-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
            e.preventDefault();
            props.onClose();
          }
        }}
        ref={ref}
      >
        <div className="sheet-head">
          <h2 id="note-form-title">{props.mode === "new" ? "新增筆記" : "編輯筆記"}</h2>
          <span className={`nform-status s-${status}`} role="status" aria-live="polite" data-status={status}>
            {status === "saving" || status === "pending" ? <span className="notes-spinner" aria-hidden="true" /> : status === "saved" ? <IconCheck /> : null}
            {statusText}
          </span>
          <button type="button" className="icon-btn" onClick={props.onClose} aria-label="關閉（內容已自動儲存）"><IconClose /></button>
        </div>

        {props.restored ? <div className="notice nform-restored" role="status">已還原未儲存的內容</div> : null}
        {status === "conflict" ? (
          <div className="notice nform-conflict" role="alert">
            這則筆記剛在別處（另一個分頁或裝置）被修改，你在這裡打的內容還在、沒有存上去。
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void saver.forceSave()}>用這裡的內容覆蓋</button>
          </div>
        ) : null}

        <label className="field nform-text-field">
          <span className="nform-label-row">
            <span>內容（第一行當標題，可用 Markdown）</span>
            {len > 3500 ? <em className={`nform-count${len >= NOTE_MAX_LENGTH ? " full" : ""}`}>{len.toLocaleString()}／{NOTE_MAX_LENGTH.toLocaleString()}</em> : null}
          </span>
          <textarea
            ref={taRef}
            className="textarea nform-text"
            name="text"
            maxLength={NOTE_MAX_LENGTH}
            autoFocus
            data-autofocus
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              commit({ text: e.target.value });
            }}
            placeholder={"# 標題\n寫下重點、營運備忘或段子靈感…"}
          />
        </label>

        <div className="field nform-scope">
          <span id="nform-scope-label">分類</span>
          <div className="nf-list nform-list" role="radiogroup" aria-labelledby="nform-scope-label">
            {scopeRow(
              "show",
              SHOW_NOTES,
              scope === "show" ? <em className={`nform-picked${selectedLabel ? "" : " missing"}`}>{selectedLabel ?? "請選一場"}</em> : null,
            )}
            {scope === "show" && !isMobile ? (
              <div className={`nform-shows-wrap${noShow ? " missing" : ""}`}>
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
              </div>
            ) : null}
            {scope === "show" && isMobile ? (
              <button type="button" className="nform-pick-btn" onClick={() => setPickerOpen(true)} aria-haspopup="dialog">
                <span>{selectedLabel ? `場次：${selectedLabel}` : "選擇要掛的演出"}</span>
                <IconChevron />
              </button>
            ) : null}
            {noShow ? (
              <p className="nform-hint" role="status">
                {props.mode === "new" ? `還沒選場次：先存成「${OTHER_NOTES}」，選了場次會自動改過去` : "還沒選場次：分類先維持原本的，選了場次才會改"}
              </p>
            ) : null}
            {categoryList.map((c) => categoryRow(c))}
            {scopeRow("other", OTHER_NOTES)}
            {adding ? (
              <div className="nform-add-cat" role="group" aria-label="新增分類">
                <input
                  className="input nform-add-input"
                  type="text"
                  value={newName}
                  maxLength={CATEGORY_NAME_MAX * 2}
                  autoFocus
                  placeholder={`分類名稱（最多 ${CATEGORY_NAME_MAX} 字）`}
                  aria-label="新分類名稱"
                  aria-invalid={addError ? true : undefined}
                  aria-describedby={addError ? "nform-add-error" : undefined}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setAddError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
                      e.preventDefault();
                      void submitNewCategory();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setAdding(false);
                      setAddError(null);
                    }
                  }}
                />
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void submitNewCategory()} disabled={addBusy}>
                  {addBusy ? "新增中…" : "新增"}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setAdding(false);
                    setAddError(null);
                  }}
                >
                  取消
                </button>
                {addError ? <p className="nform-hint nform-add-error" id="nform-add-error" role="alert">{addError}</p> : null}
              </div>
            ) : (
              <button type="button" className="nf-row nform-add-cat-btn" onClick={() => setAdding(true)}>
                <IconPlus />
                <span>新增分類</span>
              </button>
            )}
          </div>
        </div>

        <div className="actions nform-actions">
          <button className="btn btn-primary" type="button" onClick={props.onClose} title="內容已自動儲存（⌘／Ctrl＋Enter）">完成</button>
          <span className="spacer" />
          {id ? (
            <button className="btn btn-ghost nform-archive" type="button" onClick={props.onArchive}>
              <IconArchive />
              封存這則筆記
            </button>
          ) : null}
        </div>
      </div>

      {pickerOpen
        ? createPortal(
            <div onClick={(e) => e.stopPropagation()}>
              <ShowPickPage
                shows={shows}
                today={props.today}
                selectedShow={showId}
                onBack={() => setPickerOpen(false)}
                onOpenOtherYears={() => setYearsOpen(true)}
                renderRow={(s, fullDate) => showRow(s, fullDate, () => setPickerOpen(false))}
                yearsOpen={yearsOpen}
              />
            </div>,
            document.body,
          )
        : null}
      {yearsOpen
        ? createPortal(
            <div onClick={(e) => e.stopPropagation()}>
              <OtherYearsModal
                shows={shows}
                today={props.today}
                selectedShow={showId}
                onBack={() => setYearsOpen(false)}
                renderRow={(s) =>
                  showRow(s, false, () => {
                    setYearsOpen(false);
                    setPickerOpen(false);
                  })
                }
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** 手機版「選擇演出」全螢幕二級頁（取代表單裡的巢狀捲動清單）：選好一場就回到表單。 */
function ShowPickPage(props: {
  shows: ShowOption[];
  today: string;
  selectedShow: string | null;
  onBack: () => void;
  onOpenOtherYears: () => void;
  renderRow: (s: ShowOption, fullDate?: boolean) => ReactNode;
  yearsOpen: boolean;
}) {
  useEscapeClose(!props.yearsOpen, props.onBack);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  return (
    <div className="oy-modal nform-pick-page" role="dialog" aria-modal="true" aria-labelledby="nform-pick-title" ref={ref}>
      <div className="oy-head">
        <button type="button" className="icon-btn oy-back" onClick={props.onBack} aria-label="返回筆記">
          <IconChevronLeft />
        </button>
        <h2 id="nform-pick-title">選擇演出</h2>
        <span aria-hidden="true" />
      </div>
      <div className="oy-list">
        <ShowPickerList
          id="nform-pick-shows"
          className="nform-pick-shows"
          shows={props.shows}
          today={props.today}
          selectedShow={props.selectedShow}
          onOpenOtherYears={props.onOpenOtherYears}
          emptyText="目前沒有可以掛的演出"
          renderRow={props.renderRow}
        />
      </div>
      <div className="sheet-foot">
        <button type="button" className="btn btn-ghost sheet-foot-btn" onClick={props.onBack}>先不選，回到筆記</button>
      </div>
    </div>
  );
}
