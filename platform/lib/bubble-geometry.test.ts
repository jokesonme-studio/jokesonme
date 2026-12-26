import { test } from "node:test";
import assert from "node:assert/strict";
import { bubbleProblems, type BubbleMeasure } from "./bubble-geometry.ts";

// 手機 375px 的實際數字：圓角 40、尾巴 42×30、離左邊 48、疊進 3
const good: BubbleMeasure = {
  bubble: { left: 16, right: 359, top: 100, bottom: 400 }, tail: { left: 64, right: 106, top: 397, bottom: 427 },
  radius: { left: 40, right: 40 }, nextTop: 431, sameColour: true, covered: false, transform: "none",
};
const tail = (t: Partial<BubbleMeasure["tail"]>) => bubbleProblems({ ...good, tail: { ...good.tail, ...t } });

test("正常的泡泡沒有問題；尾巴剛好貼在圓角結束的地方也可以", () => {
  assert.deepEqual(bubbleProblems(good), []);
  assert.deepEqual(tail({ left: 56, right: 98 }), []);
});

test("尾巴移進左邊或右邊的圓角都會被抓到", () => {
  assert.deepEqual(tail({ left: 55, right: 97 }), ["尾巴碰到圓角"]);
  assert.deepEqual(tail({ left: 278, right: 320 }), ["尾巴碰到圓角"]);
});

test("分開、縮進去、太高、被蓋住、空太多、顏色不同、歪掉各自會被抓到", () => {
  assert.deepEqual(tail({ top: 400, bottom: 430 }), ["尾巴和泡泡分開"]);
  assert.deepEqual(tail({ top: 370, bottom: 400 }), ["尾巴縮進泡泡裡", "看不到尾巴"]);
  assert.deepEqual(bubbleProblems({ ...good, tail: { ...good.tail, bottom: 432 }, nextTop: 433 }), ["尾巴太高（35px）"]);
  assert.deepEqual(bubbleProblems({ ...good, nextTop: 412 }), ["下一個元素蓋到尾巴"]);
  assert.deepEqual(bubbleProblems({ ...good, nextTop: 440 }), ["泡泡下面空太多（40px）"]);
  assert.deepEqual(bubbleProblems({ ...good, covered: true }), ["尾巴被蓋住"]);
  assert.deepEqual(bubbleProblems({ ...good, sameColour: false }), ["尾巴顏色和泡泡不同"]);
  assert.deepEqual(bubbleProblems({ ...good, transform: "matrix(1, 0, -0.1, 1, 0, 0)" }), ["泡泡歪了（matrix(1, 0, -0.1, 1, 0, 0)）"]);
});
