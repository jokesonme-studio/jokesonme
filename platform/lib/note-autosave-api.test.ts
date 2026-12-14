// 最後更新：2026-12-14 16:25（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：新增：/api/notes/autosave 處理邏輯的測試（帳號比對 401、權限 403、同站檢查、Content-Type、輸入錯誤 400、結果對應 404／409、500 不透出資料庫錯誤）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTOSAVE_MESSAGES, handleAutosave, isJsonContentType, isSameSiteRequest, type AutosaveApiDeps } from "./note-autosave-api.ts";
import type { SessionUser } from "./auth/access.ts";
import type { AutosaveInput, AutosaveOutcome } from "./ideas.ts";

const ME: SessionUser = { id: "U_me", role: "member", status: "approved" };
const OK: AutosaveOutcome = { ok: true, id: "n1", updatedAt: "t1", createdAt: "t0", created: true, showId: null, category: null };

function deps(o: { user?: SessionUser | null; out?: AutosaveOutcome | (() => never) } = {}) {
  const calls: { actor: string; userId: string; input: AutosaveInput }[] = [];
  let revalidated = 0;
  const errors: unknown[] = [];
  const d: AutosaveApiDeps = {
    getUser: async () => (o.user === undefined ? ME : o.user),
    save: async (actor, userId, input) => {
      calls.push({ actor, userId, input });
      const out = o.out ?? OK;
      return typeof out === "function" ? out() : out;
    },
    revalidate: () => {
      revalidated += 1;
    },
    logError: (e) => errors.push(e),
  };
  return { d, calls, errors, revalidated: () => revalidated };
}

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://jk.example/api/notes/autosave", {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", host: "jk.example", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const body = (o: Record<string, unknown> = {}) => ({ userId: "U_me", id: null, newId: "n1", text: "內容", setScope: true, showId: null, category: null, baseUpdatedAt: null, force: false, ...o });
const read = async (r: Response) => ({ status: r.status, json: (await r.json()) as Record<string, unknown> });

test("正常：用登入者身分存，回 200 並 revalidate", async () => {
  const h = deps();
  const r = await read(await handleAutosave(req(body()), h.d));
  assert.equal(r.status, 200);
  assert.equal(r.json.id, "n1");
  assert.equal(h.calls[0].actor, "user:U_me");
  assert.equal(h.calls[0].userId, "U_me");
  assert.equal(h.revalidated(), 1);
});

test("帳號換了：userId 不符或缺少 → 401「登入的帳號換了」，不寫入", async () => {
  for (const b of [body({ userId: "U_other" }), body({ userId: undefined }), body({ userId: 123 })]) {
    const h = deps();
    const r = await read(await handleAutosave(req(b), h.d));
    assert.equal(r.status, 401);
    assert.equal(r.json.error, AUTOSAVE_MESSAGES.accountChanged);
    assert.match(String(r.json.error), /登入的帳號換了，請重新整理/);
    assert.equal(h.calls.length, 0);
  }
});

test("沒登入 401；財務夥伴、待核准、已停用 403「你沒有筆記頁的權限」", async () => {
  {
    const h = deps({ user: null });
    const r = await read(await handleAutosave(req(body()), h.d));
    assert.equal(r.status, 401);
    assert.equal(r.json.error, AUTOSAVE_MESSAGES.signedOut);
  }
  for (const user of [
    { id: "U_me", role: "finance_partner", status: "approved" },
    { id: "U_me", role: null, status: "pending" },
    { id: "U_me", role: "member", status: "revoked" },
  ] as SessionUser[]) {
    const h = deps({ user });
    const r = await read(await handleAutosave(req(body()), h.d));
    assert.equal(r.status, 403, JSON.stringify(user));
    assert.equal(r.json.error, "你沒有筆記頁的權限");
    assert.equal(h.calls.length, 0);
  }
});

test("同站檢查：Sec-Fetch-Site 跨站 403；沒有這個標頭時比對 Origin 與 host", () => {
  const mk = (h: Record<string, string>) => new Request("https://jk.example/api/notes/autosave", { method: "POST", headers: h });
  assert.equal(isSameSiteRequest(mk({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(isSameSiteRequest(mk({ "sec-fetch-site": "none" })), true);
  assert.equal(isSameSiteRequest(mk({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(isSameSiteRequest(mk({ "sec-fetch-site": "same-site" })), false);
  assert.equal(isSameSiteRequest(mk({ host: "jk.example", origin: "https://jk.example" })), true);
  assert.equal(isSameSiteRequest(mk({ host: "jk.example", origin: "https://evil.example" })), false);
  assert.equal(isSameSiteRequest(mk({ host: "jk.example", origin: "null" })), false);
  assert.equal(isSameSiteRequest(mk({ host: "127.0.0.1:3014", "x-forwarded-host": "preview.example:3004", origin: "http://preview.example:3004" })), true);
  assert.equal(isSameSiteRequest(mk({ host: "jk.example" })), true);
});

test("跨站請求 403、Content-Type 不是 application/json 415（含 text/plain; x=application/json）", async () => {
  {
    const h = deps();
    const r = await handleAutosave(req(body(), { "sec-fetch-site": "cross-site" }), h.d);
    assert.equal(r.status, 403);
  }
  for (const ct of ["text/plain; x=application/json", "text/plain", "application/jsonx", ""]) {
    const h = deps();
    const r = await handleAutosave(req(body(), { "content-type": ct }), h.d);
    assert.equal(r.status, 415, ct);
  }
  assert.equal(isJsonContentType("Application/JSON; charset=utf-8"), true);
  assert.equal(isJsonContentType(null), false);
});

test("輸入錯誤 400：壞 JSON、空內容、分類名稱不對、演出和分類同時帶", async () => {
  const cases: [unknown, RegExp][] = [
    ["{壞掉", /格式不對/],
    [[1, 2], /格式不對/],
    [body({ text: "   " }), /請填寫筆記內容/],
    [body({ category: "演出筆記" }), /分類名稱不對/],
    [body({ category: 5 }), /分類名稱不對/],
    [body({ showId: "s1", category: "看笑營運" }), /演出筆記不能同時指定分類/],
  ];
  for (const [b, re] of cases) {
    const h = deps();
    const r = await read(await handleAutosave(req(b), h.d));
    assert.equal(r.status, 400, JSON.stringify(b));
    assert.match(String(r.json.error), re);
    assert.equal(h.calls.length, 0);
  }
});

test("save 的結果：invalid→400（例如找不到這場演出）、gone→404（已封存另有說明）、conflict→409", async () => {
  const run = async (out: AutosaveOutcome) => {
    const h = deps({ out });
    const r = await read(await handleAutosave(req(body({ showId: "s1" })), h.d));
    return { ...r, revalidated: h.revalidated() };
  };
  const inv = await run({ ok: false, kind: "invalid", error: "找不到這場演出" });
  assert.deepEqual([inv.status, inv.json.error, inv.revalidated], [400, "找不到這場演出", 0]);
  const gone = await run({ ok: false, kind: "gone", archived: false });
  assert.deepEqual([gone.status, gone.json.error], [404, AUTOSAVE_MESSAGES.gone]);
  const arch = await run({ ok: false, kind: "gone", archived: true });
  assert.deepEqual([arch.status, arch.json.error], [404, AUTOSAVE_MESSAGES.archived]);
  const conf = await run({ ok: false, kind: "conflict", current: { text: "別處", updatedAt: "t9" } });
  assert.equal(conf.status, 409);
  assert.deepEqual(conf.json.current, { text: "別處", updatedAt: "t9" });
});

test("自訂分類照樣傳給 save；setScope=false 時 showId 和分類不算衝突", async () => {
  {
    const h = deps();
    await handleAutosave(req(body({ category: "募資" })), h.d);
    assert.equal(h.calls[0].input.category, "募資");
  }
  {
    const h = deps();
    const r = await handleAutosave(req(body({ setScope: false, showId: "s1", category: "看笑營運" })), h.d);
    assert.equal(r.status, 200);
  }
});

test("500：只寫 log，回固定的友善訊息，不透出資料庫錯誤字串", async () => {
  const h = deps({
    out: () => {
      throw new Error("insert idea: duplicate key value violates unique constraint secret_detail");
    },
  });
  const r = await read(await handleAutosave(req(body()), h.d));
  assert.equal(r.status, 500);
  assert.equal(r.json.error, AUTOSAVE_MESSAGES.server);
  assert.doesNotMatch(JSON.stringify(r.json), /secret_detail|duplicate/);
  assert.equal(h.errors.length, 1);
});
