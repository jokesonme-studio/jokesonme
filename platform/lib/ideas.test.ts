// 最後更新：2026-12-14 16:20（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：新增：網頁自動儲存 autosaveIdeaWith 的防呆測試（showId 要是演出、分類要存在且和演出互斥、23503／23514 轉 invalid、newId 撞 id 不強制覆蓋、已封存回 gone），與新增自訂分類 createNoteCategoryWith。
import { test } from "node:test";
import assert from "node:assert/strict";
import { autosaveIdeaWith, createNoteCategoryWith, listNoteCategoriesWith, type AutosaveInput, type IdeasClient } from "./ideas.ts";

type Query = { table: string; op: "select" | "insert" | "update"; payload?: unknown; filters: [string, string, unknown][]; columns?: string };
type Result = { data: unknown; error: { code?: string; message: string } | null };

/** 假的 Supabase client：記下每個查詢，交給 handler 決定回什麼。 */
function fakeClient(handler: (q: Query) => Result) {
  const log: Query[] = [];
  const client = {
    from(table: string) {
      const q: Query = { table, op: "select", filters: [] };
      const b: Record<string, unknown> = {};
      const chain = (fn: (...a: unknown[]) => void) => (...a: unknown[]) => {
        fn(...a);
        return b;
      };
      Object.assign(b, {
        select: chain((c) => {
          q.columns = c as string;
        }),
        insert: chain((p) => {
          q.op = "insert";
          q.payload = p;
        }),
        update: chain((p) => {
          q.op = "update";
          q.payload = p;
        }),
        eq: chain((k, v) => q.filters.push(["eq", k as string, v])),
        is: chain((k, v) => q.filters.push(["is", k as string, v])),
        order: chain(() => undefined),
        single: chain(() => undefined),
        maybeSingle: chain(() => undefined),
        returns: chain(() => undefined),
        then(resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) {
          log.push(q);
          try {
            return Promise.resolve(handler(q)).then(resolve, reject);
          } catch (e) {
            return reject(e);
          }
        },
      });
      return b;
    },
  };
  return { client: client as unknown as IdeasClient, log };
}

const SHOW = "11111111-1111-4111-8111-111111111111";
const LEDGER = "22222222-2222-4222-8222-222222222222";
const NOTE = "33333333-3333-4333-8333-333333333333";
const row = (o: Partial<Record<string, unknown>> = {}) => ({
  id: NOTE, text: "內容", author_user_id: "U_me", show_id: null, category: null,
  created_at: "2026-12-14T01:00:00.000001+00:00", updated_at: "2026-12-14T01:00:00.000001+00:00", archived_at: null, line_messages: null, ...o,
});
const input = (o: Partial<AutosaveInput> = {}): AutosaveInput => ({
  id: null, newId: NOTE, text: "內容", setScope: true, showId: null, category: null, baseUpdatedAt: null, force: false, ...o,
});
const ok = (data: unknown): Result => ({ data, error: null });
const filter = (q: Query, k: string) => q.filters.find((f) => f[1] === k)?.[2];

/** 預設世界：SHOW 是演出、LEDGER 是帳本；分類有看笑營運與募資。 */
function world(over: (q: Query) => Result | undefined = () => undefined) {
  return fakeClient((q) => {
    const o = over(q);
    if (o) return o;
    if (q.table === "shows") return ok(filter(q, "id") === SHOW && filter(q, "kind") === "performance" ? { id: SHOW } : null);
    if (q.table === "idea_categories" && q.op === "select") {
      const name = filter(q, "name");
      return ok(name === undefined ? [{ name: "看笑營運" }, { name: "募資" }] : ["看笑營運", "募資"].includes(name as string) ? { name } : null);
    }
    if (q.table === "ideas" && q.op === "insert") return ok(row(q.payload as Record<string, unknown>));
    throw new Error(`unexpected query ${q.table} ${q.op}`);
  });
}

test("新增：用 newId 建立，回傳 created", async () => {
  const { client, log } = world();
  const out = await autosaveIdeaWith(client, "U_me", input());
  assert.equal(out.ok, true);
  assert.equal(out.ok && out.created, true);
  const ins = log.find((q) => q.op === "insert")!;
  assert.deepEqual(ins.payload, { id: NOTE, text: "內容", author_user_id: "U_me", show_id: null, category: null });
});

test("showId 不是演出（不存在或是帳本 ledger）→ invalid「找不到這場演出」，不寫入", async () => {
  for (const showId of [LEDGER, "44444444-4444-4444-8444-444444444444", "not-a-uuid"]) {
    const { client, log } = world();
    const out = await autosaveIdeaWith(client, "U_me", input({ showId }));
    assert.deepEqual(out, { ok: false, kind: "invalid", error: "找不到這場演出" }, showId);
    assert.equal(log.some((q) => q.table === "ideas"), false, "不應寫入");
  }
  const { client } = world();
  const good = await autosaveIdeaWith(client, "U_me", input({ showId: SHOW }));
  assert.equal(good.ok, true);
});

test("分類：存在的自訂分類可以；不存在、保留名、和演出同時帶都是 invalid", async () => {
  {
    const { client, log } = world();
    const out = await autosaveIdeaWith(client, "U_me", input({ category: "募資" }));
    assert.equal(out.ok, true);
    assert.equal((log.find((q) => q.op === "insert")!.payload as { category: string }).category, "募資");
  }
  for (const category of ["沒有這個分類", "演出筆記"]) {
    const { client, log } = world();
    const out = await autosaveIdeaWith(client, "U_me", input({ category }));
    assert.equal(out.ok, false);
    assert.equal(!out.ok && out.kind, "invalid", category);
    assert.equal(log.some((q) => q.table === "ideas"), false);
  }
  const { client } = world();
  const both = await autosaveIdeaWith(client, "U_me", input({ showId: SHOW, category: "看笑營運" }));
  assert.equal(!both.ok && both.kind, "invalid");
});

test("資料庫 23503（外鍵）／23514（check）轉成 invalid，不是 500", async () => {
  {
    const { client } = world((q) => (q.table === "ideas" && q.op === "insert" ? { data: null, error: { code: "23503", message: "violates foreign key constraint \"ideas_show_id_fkey\"" } } : undefined));
    assert.deepEqual(await autosaveIdeaWith(client, "U_me", input({ showId: SHOW })), { ok: false, kind: "invalid", error: "找不到這場演出" });
  }
  {
    const { client } = world((q) => (q.table === "ideas" && q.op === "update" ? { data: null, error: { code: "23503", message: "violates foreign key constraint \"ideas_category_fkey\"" } } : undefined));
    const out = await autosaveIdeaWith(client, "U_me", input({ id: NOTE, newId: null, category: "募資" }));
    assert.equal(!out.ok && out.kind, "invalid");
    assert.match(!out.ok && out.kind === "invalid" ? out.error : "", /分類/);
  }
  {
    const { client } = world((q) => (q.table === "ideas" && q.op === "insert" ? { data: null, error: { code: "23514", message: "check" } } : undefined));
    const out = await autosaveIdeaWith(client, "U_me", input());
    assert.equal(!out.ok && out.kind, "invalid");
  }
  {
    const { client } = world((q) => (q.table === "ideas" && q.op === "insert" ? { data: null, error: { code: "XX000", message: "boom" } } : undefined));
    await assert.rejects(autosaveIdeaWith(client, "U_me", input()), /boom/);
  }
});

const dup = { data: null, error: { code: "23505", message: "duplicate key value" } };

test("newId 撞 id：自己建立、沒封存、建立後沒改過 → 用 created_at 當樂觀鎖更新同一則（不 force）", async () => {
  const { client, log } = world((q) => {
    if (q.table !== "ideas") return undefined;
    if (q.op === "insert") return dup;
    if (q.op === "select") return ok(row());
    if (q.op === "update") return ok([{ id: NOTE, updated_at: "t2", created_at: row().created_at, show_id: null, category: null }]);
    return undefined;
  });
  const out = await autosaveIdeaWith(client, "U_me", input({ text: "重送" }));
  assert.equal(out.ok && out.created, false);
  const upd = log.find((q) => q.op === "update")!;
  assert.equal(filter(upd, "updated_at"), row().created_at, "要比對 updated_at＝created_at");
  assert.equal(filter(upd, "archived_at"), null, "只改沒封存的");
});

test("newId 撞 id：建立後別處改過（updated_at 不等於 created_at）→ conflict，不覆蓋", async () => {
  const edited = row({ text: "別處改過", updated_at: "2026-12-14T02:00:00+00:00" });
  const { client } = world((q) => {
    if (q.table !== "ideas") return undefined;
    if (q.op === "insert") return dup;
    if (q.op === "select") return ok(edited);
    if (q.op === "update") return ok([]); // updated_at 不符，沒有更新到
    return undefined;
  });
  const out = await autosaveIdeaWith(client, "U_me", input({ text: "舊草稿" }));
  assert.deepEqual(out, { ok: false, kind: "conflict", current: { text: "別處改過", updatedAt: "2026-12-14T02:00:00+00:00" } });
});

test("newId 撞到別人的筆記 → conflict；撞到已封存的 → gone，兩者都不寫入", async () => {
  {
    const { client, log } = world((q) => (q.table === "ideas" ? (q.op === "insert" ? dup : ok(row({ author_user_id: "U_other", text: "別人的" }))) : undefined));
    const out = await autosaveIdeaWith(client, "U_me", input());
    assert.equal(!out.ok && out.kind, "conflict");
    assert.equal(log.some((q) => q.op === "update"), false);
  }
  {
    const { client, log } = world((q) => (q.table === "ideas" ? (q.op === "insert" ? dup : ok(row({ archived_at: "2026-12-14T03:00:00Z" }))) : undefined));
    assert.deepEqual(await autosaveIdeaWith(client, "U_me", input()), { ok: false, kind: "gone", archived: true });
    assert.equal(log.some((q) => q.op === "update"), false);
  }
});

test("一般更新：只改沒封存的；查不到但已封存 → gone(archived)；不存在 → gone；還在 → conflict", async () => {
  const run = async (current: unknown) => {
    const { client, log } = world((q) => (q.table === "ideas" ? (q.op === "update" ? ok([]) : ok(current)) : undefined));
    const out = await autosaveIdeaWith(client, "U_me", input({ id: NOTE, newId: null, baseUpdatedAt: "t0" }));
    const upd = log.find((q) => q.op === "update")!;
    assert.equal(filter(upd, "archived_at"), null);
    assert.equal(filter(upd, "updated_at"), "t0");
    return out;
  };
  assert.deepEqual(await run(row({ archived_at: "2026-12-14T03:00:00Z" })), { ok: false, kind: "gone", archived: true });
  assert.deepEqual(await run(null), { ok: false, kind: "gone", archived: false });
  assert.equal(((await run(row({ updated_at: "t9" }))) as { kind: string }).kind, "conflict");
  const { client } = world();
  assert.deepEqual(await autosaveIdeaWith(client, "U_me", input({ id: "bad", newId: null })), { ok: false, kind: "gone", archived: false });
});

test("setScope=false：不檢查也不改分類／演出", async () => {
  const { client, log } = world((q) => (q.table === "ideas" && q.op === "update" ? ok([{ id: NOTE, updated_at: "t1", created_at: "t0", show_id: SHOW, category: null }]) : undefined));
  const out = await autosaveIdeaWith(client, "U_me", input({ id: NOTE, newId: null, setScope: false, showId: LEDGER }));
  assert.equal(out.ok, true);
  assert.deepEqual(log.find((q) => q.op === "update")!.payload, { text: "內容" });
  assert.equal(log.some((q) => q.table === "shows"), false);
});

test("新增自訂分類：名稱 trim 後寫入；同名已存在直接沿用；名稱不合規則不寫入", async () => {
  {
    const { client, log } = fakeClient(() => ok(null));
    assert.deepEqual(await createNoteCategoryWith(client, "user:U_me", "  募資  "), { ok: true, name: "募資", created: true });
    assert.deepEqual(log[0].payload, { name: "募資", created_by: "user:U_me" });
  }
  {
    const { client } = fakeClient(() => dup);
    assert.deepEqual(await createNoteCategoryWith(client, "user:U_me", "看笑營運"), { ok: true, name: "看笑營運", created: false });
  }
  for (const bad of ["", "   ", "演出筆記", "已封存", "字".repeat(21)]) {
    const { client, log } = fakeClient(() => ok(null));
    const out = await createNoteCategoryWith(client, "user:U_me", bad);
    assert.equal(out.ok, false, bad);
    assert.equal(log.length, 0);
  }
  {
    const { client } = fakeClient(() => ({ data: null, error: { code: "23514", message: "check" } }));
    assert.equal((await createNoteCategoryWith(client, "user:U_me", "奇怪")).ok, false);
  }
});

test("分類清單依建立順序", async () => {
  const { client } = world();
  assert.deepEqual(await listNoteCategoriesWith(client), ["看笑營運", "募資"]);
});
