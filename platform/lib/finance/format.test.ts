import { test } from "node:test";
import assert from "node:assert/strict";
import { flowClass, money, signedMoney, signedNumber } from "./format.ts";

test("有方向的金額一定帶正負號，零不帶", () => {
  assert.equal(signedMoney(1200), "+$1,200");
  assert.equal(signedMoney(-1200), "−$1,200");
  assert.equal(signedMoney(0), "$0");
  assert.equal(signedNumber(-98765.4), "−98,765");
  assert.equal(signedNumber(3), "+3");
});

test("四捨五入後是零就不帶號，不會出現 −$0", () => {
  assert.equal(signedMoney(-0.4), "$0");
  assert.equal(money(-0.4), "$0");
  assert.equal(money(-1200), "−$1,200");
  assert.equal(money(1200), "$1,200");
});

test("收入與支出的膠囊類別不同", () => {
  assert.equal(flowClass(1), "amount flow");
  assert.equal(flowClass(-1), "amount flow neg");
});
