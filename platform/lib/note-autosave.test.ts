// 最後更新：2026-12-14 10:25（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第八輪新增：自動儲存核心的測試（停頓才送、只建一則、送出中再打字不亂序、關閉立刻存、離線重試、衝突不覆蓋、草稿還原規則、新增 id 先產生且寫進草稿）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { isRestorable, NoteSaver, parseDraft, toSaveFields, type SaveRequest, type SaveResult, type SaverDeps } from "./note-autosave.ts";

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

const v = (text: string, scope: "show" | "ops" | "other" = "other", showId: string | null = null) => ({ text, scope, showId });

test("新增：空白不建立；打字停頓 900ms 才送一次（連續輸入只送最後內容）", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: true, id: null, baseUpdatedAt: null, serverValue: null, value: v("") });
  s.update(v("x"));
  await h.advance(900);
  assert.equal(s.status, "offline");
});

test("衝突（別的分頁改過）：不自動覆蓋，草稿留著；使用者選覆蓋才帶 force 再送", async () => {
  const h = harness();
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文"), value: v("原文") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("原文", "ops"), value: v("原文", "ops") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: false, id: "n1", baseUpdatedAt: "t0", serverValue: v("舊"), value: v("草稿內容") });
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
  const s = new NoteSaver(h.deps, { draftKey: "d", tab: "A", isNew: true, id: null, newId: "u-1", baseUpdatedAt: null, serverValue: null, value: v("") });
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
