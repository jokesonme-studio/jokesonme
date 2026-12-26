// 最後更新：2026-12-15 07:25（台北時間）
// 誰幫忙的：Cub／Claude Code（Claude Opus 5.5）
// 修改摘要：審查補修：衝突時把別處存的版本顯示出來，可選「改用別處的版本」或「用我這裡的內容覆蓋」；關閉時遇到衝突或不會重試的錯誤（登入過期、內容太長等），提示改成明講「沒有存上去」，不再說會自動存。第十二輪：手機按「上一頁」只關掉筆記畫面／選分類視窗（照樣立刻存）並回到筆記首頁，不再直接離開頁面（useBackClose：打開時推一筆同網址歷史紀錄，用 ← 關掉時退掉）。第十一輪：手機只留右下角懸浮「＋」（工具列「＋」只在桌機出現），各自畫面上只有一顆新增鈕；按「＋」或 N 先在畫面中央跳出「新增筆記到哪個分類？」（NewNoteCategoryPicker，選好分類／場次或新增分類後才開筆記畫面，取消不建筆記；有沒存上去的新增草稿時照舊直接還原）；筆記畫面左下角的分類視窗（NoteCategoryDrawer）手機桌機一律置中，打開前先讓輸入框失焦收鍵盤。第十輪（Google Keep 體驗）：詳情視窗與新增／編輯表單合併成一個 Keep 式畫面（NoteKeepSheet：手機全螢幕、桌機置中）：點開預設閱讀、點內文就地切成和閱讀同字級的「標題＋內文」兩欄（游標落在點到的字、閱讀位置不跳）、新增直接編輯、已封存唯讀；頂部 ← 返回＋淡色儲存狀態＋封存／還原 icon；底部純 icon 列（分類 icon＋小 chip、已編輯時間、字數、⋮ 更多），分類選單收進底部抽屜（NoteCategoryDrawer）；容器跟著 visualViewport 縮放，鍵盤彈出時底部列貼在鍵盤上方；拿掉手機選場次二級頁。第九輪：自訂分類、自動儲存帶 userId。第八輪以前：見 git 紀錄。
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useSyncExternalStore, useTransition,
  type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useAddButton } from "@/components/add-button";
import { Character } from "@/components/character";
import { addNoteCategory, setIdeaArchived } from "@/app/(app)/ideas/actions";
import {
  IconArchive, IconArrowLeft, IconCheck, IconChevron, IconChevronLeft, IconClose, IconEdit, IconFilter, IconGrid, IconLabel, IconList, IconMore, IconPlus, IconRestore,
  IconSearch, IconSort,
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
  /** 作者的成員名稱（畫角色用）與是不是自己寫的 */
  member: string | null;
  mine: boolean;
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
  let data: { ok?: boolean; id?: string; updatedAt?: string; createdAt?: string; created?: boolean; error?: string; current?: { text?: unknown; updatedAt?: unknown } } | null = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.ok && data?.ok && data.id && data.updatedAt) {
    return { ok: true, id: data.id, updatedAt: data.updatedAt, createdAt: data.createdAt ?? data.updatedAt, created: !!data.created };
  }
  if (res.status === 409) {
    const c = data?.current;
    const current = c && typeof c.text === "string" && typeof c.updatedAt === "string" ? { text: c.text, updatedAt: c.updatedAt } : undefined;
    return { ok: false, kind: "conflict", message: data?.error, current };
  }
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

function useSaverSnapshot(saver: NoteSaver | null) {
  const subscribe = useCallback((cb: () => void) => (saver ? saver.subscribe(cb) : () => {}), [saver]);
  const snap = useSyncExternalStore(
    subscribe,
    () => (saver ? `${saver.status}|${saver.message ?? ""}|${saver.id ?? ""}` : "idle||"),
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

const BACK_CLOSE_MARK = "jkNoteSheet";

/**
 * 手機「上一頁」關掉畫面：打開時多推一筆同網址的歷史紀錄，按上一頁只關掉畫面、留在筆記首頁；
 * 用 ←／Esc／點遮罩關掉時，把這筆紀錄退掉，歷史不會越疊越多。
 */
function useBackClose(open: boolean, onBack: () => void) {
  const pushed = useRef(false);
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  });
  useEffect(() => {
    if (!open) {
      if (pushed.current) {
        pushed.current = false;
        if (window.history.state?.[BACK_CLOSE_MARK]) window.history.back();
      }
      return;
    }
    if (!pushed.current) {
      window.history.pushState({ [BACK_CLOSE_MARK]: true }, "", window.location.href);
      pushed.current = true;
    }
    const onPop = () => {
      if (!pushed.current || window.history.state?.[BACK_CLOSE_MARK]) return;
      pushed.current = false;
      onBackRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);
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
  /** 打開的那則（新增時 null）：給底部「已編輯 時間」與 ⋮ 裡的作者時間用。 */
  note: NoteCardItem | null;
  /** 一打開就是編輯（新增、還原草稿）；否則先是閱讀，點內文才就地切進編輯。 */
  startEditing: boolean;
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
  meMember: string | null;
  /** 網址指定一進來就打開的筆記 id，或 "new" */
  open: string | null;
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
  /** 按「＋」或 N 之後、還沒選分類前：畫面中央的分類選擇視窗開著。 */
  const [picking, setPicking] = useState(false);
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
  // 打開中的那則用最新資料（自動儲存後更新時間會跟著變）
  const formSaverId = form?.saver.id ?? null;
  const formNote = useMemo(
    () => (form ? (notes.find((n) => n.id === (formSaverId ?? form.note?.id)) ?? form.note) : null),
    [form, formSaverId, notes],
  );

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

  // 新增先選分類：正在看某一場的筆記時，那場若不在可選清單也補進來（預設勾著它）
  const pickerShows = useMemo<ShowOption[]>(() => {
    const sid = props.composerShowId;
    if (!sid || formShows.some((s) => s.id === sid)) return formShows;
    const meta = props.showMetaById[sid];
    return meta ? [...formShows, { id: sid, name: meta.name, performanceDate: meta.performanceDate, series: meta.series, count: 0 }] : formShows;
  }, [formShows, props.composerShowId, props.showMetaById]);

  const sortLabel = NOTE_SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "最近演出";
  const hasNonDefaultFilter = !!props.filter || props.archived;
  const hasNonDefaultSort = sort !== DEFAULT_NOTE_SORT;

  const scopeTitle = props.archived ? (props.filter ? `已封存・${props.filterLabel}` : "已封存") : props.filterLabel;
  const countText = query.trim() ? `符合 ${searchedNotes.length} / ${notes.length} 則` : `${notes.length} 則`;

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
          member: existing ? existing.member : props.meMember,
          mine: existing?.mine ?? true,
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
    [props.me, props.meMember, props.notes, props.showMetaById],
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
      setForm({ mode: "new", saver: live, restored: true, note: null, startEditing: true });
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
        note: null,
        startEditing: true,
        saver: makeSaver({ isNew: true, draftKey: key, id: d.id, newId: d.newId, base: d.base, server: null, value: { text: d.text, scope: d.scope, showId: d.showId, category: d.category ?? null } }),
      });
      return;
    }
    // 沒有要還原的草稿：先在畫面中央跳出「新增到哪個分類？」，選好才開筆記畫面（取消就什麼都不建）
    setPicking(true);
  };

  /** 新增先選分類：選好分類（或場次）後直接開 Keep 式筆記畫面（編輯中、標題自動 focus），分類預帶上去。 */
  const startNewWith = (pick: { scope: NoteScope; showId: string | null; category: string | null }) => {
    setPicking(false);
    const prefix = `${draftPrefix(props.meId)}new:`;
    const value: NoteDraftValue = { text: "", scope: pick.scope, showId: pick.scope === "show" ? pick.showId : null, category: pick.scope === "category" ? pick.category : null };
    const key = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setForm({ mode: "new", restored: false, note: null, startEditing: true, saver: makeSaver({ isNew: true, draftKey: key, id: null, base: null, server: null, value }) });
  };

  /** 打開既有筆記（Keep 式）：預設是閱讀，點內文就地切進編輯；有沒存上去的草稿時直接進編輯並提示已還原。 */
  const openEdit = (note: NoteCardItem, preview = true) => {
    const key = `${draftPrefix(props.meId)}${note.id}`;
    const server: NoteDraftValue = {
      text: note.text, scope: note.showId ? "show" : note.category ? "category" : "other", showId: note.showId, category: note.showId ? null : note.category,
    };
    const live = [...liveSavers].find((s) => s.draftKey === key);
    if (live) {
      const unsaved = live.hasUnsaved();
      setForm({ mode: "edit", saver: live, restored: unsaved, note, startEditing: unsaved || !preview });
      return;
    }
    let value = server;
    let base = note.updatedAt;
    let restored = false;
    try {
      const d = parseDraft(window.localStorage.getItem(key));
      if (
        isRestorable(d, tabId(), saverDeps.now()) &&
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
    setForm({ mode: "edit", restored, note, startEditing: restored || !preview, saver: makeSaver({ isNew: false, draftKey: key, id: note.id, base, server, value }) });
  };

  // 點卡片：未封存的直接打開 Keep 式畫面（閱讀，可就地編輯）；已封存的唯讀
  const openDetail = (note: NoteCardItem) => {
    if (props.archived) {
      setSelectedId(note.id);
      return;
    }
    openEdit(note);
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
        // 衝突或不會自動重試的錯誤：明講沒存上去（草稿留在這台裝置，重新打開這則會接回來）
        if (saver.status === "conflict") {
          showToast("沒有存上去：這則筆記剛在別處被改過。內容暫存在這台裝置，請重新打開這則筆記，選要留哪個版本");
          return;
        }
        if (saver.status === "error") {
          showToast(`沒有存上去：${saver.message ?? "儲存失敗"}`);
          return;
        }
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

  // 手機按「上一頁」：先關掉最上層的筆記畫面／選分類視窗（照樣立刻存），回到筆記首頁，不會直接離開頁面
  useBackClose(picking || !!form || !!selectedNote, () => {
    if (form) closeForm();
    else if (selectedNote) closeDetail();
    else setPicking(false);
  });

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
          id, text: saver.current.text, author: props.me, member: props.meMember, mine: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          showId: null, showName: null, showDate: null, showSeries: null, category: null, viaLine: false,
        },
      );
    });
  };

  // 網址帶 note=<id> 或 new=1：打開一次就把它從網址拿掉，重新整理不會再跳出來
  const openFromUrl = useEffectEvent((what: string) => {
    if (what === "new") return openNew();
    const n = props.notes.find((x) => x.id === what);
    if (n) openDetail(n);
    else showToast("找不到這則筆記，可能已經封存了");
  });
  useEffect(() => {
    if (!props.open) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("note");
    url.searchParams.delete("new");
    window.history.replaceState(window.history.state, "", url);
    const what = props.open;
    const t = setTimeout(() => openFromUrl(what), 0);
    return () => clearTimeout(t);
  }, [props.open]);
  // 頁首的「寫一則」
  useAddButton(openNew);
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
            <article key={note.id} className={`note-card${note.mine ? " mine" : ""}${flashId === note.id ? " flash" : ""}`} {...cardProps(note)}>
              <div className="note-card-content">
                {preview.title ? <h3 className="note-card-title"><Hl text={preview.title} query={query} /></h3> : null}
                {preview.body ? (
                  <p className={preview.title ? "note-card-body" : "note-card-lead"}><Hl text={preview.body} query={query} /></p>
                ) : null}
                {snippet ? <p className="note-card-snippet"><Hl text={snippet} query={query} /></p> : null}
                {badge ? <div className="note-card-badges">{badge}</div> : null}
              </div>
              <div className="note-card-foot">
                <Character member={note.member} />
                <b>{note.author}</b>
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
            <article key={note.id} className={`note-list-row say${note.mine ? " mine" : ""}${flashId === note.id ? " flash" : ""}`} {...cardProps(note)}>
              <Character member={note.member} />
              <div className="note-list-main say-text">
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
              點「寫一則」直接寫（打字會自動儲存），或在群組打「/筆記 內容」。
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

      {/* 新增筆記先選分類（畫面置中）：選好才開筆記畫面；Esc／點遮罩／× 取消，不建任何筆記 */}
      {picking ? (
        <NewNoteCategoryPicker
          initial={{
            scope: props.composerShowId ? "show" : props.composerCategory ? "category" : "other",
            showId: props.composerShowId,
            category: props.composerShowId ? null : props.composerCategory,
          }}
          categories={categories}
          shows={pickerShows}
          today={props.today}
          onAddCategory={addCategory}
          onPick={startNewWith}
          onCancel={() => setPicking(false)}
        />
      ) : null}

      {/* 排序彈窗 */}
      {sortOpen ? <NoteSortSheet sort={sort} onSelect={handleSortChange} onClose={() => setSortOpen(false)} /> : null}

      {/* Keep 式筆記畫面：新增／打開筆記（閱讀 ⇄ 就地編輯、自動儲存）；已封存的唯讀 */}
      {form ? (
        <NoteKeepSheet
          key={form.saver.draftKey}
          mode={form.mode}
          note={formNote}
          saver={form.saver}
          restored={form.restored}
          startEditing={form.startEditing}
          shows={formShows}
          showMetaById={props.showMetaById}
          today={props.today}
          categories={categories}
          onAddCategory={addCategory}
          onClose={closeForm}
          onArchive={archiveFromForm}
          onRestore={() => {}}
        />
      ) : selectedNote ? (
        <NoteKeepSheet
          key={`archived:${selectedNote.id}`}
          mode="archived"
          note={selectedNote}
          saver={null}
          restored={false}
          startEditing={false}
          shows={formShows}
          showMetaById={props.showMetaById}
          today={props.today}
          categories={categories}
          onAddCategory={addCategory}
          onClose={closeDetail}
          onArchive={() => {}}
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

const STATUS_TEXT: Record<NoteSaver["status"], string> = {
  idle: "",
  pending: "儲存中…",
  saving: "儲存中…",
  saved: "已儲存",
  offline: "離線，稍後重試",
  retrying: "儲存失敗，稍後重試",
  conflict: "別處也改了這則",
  error: "沒有存成功",
  empty: "內容是空的，不會儲存",
};

// ===== Keep 式筆記畫面的小工具：可視視口、點擊位置對應原文、游標所在高度 =====

/**
 * 手機鍵盤彈出時，把全螢幕筆記容器縮到「可視視口」（鍵盤上方）：
 * 監聽 visualViewport 的 resize／scroll，把 offsetTop 與 height 寫進 CSS 變數 --vv-top、--vv-height，
 * 底部 icon 列是 flex 最後一塊，所以會貼在鍵盤正上方。鍵盤開著時加 data-kb（底部不再留安全區空白）。
 * 沒有 visualViewport（SSR、舊瀏覽器）時不寫變數，CSS 退回 top: 0、height: 100dvh。
 */
function useVisualViewport(ref: RefObject<HTMLElement | null>, onChange?: () => void) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  useLayoutEffect(() => {
    const el = ref.current;
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!el || !vv) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      el.style.setProperty("--vv-top", `${Math.max(0, vv.offsetTop)}px`);
      el.style.setProperty("--vv-height", `${vv.height}px`);
      const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
      if (layoutHeight - vv.height > 120) el.setAttribute("data-kb", "");
      else el.removeAttribute("data-kb");
      cb.current?.();
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(apply);
    };
    apply();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    return () => {
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [ref]);
}

type CaretDocument = Document & {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

/**
 * 預覽（Markdown 畫出來的）點擊位置 → 原文的字元位置：取點到的那段文字，在原文裡找離「預覽中的相對位置」最近的出現處。
 * 找不到（點在空白處、文字被 Markdown 改寫）回 null，呼叫端放到最後面。
 */
function sourceOffsetFromPoint(x: number, y: number, root: HTMLElement, source: string): number | null {
  const d = document as CaretDocument;
  let node: Node | null = null;
  let offset = 0;
  const pos = d.caretPositionFromPoint?.(x, y);
  if (pos) {
    node = pos.offsetNode;
    offset = pos.offset;
  } else {
    const r = d.caretRangeFromPoint?.(x, y);
    if (r) {
      node = r.startContainer;
      offset = r.startOffset;
    }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE || !root.contains(node)) return null;
  const nodeText = node.textContent ?? "";
  if (!nodeText.trim()) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let before = 0;
  let total = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n === node) before = total;
    total += (n.textContent ?? "").length;
  }
  const target = total ? ((before + offset) / total) * source.length : 0;
  const start = Math.max(0, offset - 12);
  for (const [frag, shift] of [[nodeText, offset], [nodeText.slice(start, offset + 12), offset - start]] as const) {
    if (!frag.trim()) continue;
    let best = -1;
    for (let i = source.indexOf(frag); i !== -1; i = source.indexOf(frag, i + 1)) {
      if (best === -1 || Math.abs(i + shift - target) < Math.abs(best + shift - target)) best = i;
    }
    if (best !== -1) return Math.min(source.length, best + shift);
  }
  return null;
}

const MIRROR_PROPS = [
  "box-sizing", "width", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width", "border-style",
  "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "line-height", "text-transform",
  "word-spacing", "text-indent", "tab-size", "word-break", "overflow-wrap",
];

/** textarea 裡第 pos 個字元那一行的上緣（相對 textarea 上緣，px）：用隱藏的鏡像 div 量。 */
function caretTop(ta: HTMLTextAreaElement, pos: number): number {
  const cs = window.getComputedStyle(ta);
  const m = document.createElement("div");
  for (const p of MIRROR_PROPS) m.style.setProperty(p, cs.getPropertyValue(p));
  m.style.position = "absolute";
  m.style.visibility = "hidden";
  m.style.top = "0";
  m.style.left = "-9999px";
  m.style.whiteSpace = "pre-wrap";
  m.textContent = ta.value.slice(0, pos);
  const mark = document.createElement("span");
  mark.textContent = "​";
  m.appendChild(mark);
  document.body.appendChild(m);
  const top = mark.offsetTop;
  m.remove();
  return top;
}

function lineHeightOf(ta: HTMLTextAreaElement): number {
  const v = parseFloat(window.getComputedStyle(ta).lineHeight);
  return Number.isFinite(v) ? v : 28;
}

/** 讓游標所在那一行留在捲動區的可視範圍內（不會被底部 icon 列或鍵盤蓋住）。 */
function ensureCaretVisible(scroller: HTMLElement, ta: HTMLTextAreaElement, margin = 24) {
  const lh = lineHeightOf(ta);
  const taTop = ta.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
  const y = taTop + caretTop(ta, ta.selectionEnd);
  if (y + lh + margin > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = y + lh + margin - scroller.clientHeight;
  else if (y - margin < scroller.scrollTop) scroller.scrollTop = Math.max(0, y - margin);
}

type AddCategoryResult = { ok: true; name: string; created: boolean } | { ok: false; error: string };

/**
 * Keep 式筆記畫面（第十輪）：手機全螢幕、桌機置中視窗，閱讀與編輯是同一個畫面。
 * - 頂部極簡列：← 返回（立刻存並關閉）、淡色自動儲存狀態、封存／還原 icon。
 * - 中間整片是筆記全文：點開預設是閱讀（Markdown、連結可點、不跳鍵盤）；點內文任何文字（連結以外）就地換成 textarea，
 *   游標落在點到的字、那一行留在原本的螢幕高度。新增直接進編輯；已封存唯讀。
 * - 底部純 icon 列：分類 icon（＋目前分類小 chip，點了開分類抽屜）、淡色「已編輯 時間」、字數（> 3500）、⋮ 更多。
 * - 容器跟著 visualViewport 縮放，鍵盤彈出時底部 icon 列貼在鍵盤上方。
 * 自動儲存照第八、九輪：停頓約 0.9 秒存、關閉立刻存、離線草稿、衝突提示。
 */
function NoteKeepSheet(props: {
  mode: "new" | "edit" | "archived";
  note: NoteCardItem | null;
  saver: NoteSaver | null;
  restored: boolean;
  startEditing: boolean;
  shows: ShowOption[];
  showMetaById: ShowMeta;
  today: string;
  /** 看笑營運與自訂分類（依建立順序）。 */
  categories: string[];
  onAddCategory: (name: string) => Promise<AddCategoryResult>;
  onClose: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const { saver, note } = props;
  const readOnly = props.mode === "archived" || !saver;
  const [catOpen, setCatOpen] = useState(false);
  const [yearsOpen, setYearsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  useEscapeClose(!catOpen && !yearsOpen && !moreOpen, props.onClose);
  useEscapeClose(moreOpen, () => setMoreOpen(false));
  const backRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<{ pos: number; y: number | null } | null>(null);
  useDialogFocus(ref);

  const initial: NoteDraftValue = saver
    ? saver.current
    : { text: note?.text ?? "", scope: note?.showId ? "show" : note?.category ? "category" : "other", showId: note?.showId ?? null, category: note?.category ?? null };
  const [text, setText] = useState(initial.text);
  const [scope, setScope] = useState<NoteScope>(initial.scope);
  const [showId, setShowId] = useState<string | null>(initial.showId);
  const [category, setCategory] = useState<string | null>(initial.scope === "category" ? (initial.category ?? null) : null);
  const [editing, setEditing] = useState(!readOnly && props.startEditing);
  const { status, message, id } = useSaverSnapshot(saver);

  // 編輯時跟 Keep 一樣分成「標題」和「內文」兩欄（字級和閱讀時一樣，切換不跳）；存的時候還是同一段文字：第一行＝標題
  const nl = text.indexOf("\n");
  const titleText = nl === -1 ? text : text.slice(0, nl);
  const bodyText = nl === -1 ? "" : text.slice(nl + 1);
  const joinText = (t: string, b: string) => (b ? `${t}\n${b}` : t);

  const keepCaretVisible = useCallback(() => {
    const a = document.activeElement;
    const sc = scrollRef.current;
    if (sc && a instanceof HTMLTextAreaElement && (a === titleRef.current || a === taRef.current)) ensureCaretVisible(sc, a);
  }, []);
  // 鍵盤彈出／收起（可視視口變化）時，游標那一行一定留在看得到的地方
  useVisualViewport(backRef, keepCaretVisible);

  const commit = (next: Partial<NoteDraftValue>) => {
    saver?.update({ text, scope, showId, category, ...next });
  };

  const setAll = (next: string) => {
    setText(next);
    commit({ text: next });
  };

  /** 兩個輸入框都跟著內容長高（不在框內捲動，整片一起捲）；長高時保住捲動位置。 */
  const fitTextarea = useCallback(() => {
    const sc = scrollRef.current;
    const keep = sc?.scrollTop ?? 0;
    for (const ta of [titleRef.current, taRef.current]) {
      if (!ta) continue;
      ta.style.height = "auto";
      ta.style.height = `${ta.scrollHeight}px`;
    }
    if (sc) sc.scrollTop = keep;
  }, []);

  // 切進編輯：focus、游標放在點到的位置，並讓那一行留在原本的螢幕高度（閱讀位置不跳）
  useLayoutEffect(() => {
    if (!editing) return;
    const sc = scrollRef.current;
    const titleEl = titleRef.current;
    const bodyEl = taRef.current;
    if (!sc || !titleEl || !bodyEl) return;
    fitTextarea();
    const tLen = titleEl.value.length;
    // 沒指定位置：新的（空白）筆記從標題開始寫，其他接在最後面
    const p = pendingCaret.current ?? { pos: tLen === 0 && bodyEl.value.length === 0 ? 0 : tLen + 1 + bodyEl.value.length, y: null };
    pendingCaret.current = null;
    const inTitle = p.pos <= tLen && !(tLen === 0 && bodyEl.value.length > 0 && p.y === null);
    const ta = inTitle ? titleEl : bodyEl;
    const pos = inTitle ? p.pos : Math.max(0, Math.min(bodyEl.value.length, p.pos - tLen - 1));
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(pos, pos);
    if (p.y !== null) {
      const scRect = sc.getBoundingClientRect();
      const taTop = ta.getBoundingClientRect().top - scRect.top + sc.scrollTop;
      sc.scrollTop = Math.max(0, taTop + caretTop(ta, pos) + lineHeightOf(ta) / 2 - (p.y - scRect.top));
    } else {
      ensureCaretVisible(sc, ta);
    }
  }, [editing, fitTextarea]);

  useLayoutEffect(() => {
    if (editing) fitTextarea();
  }, [text, editing, fitTextarea]);

  const startEdit = (pos: number, y: number | null) => {
    if (readOnly) return;
    pendingCaret.current = { pos, y };
    setMoreOpen(false);
    setEditing(true);
  };
  const stopEdit = () => {
    setMoreOpen(false);
    setEditing(false);
    window.requestAnimationFrame(() => readRef.current?.focus({ preventScroll: true }));
  };

  const onContentClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (readOnly) return;
    if (editing) {
      // 編輯中點到內文下面的空白：游標放到最後面（像 Keep 點紙面任何地方都能接著寫）
      if (e.target === e.currentTarget && taRef.current) {
        const ta = taRef.current;
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(ta.value.length, ta.value.length);
        keepCaretVisible();
      }
      return;
    }
    if ((e.target as HTMLElement).closest("a")) return; // 點連結：照常開連結
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return; // 正在選字複製
    const root = readRef.current;
    const pos = root ? sourceOffsetFromPoint(e.clientX, e.clientY, root, text) : null;
    startEdit(pos ?? text.length, pos === null ? null : e.clientY);
  };

  // 目前掛的那場若不在可選清單（例如非演出類），也補進來，才看得到勾選
  const shows = useMemo(() => {
    if (!showId || props.shows.some((s) => s.id === showId)) return props.shows;
    const meta = props.showMetaById[showId];
    return meta ? [...props.shows, { id: showId, name: meta.name, performanceDate: meta.performanceDate, series: meta.series, count: 0 }] : props.shows;
  }, [props.shows, props.showMetaById, showId]);
  const selected = shows.find((s) => s.id === showId) ?? null;
  const selectedLabel = selected ? showTagLabel(selected.name, selected.performanceDate) : null;
  const chipLabel = scope === "show" ? (selectedLabel ?? `${SHOW_NOTES}・未選場次`) : scope === "category" && category ? category : OTHER_NOTES;

  /** 點左下角分類 icon／chip：先讓輸入框失焦（手機鍵盤收起），置中的分類視窗才不會被鍵盤擠偏或蓋住。 */
  const openCategory = () => {
    const a = document.activeElement;
    if (a instanceof HTMLElement && (a === titleRef.current || a === taRef.current)) a.blur();
    setCatOpen(true);
  };

  const chooseScope = (next: Exclude<NoteScope, "category">) => {
    const nextShow = next === "show" ? showId : null;
    setScope(next);
    setShowId(nextShow);
    setCategory(null);
    commit({ scope: next, showId: nextShow, category: null });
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

  const parts = useMemo(() => noteDetailParts(text), [text]);
  const len = [...text].length;
  const statusText = status === "error" && message ? message : STATUS_TEXT[status];
  const edited = note ? note.updatedAt !== note.createdAt : false;
  const editedText = note ? (edited ? `已編輯 ${formatTaipeiDateTime(note.updatedAt)}` : `建立 ${formatTaipeiDateTime(note.createdAt)}`) : "";
  const dialogLabel = props.mode === "new" ? "新增筆記" : props.mode === "archived" ? `已封存的筆記：${parts.title}` : `筆記：${parts.title}`;
  const canArchive = !readOnly && !!id;

  return (
    <div className="keep-backdrop" data-backdrop onClick={props.onClose} ref={backRef}>
      <div
        className="keep-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={dialogLabel}
        data-mode={editing ? "edit" : "read"}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
            e.preventDefault();
            props.onClose();
          }
        }}
        ref={ref}
      >
        <header className="keep-top">
          <button type="button" className="keep-icon" onClick={props.onClose} aria-label="返回（內容已自動儲存）" title="返回（Esc）">
            <IconArrowLeft />
          </button>
          <span className="keep-top-space" />
          {saver ? (
            <span className={`keep-status nform-status s-${status}`} role="status" aria-live="polite" data-status={status}>
              {status === "saving" || status === "pending" ? <span className="notes-spinner" aria-hidden="true" /> : status === "saved" ? <IconCheck /> : null}
              {statusText}
            </span>
          ) : null}
          {props.mode === "archived" ? (
            <button type="button" className="keep-icon keep-icon-box" onClick={props.onRestore} aria-label="還原筆記" title="還原筆記" data-autofocus>
              <IconRestore />
            </button>
          ) : canArchive ? (
            <button type="button" className="keep-icon keep-icon-box" onClick={props.onArchive} aria-label="封存筆記" title="封存筆記">
              <IconArchive />
            </button>
          ) : null}
        </header>

        {props.restored || status === "conflict" ? (
          <div className="keep-notices">
            {props.restored ? <div className="notice nform-restored" role="status">已還原未儲存的內容</div> : null}
            {status === "conflict" ? (
              <div className="notice nform-conflict" role="alert">
                <p className="nform-conflict-lead">這則筆記剛在別處（另一個分頁、裝置或其他人）被修改，你在這裡打的內容還在、沒有存上去。請選要留哪個版本：</p>
                {saver?.conflictVersion ? (
                  <div className="nform-conflict-other">
                    <div className="nform-conflict-label">別處存的版本</div>
                    <pre className="nform-conflict-text">{saver.conflictVersion.text}</pre>
                  </div>
                ) : null}
                <div className="nform-conflict-actions">
                  {saver?.conflictVersion ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const t = saver.acceptServerVersion();
                        if (t !== null) setText(t);
                      }}
                    >
                      改用別處的版本
                    </button>
                  ) : null}
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => void saver?.forceSave()}>用我這裡的內容覆蓋</button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="keep-scroll" ref={scrollRef} onClick={onContentClick}>
          {editing ? (
            <>
              <textarea
                ref={titleRef}
                className="keep-title-input"
                name="title"
                rows={1}
                aria-label="標題（筆記第一行）"
                maxLength={Math.max(0, NOTE_MAX_LENGTH - bodyText.length - (bodyText ? 1 : 0))}
                data-autofocus
                value={titleText}
                onChange={(e) => setAll(joinText(e.target.value.replace(/\r?\n/g, " "), bodyText))}
                onKeyDown={(e) => {
                  // Enter：跳到內文開頭（跟 Keep 一樣，標題只有一行）
                  if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    taRef.current?.focus({ preventScroll: true });
                    taRef.current?.setSelectionRange(0, 0);
                    keepCaretVisible();
                  }
                }}
                onInput={() => window.requestAnimationFrame(keepCaretVisible)}
                placeholder="標題"
              />
              <textarea
                ref={taRef}
                className="keep-text"
                name="text"
                aria-label="內文（可用 Markdown）"
                maxLength={Math.max(0, NOTE_MAX_LENGTH - titleText.length - 1)}
                value={bodyText}
                onChange={(e) => setAll(joinText(titleText, e.target.value))}
                onKeyDown={(e) => {
                  // 內文最前面按 Backspace：回到標題最後面
                  const el = e.currentTarget;
                  if (e.key === "Backspace" && el.selectionStart === 0 && el.selectionEnd === 0 && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    const t = titleRef.current;
                    t?.focus({ preventScroll: true });
                    t?.setSelectionRange(t.value.length, t.value.length);
                  }
                }}
                onInput={() => window.requestAnimationFrame(keepCaretVisible)}
                placeholder="寫下重點、營運備忘或段子靈感…"
              />
            </>
          ) : (
            <div
              ref={readRef}
              className={`keep-read${readOnly ? " readonly" : ""}`}
              tabIndex={0}
              data-autofocus={props.mode === "archived" ? undefined : ""}
              aria-describedby={readOnly ? undefined : "keep-read-hint"}
              onKeyDown={(e) => {
                if (readOnly || e.target !== e.currentTarget) return;
                if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  startEdit(text.length, null);
                }
              }}
            >
              {text.trim() ? (
                <>
                  <h2 className="keep-title">{parts.title}</h2>
                  {parts.body ? (
                    <div className="keep-body">
                      <RichText text={parts.body} />
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="keep-empty">點這裡開始寫…</p>
              )}
              {readOnly ? null : (
                <span id="keep-read-hint" className="visually-hidden">點內文或按 Enter 開始編輯</span>
              )}
            </div>
          )}
        </div>

        <footer className="keep-bar" role="toolbar" aria-label="筆記工具">
          <button
            type="button"
            className="keep-icon"
            onClick={openCategory}
            disabled={readOnly}
            aria-label={readOnly ? `分類：${chipLabel}（已封存，不能改）` : `分類：${chipLabel}（點了選分類或場次）`}
            aria-haspopup="dialog"
            title={readOnly ? "已封存的筆記不能改分類" : "分類／演出場次"}
            data-keep="category"
          >
            <IconLabel />
          </button>
          <button
            type="button"
            className={`keep-chip${scope === "show" && !showId ? " missing" : ""}`}
            onClick={openCategory}
            disabled={readOnly}
            tabIndex={-1}
            aria-hidden="true"
            title={chipLabel}
          >
            {chipLabel}
          </button>
          <span className="keep-edited" title={note && edited ? `建立 ${formatTaipeiDateTime(note.createdAt)}` : undefined}>{editedText}</span>
          {len > 3500 ? <em className={`keep-count nform-count${len >= NOTE_MAX_LENGTH ? " full" : ""}`}>{len.toLocaleString()}／{NOTE_MAX_LENGTH.toLocaleString()}</em> : null}
          <div className="keep-more">
            <button
              type="button"
              className="keep-icon"
              onClick={() => setMoreOpen((v) => !v)}
              aria-label="更多"
              title="更多"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
            >
              <IconMore />
            </button>
            {moreOpen ? (
              <>
                <button type="button" className="keep-menu-scrim" tabIndex={-1} aria-hidden="true" onClick={() => setMoreOpen(false)} />
                <div className="keep-menu" role="menu" aria-label="更多">
                  <p className="keep-menu-meta">
                    {note ? (
                      <>
                        <span>{note.author}・建立 {formatTaipeiDateTime(note.createdAt)}</span>
                        {edited ? <span>上次編輯 {formatTaipeiDateTime(note.updatedAt)}</span> : null}
                        {note.viaLine ? <span>來自 LINE</span> : null}
                      </>
                    ) : (
                      <span>新筆記・打字就會自動儲存</span>
                    )}
                  </p>
                  {readOnly ? (
                    <button type="button" role="menuitem" onClick={props.onRestore}>
                      <IconRestore />
                      <span>還原筆記</span>
                    </button>
                  ) : editing ? (
                    <button type="button" role="menuitem" onClick={stopEdit}>
                      <IconCheck />
                      <span>完成編輯（回到閱讀）</span>
                    </button>
                  ) : (
                    <button type="button" role="menuitem" onClick={() => startEdit(text.length, null)}>
                      <IconEdit />
                      <span>編輯</span>
                    </button>
                  )}
                  {canArchive ? (
                    <button type="button" role="menuitem" className="danger" onClick={props.onArchive}>
                      <IconArchive />
                      <span>封存這則筆記</span>
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
        </footer>
      </div>

      {catOpen
        ? createPortal(
            <div onClick={(e) => e.stopPropagation()}>
              <NoteCategoryDrawer
                mode={props.mode === "new" ? "new" : "edit"}
                scope={scope}
                showId={showId}
                category={category}
                categories={props.categories}
                shows={shows}
                today={props.today}
                yearsOpen={yearsOpen}
                onChooseScope={chooseScope}
                onChooseCategory={chooseCategory}
                onChooseShow={chooseShow}
                onAddCategory={props.onAddCategory}
                onOpenOtherYears={() => setYearsOpen(true)}
                onClose={() => setCatOpen(false)}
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
                renderRow={(s) => (
                  <ShowRadioRow
                    key={s.id}
                    show={s}
                    on={showId === s.id}
                    onPick={() => {
                      chooseShow(s.id);
                      setYearsOpen(false);
                      setCatOpen(false);
                    }}
                  />
                )}
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function ShowRadioRow(props: { show: ShowOption; on: boolean; fullDate?: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={props.on} className={`nf-row nf-row-show${props.on ? " on" : ""}`} onClick={props.onPick}>
      <NfRowBody on={props.on} label={props.show.name} sub={showRowSub(props.show, props.fullDate)} />
    </button>
  );
}

/**
 * 按「＋」新增筆記時先選分類（畫面置中）：選分類就直接開筆記畫面；選「演出筆記」先展開場次，選好一場才開；
 * 「＋ 新增分類」建好就用新分類開；Esc／點遮罩／× 取消，不建任何筆記。
 */
function NewNoteCategoryPicker(props: {
  initial: { scope: NoteScope; showId: string | null; category: string | null };
  categories: string[];
  shows: ShowOption[];
  today: string;
  onAddCategory: (name: string) => Promise<AddCategoryResult>;
  onPick: (pick: { scope: NoteScope; showId: string | null; category: string | null }) => void;
  onCancel: () => void;
}) {
  const [scope, setScope] = useState<NoteScope>(props.initial.scope);
  const [yearsOpen, setYearsOpen] = useState(false);
  const showId = scope === "show" ? props.initial.showId : null;
  const category = scope === "category" ? props.initial.category : null;
  const pickShow = (id: string) => props.onPick({ scope: "show", showId: id, category: null });
  return (
    <>
      {createPortal(
        <div>
          <NoteCategoryDrawer
            mode="pick"
            scope={scope}
            showId={showId}
            category={category}
            categories={props.categories}
            shows={props.shows}
            today={props.today}
            yearsOpen={yearsOpen}
            onChooseScope={(next) => {
              if (next === "show") setScope("show");
              else props.onPick({ scope: next, showId: null, category: null });
            }}
            onChooseCategory={(name) => props.onPick({ scope: "category", showId: null, category: name })}
            onChooseShow={pickShow}
            onAddCategory={props.onAddCategory}
            onOpenOtherYears={() => setYearsOpen(true)}
            onClose={props.onCancel}
          />
        </div>,
        document.body,
      )}
      {yearsOpen
        ? createPortal(
            <div>
              <OtherYearsModal
                shows={props.shows}
                today={props.today}
                selectedShow={showId}
                onBack={() => setYearsOpen(false)}
                renderRow={(s) => <ShowRadioRow key={s.id} show={s} on={showId === s.id} onPick={() => pickShow(s.id)} />}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * 分類視窗（手機、桌機一律畫面置中）：筆記畫面左下角分類 icon 點開（mode new／edit），或按「＋」新增時先選分類（mode pick）。
 * 演出筆記（展開今年場次＋「其他年份…」彈窗）、看笑營運、所有自訂分類、未分類筆記、「＋ 新增分類」。
 * 選了立刻套用並自動儲存：選分類就關閉；選演出筆記先展開場次，選好一場才關閉。
 */
function NoteCategoryDrawer(props: {
  mode: "new" | "edit" | "pick";
  scope: NoteScope;
  showId: string | null;
  category: string | null;
  categories: string[];
  shows: ShowOption[];
  today: string;
  yearsOpen: boolean;
  onChooseScope: (s: Exclude<NoteScope, "category">) => void;
  onChooseCategory: (name: string) => void;
  onChooseShow: (id: string) => void;
  onAddCategory: (name: string) => Promise<AddCategoryResult>;
  onOpenOtherYears: () => void;
  onClose: () => void;
}) {
  useEscapeClose(!props.yearsOpen, props.onClose);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const { scope, showId, category } = props;
  const noShow = scope === "show" && !showId;
  // 目前這則的分類若不在清單（例如剛被別人新增、頁面還沒重新整理），也補進來
  const categoryList = category && !props.categories.includes(category) ? [...props.categories, category] : props.categories;
  const selectedLabel = (() => {
    const s = props.shows.find((x) => x.id === showId);
    return s ? showTagLabel(s.name, s.performanceDate) : null;
  })();

  /** 「＋ 新增分類」：新增成功（或同名已存在）就直接套用到這則筆記並關閉。 */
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
      props.onChooseCategory(out.name);
      setAdding(false);
      setNewName("");
      props.onClose();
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
        data-autofocus={on ? "" : undefined}
        onClick={() => {
          props.onChooseScope(value);
          if (value !== "show") props.onClose();
        }}
        data-scope={value}
      >
        <NfRowBody on={on} label={label} extra={extra} />
      </button>
    );
  };

  return (
    <>
      <div className="keep-cat-backdrop" data-backdrop onClick={props.onClose} aria-hidden="true" />
      <div className="keep-cat" data-mode={props.mode} role="dialog" aria-modal="true" aria-labelledby="keep-cat-title" ref={ref}>
        <div className="nf-head">
          <h2 id="keep-cat-title">{props.mode === "pick" ? "新增筆記到哪個分類？" : "分類"}</h2>
          <button type="button" className="icon-btn nf-close" onClick={props.onClose} aria-label={props.mode === "pick" ? "取消新增" : "關閉分類"}><IconClose /></button>
        </div>
        <div className="nf-list nform-list" role="radiogroup" aria-labelledby="keep-cat-title">
          {scopeRow("show", SHOW_NOTES, scope === "show" ? <em className={`nform-picked${selectedLabel ? "" : " missing"}`}>{selectedLabel ?? "請選一場"}</em> : null)}
          {scope === "show" ? (
            <div className={`nform-shows-wrap${noShow ? " missing" : ""}`}>
              <ShowPickerList
                id="keep-cat-shows"
                className="nform-shows"
                shows={props.shows}
                today={props.today}
                selectedShow={showId}
                onOpenOtherYears={props.onOpenOtherYears}
                emptyText="目前沒有可以掛的演出"
                renderRow={(s, fullDate) => (
                  <ShowRadioRow
                    key={s.id}
                    show={s}
                    fullDate={fullDate}
                    on={showId === s.id}
                    onPick={() => {
                      props.onChooseShow(s.id);
                      props.onClose();
                    }}
                  />
                )}
              />
            </div>
          ) : null}
          {noShow ? (
            <p className="nform-hint" role="status">
              {props.mode === "pick"
                ? "選一場演出，就用這場開新筆記"
                : props.mode === "new"
                  ? `還沒選場次：先存成「${OTHER_NOTES}」，選了場次會自動改過去`
                  : "還沒選場次：分類先維持原本的，選了場次才會改"}
            </p>
          ) : null}
          {categoryList.map((c) => {
            const on = scope === "category" && category === c;
            return (
              <button
                key={`cat:${c}`}
                type="button"
                role="radio"
                aria-checked={on}
                className={`nf-row${on ? " on" : ""}`}
                data-autofocus={on ? "" : undefined}
                onClick={() => {
                  props.onChooseCategory(c);
                  props.onClose();
                }}
                data-scope="category"
                data-category={c}
              >
                <NfRowBody on={on} label={c} />
              </button>
            );
          })}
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
    </>
  );
}
