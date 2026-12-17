// 最後更新：2026-12-06
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增進行中 NOKE 那一筆的原文斷言（date／title／detail／amount／result 一字不差，含 2/13 改期、售票制、改報四人 $80,000／六人 $100,000 未稅、等回覆。）；其他既有斷言不變。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COMMERCIAL_DEALS, DEAL_GROUPS, PRICING_PRINCIPLES, REFERENCE_PRICES, dealSummaryLine, dealsInGroup,
} from "./commercial-deals.ts";

const GROUP_KEYS = new Set(["closed", "quoted", "ongoing"]);

test("全部合作共 11 筆", () => {
  assert.equal(COMMERCIAL_DEALS.length, 11);
});

test("各組筆數與來源檔一致：已成交 2、已報價未合作 8、進行中 1", () => {
  const count = (g: string) => COMMERCIAL_DEALS.filter((d) => d.group === g).length;
  assert.equal(count("closed"), 2);
  assert.equal(count("quoted"), 8);
  assert.equal(count("ongoing"), 1);
  assert.deepEqual(DEAL_GROUPS.map((g) => g.key), ["closed", "quoted", "ongoing"]);
});

test("id 不重複", () => {
  const ids = COMMERCIAL_DEALS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("每筆都有必填欄位，group 合法", () => {
  for (const d of COMMERCIAL_DEALS) {
    assert.match(d.id, /^[a-z0-9-]+$/, `${d.id}：id 只用小寫英數與 -`);
    assert.ok(d.title.trim(), `${d.id}：對象不能空白`);
    assert.ok(d.date.trim(), `${d.id}：時間不能空白`);
    assert.ok(GROUP_KEYS.has(d.group), `${d.id}：group ${d.group} 不合法`);
    for (const k of ["people", "detail", "amount", "note", "result"] as const) {
      if (d[k] !== undefined) assert.ok(d[k].trim(), `${d.id}：${k} 有填就不能空白`);
    }
  }
});

test("報價原則 6 條、參考價位 7 條，皆不空白", () => {
  assert.equal(PRICING_PRINCIPLES.length, 6);
  assert.equal(REFERENCE_PRICES.length, 7);
  for (const p of [...PRICING_PRINCIPLES, ...REFERENCE_PRICES]) assert.ok(p.trim());
});

test("已報價未合作的一行簡述與來源檔一字不差、順序相同", () => {
  assert.deepEqual(dealsInGroup("quoted").map(dealSummaryLine), [
    "2025/12 Hahow ×《黑木太太の實用日語課》（又兔了）：分潤 10–15%，未成交",
    "2025/10 博報堂 日系咖啡 TVC（巧芭達、又兔了）：兩人 $40,000 未稅",
    "2025/10 AsiaKOL × TutorABC 直播（又兔了）：$15,000，加短影音 $30,000",
    "2025/10 新竹SOGO 喜劇節（巧芭達）：$6,000，後婉拒",
    "2026/2 BenQ 經銷商春酒（支薪好友）：既有段子 $15,000／客製 $25,000 未稅",
    "2026/3 Neutrogena 露得清 IG Reels（巧芭達）：$10,000／$25,000 未稅",
    "2026/5 臺中廣三SOGO 四人一小時：$40,000／$70,000 未稅",
    "2026/8 禾創國際《癲狂三國》四組套案：$60,000 未稅",
  ]);
});

test("已成交照來源檔順序", () => {
  assert.deepEqual(dealsInGroup("closed").map((d) => d.id), ["shenlaiye-2026-05", "anymind-2026-08"]);
});

test("進行中 NOKE 與來源檔原文一字不差", () => {
  const ongoing = dealsInGroup("ongoing");
  assert.equal(ongoing.length, 1);
  const d = ongoing[0];
  assert.equal(d.id, "noke-2026-11");
  assert.equal(d.date, "2026/11–12");
  assert.equal(d.title, "NOKE《2027 鬧春有樂市》");
  assert.equal(d.detail, "喜劇拼盤秀一小時");
  assert.equal(
    d.amount,
    "原報過年價四人 $100,000／六人 $130,000／八人 $150,000 未稅；12/3 對方改期至 2/13（六）15:00–16:00、改售票制（$299／人，預計 150 位）；12/6 回覆改報四人 $80,000／六人 $100,000 未稅（支薪好友撞期，最多 6 人；售票主體為 NOKE，成員協助宣傳）",
  );
  assert.equal(d.result, "等回覆。");
  assert.equal(d.people, undefined);
  assert.equal(d.note, undefined);
  assert.equal(
    `${d.date} ${d.title}${d.detail}：${d.amount}，${d.result}`,
    "2026/11–12 NOKE《2027 鬧春有樂市》喜劇拼盤秀一小時：原報過年價四人 $100,000／六人 $130,000／八人 $150,000 未稅；12/3 對方改期至 2/13（六）15:00–16:00、改售票制（$299／人，預計 150 位）；12/6 回覆改報四人 $80,000／六人 $100,000 未稅（支薪好友撞期，最多 6 人；售票主體為 NOKE，成員協助宣傳），等回覆。",
  );
});

test("不含銀行帳號或統編", () => {
  const all = JSON.stringify([COMMERCIAL_DEALS, PRICING_PRINCIPLES, REFERENCE_PRICES]);
  assert.doesNotMatch(all, /統編|統一編號|帳號|銀行/);
});
