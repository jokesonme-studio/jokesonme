// 最後更新：2026-12-15 07:25（台北時間）
// 誰幫忙的：Cub／Claude Code（Claude Opus 5.5）
// 修改摘要：審查補修：衝突記下別處版本、改用別處版本、回應遺失時不誤判衝突、不無限重送。審查補修：每個請求帶 userId、回 401（帳號換了）時停止重試且草稿留著；自訂分類的送出欄位與舊草稿（ops）還原。第八輪新增：自動儲存核心的測試（停頓才送、只建一則、送出中再打字不亂序、關閉立刻存、離線重試、衝突不覆蓋、草稿還原規則、新增 id 先產生且寫進草稿）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { isRestorable, NoteSaver, parseDraft, toSaveFields, type NoteDraftValue, type SaveRequest, type SaveResult, type SaverDeps } from "./note-autosave.ts";

function harness(opts: { fail?: (req: SaveRequest, n: number) => SaveResult | null } = {}) {
  let clock = 0;
  let seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const store = new Map<string, string>();
  const sent: SaveRequest[] = [];
  const pending: { req: SaveRequest; resolve: (r: SaveResult) => void }[] = [];
  let serverUpdated = 0;
  const deps: SaverDeps = {
    send: (req) =>
      new Promise<SaveResult>((resolve) => {
        sent.push(req);
        pending.push({ req, resolve });
      }),
    storage: { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v), remove: (k) => void store.delete(k) },
    setTimer: (fn, ms) => {
      seq += 1;
      timers.set(seq, { at: clock + ms, fn });
      return seq;
    },
    clearTimer: (h) => void timers.delete(h as number),
    now: () => clock,
    debounceMs: 900,
    retryDelays: [1000, 2000],
  };
  const flushMicro = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  return {
    deps, store, sent, pending,
    /** 推進時間並觸發到期的計時器。 */
    async advance(ms: number) {
      clock += ms;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at <= clock && timers.has(id)) {
          timers.delete(id);
          t.fn();
          await flushMicro();
        }
      }
      await flushMicro();
    },
    /** 讓最早送出的請求回應（預設成功）。 */
    async respond(result?: SaveResult) {
      const p = pending.shift();
      assert.ok(p, "沒有在送的請求");
      serverUpdated += 1;
      const n = sent.length;
      const r = result ?? opts.fail?.(p.req, n) ?? { ok: true, id: p.req.id ?? "new-1", updatedAt: `t${serverUpdated}`, createdAt: "t0", created: !p.req.id };
      p.resolve(r);
      await flushMicro();
    },
  };
}

/** ops＝看笑營運（scope=category）；cat:名稱＝自訂分類。 */
const v = (text: string, scope: "show" | "ops" | "other" | `cat:${string}` = "other", showId: string | null = null): NoteDraftValue =>
  scope === "ops"
    ? { text, scope: "category", showId, category: "看笑營運" }
    : scope.startsWith("cat:")
      ? { text, scope: "category", showId, category: scope.slice(4) }
      : { text, scope: scope as "show" | "other", showId };

test("新增：空白不建立；打字停頓 900ms 才送一次（連續輸入只送最後內容）", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
  assert.equal(s.status, "idle", "空白新增一打開不是儲存中");
  s.update(v("   "));
  await h.advance(2000);
  assert.equal(h.sent.length, 0);
  s.update(v("一"));
  await h.advance(500);
  s.update(v("一二"));
  await h.advance(500);
  assert.equal(h.sent.length, 0);
  assert.equal(s.status, "pending");
  await h.advance(500);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].text, "一二");
  assert.equal(h.sent[0].id, null);
  assert.ok(h.store.has("d"), "存成功前草稿要在");
  await h.respond();
  assert.equal(s.status, "saved");
  assert.equal(s.id, "new-1");
  assert.equal(s.createdId, "new-1");
  assert.equal(h.store.has("d"), false, "存到最新內容後刪草稿");
});

test("建立的請求還在送時又打字：等它回來再用 id 更新，不會建出兩則；更新帶上次的 updated_at", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("第一版"));
  await h.advance(900);
  assert.equal(h.sent.length, 1);
  s.update(v("第一版加字"));
  void s.flush(); // 送出中按關閉
  await h.advance(0);
  assert.equal(h.sent.length, 1, "同時間只會有一個請求");
  await h.respond();
  assert.equal(h.sent.length, 2);
  assert.equal(h.sent[1].id, "new-1");
  assert.equal(h.sent[1].text, "第一版加字");
  assert.equal(h.sent[1].baseUpdatedAt, "t1");
  await h.respond();
  assert.equal(s.status, "saved");
  assert.equal(h.store.has("d"), false);
});

test("關閉時（flush）不等停頓立刻送，回傳的 promise 在存好後才結束", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("打完就按 Esc"));
  let done = false;
  void s.flush().then(() => (done = true));
  await h.advance(0);
  assert.equal(h.sent.length, 1);
  assert.equal(done, false);
  await h.respond();
  assert.equal(done, true);
});

test("離線：狀態變 offline、草稿保留、依序重試；恢復後存成功並刪草稿", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("斷網時寫的"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "offline" });
  assert.equal(s.status, "offline");
  assert.ok(h.store.has("d"));
  await h.advance(1000);
  assert.equal(h.sent.length, 2);
  await h.respond({ ok: false, kind: "server", message: "500" });
  assert.equal(s.status, "retrying");
  await h.advance(2000);
  assert.equal(h.sent.length, 3);
  await h.respond();
  assert.equal(s.status, "saved");
  assert.equal(h.store.has("d"), false);
  assert.equal(h.sent.filter((r) => r.id === null).length, 3, "建立失敗的重試仍是同一筆建立（沒有成功過就不會有兩則）");
});

test("send 直接丟錯（例如 fetch 斷線）也當離線處理", async () => {
  const h = harness();
  h.deps.send = () => Promise.reject(new TypeError("Failed to fetch"));
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("x"));
  await h.advance(900);
  assert.equal(s.status, "offline");
});

test("衝突（別的分頁改過）：不自動覆蓋，草稿留著；使用者選覆蓋才帶 force 再送", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文"), value: v("原文") });
  assert.equal(s.status, "idle");
  s.update(v("原文改"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "conflict" });
  assert.equal(s.status, "conflict");
  s.update(v("原文改再改"));
  await h.advance(5000);
  assert.equal(h.sent.length, 1, "衝突時不自動送");
  assert.ok(h.store.has("d"));
  void s.forceSave();
  await h.advance(0);
  assert.equal(h.sent.length, 2);
  assert.equal(h.sent[1].force, true);
  assert.equal(h.sent[1].text, "原文改再改");
  await h.respond();
  assert.equal(s.status, "saved");
});

test("編輯：改回原文不用送；清空內容不存（狀態 empty）", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文", "ops"), value: v("原文", "ops") });
  s.update(v("原文改", "ops"));
  s.update(v("原文", "ops"));
  await h.advance(2000);
  assert.equal(h.sent.length, 0);
  assert.equal(h.store.has("d"), false);
  s.update(v("", "ops"));
  await h.advance(2000);
  assert.equal(h.sent.length, 0);
  assert.equal(s.status, "empty");
});

test("分類：演出筆記沒選場次時，新增存成未分類、編輯保留原分類（setScope=false）", () => {
  assert.deepEqual(toSaveFields(v(" a ", "show", null), true), { text: "a", setScope: true, showId: null, category: null });
  assert.deepEqual(toSaveFields(v("a", "show", null), false), { text: "a", setScope: false, showId: null, category: null });
  assert.deepEqual(toSaveFields(v("a", "show", "s1"), false), { text: "a", setScope: true, showId: "s1", category: null });
  assert.deepEqual(toSaveFields(v("a", "ops"), false), { text: "a", setScope: true, showId: null, category: "看笑營運" });
});

test("還原的草稿和伺服器不同：一打開就排程存", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("舊"), value: v("草稿內容") });
  assert.equal(s.status, "pending");
  await h.advance(900);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].text, "草稿內容");
});

test("草稿還原規則：自己分頁的可還原；別的分頁要超過 8 秒沒動；空白不還原；壞資料忽略", () => {
  const d = parseDraft(JSON.stringify({ v: 1, tab: "B", at: 1000, id: null, base: null, text: "內容", scope: "show", showId: "s1" }));
  assert.ok(d);
  assert.equal(isRestorable(d, "A", 5000), false);
  assert.equal(isRestorable(d, "A", 10000), true);
  assert.equal(isRestorable(d, "B", 1001), true);
  assert.equal(isRestorable(parseDraft(JSON.stringify({ v: 1, tab: "B", at: 0, text: "  " })), "A", 99999), false);
  assert.equal(parseDraft("{壞掉"), null);
  assert.equal(parseDraft(null), null);
});

test("新增：瀏覽器先產生的 newId 會帶在建立請求並寫進草稿；建立後改用 id 更新", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, newId: "u-1", baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("關分頁前"));
  assert.equal(parseDraft(h.store.get("d") ?? null)?.newId, "u-1");
  await h.advance(900);
  assert.equal(h.sent[0].newId, "u-1");
  assert.equal(h.sent[0].id, null);
  await h.respond({ ok: true, id: "u-1", updatedAt: "t1", createdAt: "t1", created: true });
  s.update(v("關分頁前再改"));
  await h.advance(900);
  assert.equal(h.sent[1].id, "u-1");
  assert.equal(h.sent[1].newId, null);
  assert.equal(s.createdId, "u-1");
});

test("每個請求都帶開表單時的登入者 userId", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, newId: "u-1", baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("一"));
  await h.advance(900);
  assert.equal(h.sent[0].userId, "U_me");
  await h.respond();
  s.update(v("一二"));
  await h.advance(900);
  assert.equal(h.sent[1].userId, "U_me");
  assert.equal(h.sent[1].id, "new-1", "建立後改用 id 更新");
});

test("另一個分頁換了帳號：伺服器回 401（invalid）→ 停止重試、不再送出、草稿留著", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_old", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文"), value: v("原文") });
  s.update(v("原文改"));
  await h.advance(900);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].userId, "U_old");
  await h.respond({ ok: false, kind: "invalid", message: "登入的帳號換了，請重新整理" });
  assert.equal(s.status, "error");
  assert.equal(s.message, "登入的帳號換了，請重新整理");
  assert.ok(h.store.has("d"), "草稿要留著");
  assert.equal(JSON.parse(h.store.get("d")!).text, "原文改");
  // 背景不會再重試（連線恢復、等很久都一樣）
  s.retryNow();
  await h.advance(60_000);
  assert.equal(h.sent.length, 1);
  assert.equal(s.hasUnsaved(), true);
  await s.whenIdle(); // 不會卡住關閉
});

test("伺服器回 400（演出或分類不存在）：也是 invalid，不會每 30 秒無限重試", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, newId: "u-2", baseUpdatedAt: null, serverValue: null, value: v("", "show", "s-gone") });
  s.update(v("內容", "show", "s-gone"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "invalid", message: "找不到這場演出" });
  await h.advance(120_000);
  assert.equal(h.sent.length, 1);
  assert.equal(s.status, "error");
  assert.ok(h.store.has("d"));
});

test("自訂分類：送出 category＝分類名稱；舊草稿 scope=ops 還原成看笑營運", () => {
  assert.deepEqual(toSaveFields(v("a", "cat:募資"), true), { text: "a", setScope: true, showId: null, category: "募資" });
  assert.deepEqual(toSaveFields({ text: "a", scope: "category", showId: null, category: null }, true), { text: "a", setScope: true, showId: null, category: null });
  const legacy = parseDraft(JSON.stringify({ v: 1, tab: "A", at: 1, id: null, newId: null, base: null, text: "舊", scope: "ops", showId: null }));
  assert.equal(legacy?.scope, "category");
  assert.equal(legacy?.category, "看笑營運");
  const custom = parseDraft(JSON.stringify({ v: 1, tab: "A", at: 1, id: null, newId: null, base: null, text: "新", scope: "category", showId: null, category: "募資" }));
  assert.equal(custom?.scope, "category");
  assert.equal(custom?.category, "募資");
  const broken = parseDraft(JSON.stringify({ v: 1, tab: "A", at: 1, text: "壞", scope: "category" }));
  assert.equal(broken?.scope, "other");
});

test("衝突：記下別處的版本；選「改用別處的版本」→ 內容換成那版、帶新的 updated_at 再存，不會再衝突", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文"), value: v("原文") });
  s.update(v("我改的"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "conflict", current: { text: "同事改的", updatedAt: "t9" } });
  assert.equal(s.status, "conflict");
  assert.deepEqual(s.conflictVersion, { text: "同事改的", updatedAt: "t9" });
  const t = s.acceptServerVersion();
  assert.equal(t, "同事改的");
  assert.equal(s.conflictVersion, null);
  assert.equal(s.current.text, "同事改的");
  // 分類沒變：跟伺服器一致，不用再寫一次，草稿清掉
  await h.advance(900);
  assert.equal(h.sent.length, 1);
  assert.equal(s.status, "saved");
  assert.ok(!h.store.has("d"));
  // 之後再改，帶的是別處那版的 updated_at，不會再衝突
  s.update(v("同事改的＋我補一句"));
  await h.advance(900);
  assert.equal(h.sent.length, 2);
  assert.equal(h.sent[1].baseUpdatedAt, "t9");
  assert.equal(h.sent[1].force, false);
  await h.respond();
  assert.equal(s.status, "saved");
});

test("衝突但伺服器上已經是這次的內容（上一個回應沒收到）：不跳衝突，換新的 updated_at 自動再送", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文"), value: v("原文") });
  s.update(v("我改的"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "conflict", current: { text: "我改的", updatedAt: "t5" } });
  assert.notEqual(s.status, "conflict");
  assert.equal(h.sent.length, 2);
  assert.equal(h.sent[1].baseUpdatedAt, "t5");
  await h.respond();
  assert.equal(s.status, "saved");
});

test("衝突時伺服器內容一樣、但 updated_at 也沒變：不無限重送，停在衝突", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文"), value: v("原文") });
  s.update(v("我改的"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "conflict", current: { text: "我改的", updatedAt: "t0" } });
  assert.equal(s.status, "conflict");
  assert.equal(h.sent.length, 1);
});

test("新增：建立的回應沒收到、之後回衝突 → 改用 newId 當 id 更新，不會一直卡在衝突", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", userId: "U_me", isNew: true, id: null, newId: "nid-1", baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("第一版"));
  await h.advance(900);
  await h.respond({ ok: false, kind: "conflict", current: { text: "更早的一版", updatedAt: "t3" } });
  assert.equal(s.status, "conflict");
  assert.equal(s.id, "nid-1");
  void s.forceSave();
  await h.advance(0);
  assert.equal(h.sent[1].id, "nid-1");
  assert.equal(h.sent[1].newId, null);
  assert.equal(h.sent[1].force, true);
  await h.respond();
  assert.equal(s.status, "saved");
});
