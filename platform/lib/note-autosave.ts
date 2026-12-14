// 最後更新：2026-12-15 07:25（台北時間）
// 誰幫忙的：Cub／Claude Code（Claude Opus 5.5）
// 修改摘要：審查補修：衝突時記下別處的版本（conflictVersion），新增 acceptServerVersion 讓使用者改用別處的版本；伺服器上已是這次要存的內容（回應沒收到）時不算衝突，換新的 updated_at 自動再送。審查補修：每個請求帶上開表單時的登入者 userId（另一個分頁換帳號後，背景重試會被伺服器以 401 擋下、停止重試、草稿留著）；分類改成可以是看笑營運或自訂分類（scope=category＋category 名稱，舊草稿 ops 照樣還原）。第八輪新增：筆記「打到哪裡、存到哪裡」自動儲存的核心（停頓後存、關閉立刻存、一次只送一個請求、失敗自動重試、localStorage 草稿、兩個分頁同時改的衝突偵測）；新增時先在瀏覽器產生筆記 id（newId），關分頁時送出的建立請求或還原草稿重送都不會建出第二則。
//
// 純邏輯，不碰 React 與資料庫；送出方式（fetch）、儲存空間（localStorage）與計時器都由呼叫端注入，方便單元測試。
// 規則：
// - 新增：第一次有非空內容才建立；之後同一則一律用 id 更新（建立的請求還在送時，後續變更排隊等它回來，不會建出兩則）。
//   新增的 id 在瀏覽器先產生（newId）並寫進草稿：關分頁時用 keepalive 送出的建立請求就算回應收不到，下次還原草稿重送也只會更新同一則。
// - 一次只會有一個請求在路上；回來後若內容又變了才再送下一個（快速連續輸入、關閉時剛好在存都不會亂序覆蓋）。
// - 每次變更先寫 localStorage 草稿；伺服器確認存到最新內容才刪草稿。下次打開若還有草稿，就是沒存成功的內容。
// - 更新時帶上次看到的 updated_at；伺服器發現別處（另一個分頁）改過就回衝突，不會默默蓋掉，改成讓使用者決定。
// - 每個請求帶開表單時的登入者 userId：同一台裝置在別的分頁換了帳號，伺服器回 401（invalid），不會用新帳號的身分寫入。
import type { ExtraNoteCategory } from "./note-filter.ts";

/** show＝演出筆記；category＝看笑營運或自訂分類（名稱在 category）；other＝未分類筆記。 */
export type NoteScope = "show" | "category" | "other";

/** 表單目前的內容（含畫面上的分類選擇；演出筆記但還沒選場次時 showId 是 null；scope=category 時 category 是分類名稱）。 */
export type NoteDraftValue = { text: string; scope: NoteScope; showId: string | null; category?: string | null };

export type SaveRequest = {
  /** 開表單時的登入者；伺服器比對目前登入的帳號，不同就回 401。 */
  userId: string;
  id: string | null;
  /** 還沒建立過時，瀏覽器先產生的筆記 id（伺服器用它建立；已存在就當更新，重送不會重複建立）。 */
  newId: string | null;
  text: string;
  /** false＝不動分類（編輯時選了演出筆記但還沒挑場次，先保留原本的分類）。 */
  setScope: boolean;
  showId: string | null;
  category: ExtraNoteCategory | null;
  baseUpdatedAt: string | null;
  force: boolean;
};

export type SaveResult =
  | { ok: true; id: string; updatedAt: string; createdAt: string; created: boolean }
  | { ok: false; kind: "conflict"; message?: string; current?: ServerVersion }
  | { ok: false; kind: "offline" | "server" | "invalid" | "gone"; message?: string };

/** 衝突時伺服器上的那一版（別處剛存的內容）。 */
export type ServerVersion = { text: string; updatedAt: string };

export type SaverStatus =
  | "idle" // 還沒有內容（新增）或剛打開沒改過
  | "pending" // 有變更，等停頓後送出
  | "saving"
  | "saved"
  | "offline" // 連不上，稍後自動重試
  | "retrying" // 伺服器錯誤，稍後自動重試
  | "conflict" // 別處改過這則
  | "error" // 不會自動重試的錯誤（例如內容太長、登入過期）
  | "empty"; // 編輯時內容清空：不存（資料庫不收空筆記）

export type StoredDraft = {
  v: 1;
  tab: string;
  at: number;
  id: string | null;
  newId: string | null;
  base: string | null;
  text: string;
  scope: NoteScope;
  showId: string | null;
  category?: string | null;
};

export type SaverStorage = { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void };

export type SaverDeps = {
  send: (req: SaveRequest, opts: { keepalive: boolean }) => Promise<SaveResult>;
  storage: SaverStorage | null;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  now: () => number;
  debounceMs?: number;
  retryDelays?: number[];
};

export type SaverInit = {
  draftKey: string;
  tab: string;
  /** 開表單時的登入者 id（每個請求都會帶上）。 */
  userId: string;
  /** 新增流程（第一次存＝建立；演出筆記沒選場次時存成未分類筆記）。 */
  isNew: boolean;
  id: string | null;
  /** 新增用：瀏覽器先產生的筆記 id（uuid）。 */
  newId?: string | null;
  baseUpdatedAt: string | null;
  /** 伺服器目前的內容（編輯＝原筆記；新增＝null）。 */
  serverValue: NoteDraftValue | null;
  /** 表單一開始的內容（可能是還原的草稿）。 */
  value: NoteDraftValue;
  onSaved?: (res: Extract<SaveResult, { ok: true }>, value: NoteDraftValue, req: SaveRequest) => void;
};

export const DEFAULT_DEBOUNCE_MS = 900;
export const DEFAULT_RETRY_DELAYS = [1500, 3000, 6000, 12000, 20000, 30000];
/** 別的分頁的草稿超過這麼久沒動，才當成「沒存成功、可以還原」（避免搶走另一個分頁正在打的內容）。 */
export const DRAFT_STALE_MS = 8000;

const OPS: ExtraNoteCategory = "看笑營運";

/** 把表單內容換成要送給伺服器的欄位。 */
export function toSaveFields(value: NoteDraftValue, isNew: boolean): Pick<SaveRequest, "text" | "setScope" | "showId" | "category"> {
  const text = value.text.trim();
  if (value.scope === "show") {
    if (value.showId) return { text, setScope: true, showId: value.showId, category: null };
    // 演出筆記但還沒選場次：新增先存成未分類筆記（不丟字）；編輯先保留原本的分類
    return isNew ? { text, setScope: true, showId: null, category: null } : { text, setScope: false, showId: null, category: null };
  }
  return { text, setScope: true, showId: null, category: value.scope === "category" ? (value.category?.trim() || null) : null };
}

function sameFields(a: ReturnType<typeof toSaveFields>, b: ReturnType<typeof toSaveFields> | null): boolean {
  if (!b) return false;
  if (a.text !== b.text) return false;
  if (!a.setScope) return true;
  return b.setScope && a.showId === b.showId && a.category === b.category;
}

export function parseDraft(raw: string | null): StoredDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<StoredDraft>;
    if (d?.v !== 1 || typeof d.text !== "string" || typeof d.tab !== "string" || typeof d.at !== "number") return null;
    // 舊草稿（scope=ops）＝看笑營運
    const legacyScope = (d as { scope?: unknown }).scope;
    const category = legacyScope === "ops" ? OPS : typeof d.category === "string" && d.category.trim() ? d.category : null;
    const scope: NoteScope = legacyScope === "show" ? "show" : (legacyScope === "category" || legacyScope === "ops") && category ? "category" : "other";
    return {
      v: 1, tab: d.tab, at: d.at, id: typeof d.id === "string" ? d.id : null, newId: typeof d.newId === "string" ? d.newId : null,
      base: typeof d.base === "string" ? d.base : null,
      text: d.text, scope, showId: typeof d.showId === "string" ? d.showId : null, category: scope === "category" ? category : null,
    };
  } catch {
    return null;
  }
}

/** 草稿能不能還原：自己分頁留下的，或別的分頁超過 DRAFT_STALE_MS 沒動（那邊多半已關掉或斷線）。空白草稿不還原。 */
export function isRestorable(d: StoredDraft | null, tab: string, now: number): d is StoredDraft {
  if (!d || !d.text.trim()) return false;
  return d.tab === tab || now - d.at > DRAFT_STALE_MS;
}

export class NoteSaver {
  status: SaverStatus = "idle";
  message: string | null = null;
  id: string | null;
  /** 這次編輯期間是否成功存過（關閉時決定要不要提示「已新增／已更新」）。 */
  savedOnce = false;
  createdId: string | null = null;
  /** 衝突時別處存的那一版（畫面並排給使用者選）；沒衝突是 null。 */
  conflictVersion: ServerVersion | null = null;
  readonly isNew: boolean;
  readonly draftKey: string;
  readonly newId: string | null;
  readonly userId: string;

  private deps: SaverDeps;
  private tab: string;
  private base: string | null;
  private value: NoteDraftValue;
  private server: ReturnType<typeof toSaveFields> | null;
  private rev = 0;
  private timer: unknown = null;
  private retryTimer: unknown = null;
  private retryIndex = 0;
  private inflight: Promise<void> | null = null;
  private forceNext = false;
  private keepaliveNext = false;
  private listeners = new Set<() => void>();
  private idleWaiters: (() => void)[] = [];
  private onSaved: SaverInit["onSaved"];

  constructor(deps: SaverDeps, init: SaverInit) {
    this.deps = deps;
    this.tab = init.tab;
    this.isNew = init.isNew;
    this.draftKey = init.draftKey;
    this.id = init.id;
    this.newId = init.newId ?? null;
    this.userId = init.userId;
    this.base = init.baseUpdatedAt;
    this.value = init.value;
    this.server = init.serverValue ? toSaveFields(init.serverValue, false) : null;
    this.onSaved = init.onSaved;
    if (!this.isSynced() && this.value.text.trim()) {
      // 一開始就和伺服器不同（還原的草稿）→ 照常排程存
      this.persistDraft();
      this.status = "pending";
      this.schedule();
    }
  }

  get current(): NoteDraftValue {
    return this.value;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** 表單每次變更都呼叫：先寫草稿，停頓 debounceMs 後送出。 */
  update(value: NoteDraftValue): void {
    this.value = value;
    this.rev += 1;
    if (this.status === "error") this.message = null;
    if (this.isSynced()) {
      this.clearDebounce();
      this.removeDraft();
      if (!this.inflight) this.setStatus(this.savedOnce ? "saved" : "idle");
      return;
    }
    this.persistDraft();
    if (this.status === "conflict") return this.emit(); // 衝突時不自動送，等使用者決定
    if (!value.text.trim()) {
      this.clearDebounce();
      if (!this.inflight) this.setStatus(this.id ? "empty" : "idle");
      return;
    }
    if (this.status !== "saving" && this.status !== "offline" && this.status !== "retrying") this.setStatus("pending");
    this.schedule();
  }

  /** 關閉視窗、切分頁、離開頁面時：不等停頓，立刻送出最後的內容。回傳的 promise 在沒有待存內容時結束。 */
  flush(opts: { keepalive?: boolean } = {}): Promise<void> {
    if (opts.keepalive) this.keepaliveNext = true;
    this.clearDebounce();
    if (this.retryTimer !== null) {
      this.deps.clearTimer(this.retryTimer);
      this.retryTimer = null;
    }
    void this.kick();
    return this.whenIdle();
  }

  /** 連線恢復時立刻重試。 */
  retryNow(): void {
    if (this.status === "offline" || this.status === "retrying") void this.flush();
  }

  /** 衝突時使用者選「用這裡的內容覆蓋」。 */
  forceSave(): Promise<void> {
    this.forceNext = true;
    this.conflictVersion = null;
    this.setStatus("pending");
    return this.flush();
  }

  /**
   * 衝突時使用者選「改用別處的版本」：放棄這裡的內容，改成別處存的那版，回傳那版文字（表單要換成它）。
   * 分類維持表單上的選擇：之後照常自動存一次（帶上新的 updated_at，不會再衝突）。
   */
  acceptServerVersion(): string | null {
    const cv = this.conflictVersion;
    if (!cv) return null;
    this.conflictVersion = null;
    this.forceNext = false;
    this.base = cv.updatedAt;
    this.value = { ...this.value, text: cv.text };
    this.server = this.server ? { ...this.server, text: cv.text.trim() } : null;
    this.rev += 1;
    this.message = null;
    if (this.isSynced()) {
      this.removeDraft();
      this.setStatus("saved");
      this.settle();
    } else {
      this.persistDraft();
      this.setStatus("pending");
      this.schedule();
    }
    return cv.text;
  }

  /** 沒有在送、也沒有排程中的變更（或已停在需要使用者處理的狀態）。 */
  isIdle(): boolean {
    return !this.inflight && this.timer === null && (this.isSynced() || this.status === "conflict" || this.status === "error" || this.status === "empty" || (!this.id && !this.value.text.trim()));
  }

  /** 有沒有還沒存到伺服器的內容（草稿還在）。 */
  hasUnsaved(): boolean {
    return !this.isSynced() && !!this.value.text.trim();
  }

  whenIdle(): Promise<void> {
    if (this.isIdle() && this.retryTimer === null) return Promise.resolve();
    if (this.status === "offline" || this.status === "retrying") return Promise.resolve(); // 離線時不卡住關閉，背景繼續重試
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private isSynced(): boolean {
    return sameFields(toSaveFields(this.value, this.isNew), this.server);
  }

  private schedule(): void {
    this.clearDebounce();
    this.timer = this.deps.setTimer(() => {
      this.timer = null;
      void this.kick();
    }, this.deps.debounceMs ?? DEFAULT_DEBOUNCE_MS);
  }

  private clearDebounce(): void {
    if (this.timer !== null) {
      this.deps.clearTimer(this.timer);
      this.timer = null;
    }
  }

  private async kick(): Promise<void> {
    if (this.inflight) return; // 送完會自己再檢查一次
    if (this.status === "conflict" && !this.forceNext) return this.settle();
    const value = this.value;
    const rev = this.rev;
    const fields = toSaveFields(value, this.isNew);
    if (this.isSynced()) {
      this.removeDraft();
      this.setStatus(this.savedOnce ? "saved" : "idle");
      return this.settle();
    }
    if (!fields.text) {
      this.setStatus(this.id ? "empty" : "idle");
      return this.settle();
    }
    const req: SaveRequest = { userId: this.userId, id: this.id, newId: this.id ? null : this.newId, ...fields, baseUpdatedAt: this.base, force: this.forceNext };
    const keepalive = this.keepaliveNext;
    this.keepaliveNext = false;
    this.setStatus("saving");
    let res: SaveResult;
    const p = this.deps.send(req, { keepalive }).catch((): SaveResult => ({ ok: false, kind: "offline" }));
    this.inflight = p.then(() => undefined);
    try {
      res = await p;
    } finally {
      this.inflight = null;
    }
    if (res.ok) {
      this.forceNext = false;
      this.retryIndex = 0;
      if (this.isNew && !this.createdId) this.createdId = res.id;
      this.id = res.id;
      this.base = res.updatedAt;
      this.savedOnce = true;
      this.message = null;
      // 伺服器存到的是這次送出的欄位；分類沒動（setScope=false）時沿用原本的分類
      this.server = fields.setScope || !this.server ? fields : { ...this.server, text: fields.text };
      this.onSaved?.(res, value, req);
      if (this.rev === rev || this.isSynced()) {
        this.removeDraft();
        this.setStatus("saved");
      } else {
        this.persistDraft(); // 草稿補上 id，之後還原時不會再建一則
        this.setStatus("pending");
        if (this.timer === null) void this.kick();
        return;
      }
      return this.settle();
    }
    if (res.kind === "conflict") {
      this.forceNext = false;
      const cur = res.current ?? null;
      // 新增的建立請求其實已經建好（回應沒收到）、之後又被改過：伺服器回的就是這則；改成用 id 更新，覆蓋與改用別處版本才會生效
      if (cur && !this.id && this.newId) this.id = this.newId;
      if (cur && cur.text.trim() === fields.text && this.base !== cur.updatedAt) {
        // 伺服器上已經是這次要存的內容（例如上一個請求其實存成功、只是回應沒收到）：不算衝突，換上新的 updated_at 再送一次
        this.base = cur.updatedAt;
        this.setStatus("pending");
        void this.kick();
        return;
      }
      this.conflictVersion = cur;
      this.message = res.message ?? null;
      this.setStatus("conflict");
      return this.settle();
    }
    if (res.kind === "offline" || res.kind === "server") {
      this.message = res.message ?? null;
      this.setStatus(res.kind === "offline" ? "offline" : "retrying");
      const delays = this.deps.retryDelays ?? DEFAULT_RETRY_DELAYS;
      const delay = delays[Math.min(this.retryIndex, delays.length - 1)];
      this.retryIndex += 1;
      if (this.retryTimer !== null) this.deps.clearTimer(this.retryTimer);
      this.retryTimer = this.deps.setTimer(() => {
        this.retryTimer = null;
        void this.kick();
      }, delay);
      return this.settle();
    }
    // invalid（含 401 登入過期或帳號換了、400 演出／分類不存在）／gone：不自動重試，草稿留著
    this.message = res.message ?? (res.kind === "gone" ? "這則筆記已不存在" : "沒有存成功");
    this.setStatus("error");
    return this.settle();
  }

  private settle(): void {
    if (!this.isIdle() && this.status !== "offline" && this.status !== "retrying") return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const w of waiters) w();
  }

  private persistDraft(): void {
    const s = this.deps.storage;
    if (!s) return;
    const d: StoredDraft = { v: 1, tab: this.tab, at: this.deps.now(), id: this.id, newId: this.newId, base: this.base, ...this.value };
    try {
      s.set(this.draftKey, JSON.stringify(d));
    } catch {
      // 空間滿或被停用：只能靠伺服器
    }
  }

  private removeDraft(): void {
    try {
      this.deps.storage?.remove(this.draftKey);
    } catch {
      // ignore
    }
  }

  private setStatus(s: SaverStatus): void {
    this.status = s;
    this.emit();
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
