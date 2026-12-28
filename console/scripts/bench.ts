import assert from "node:assert/strict";
import { hour, histogram, type Entry } from "../src/data.ts";
import { example } from "../src/demo.ts";

// Equivalent reference implementation for the offline UI only.
function reference(rows: Entry[], index: number) {
  const n = [24, 7, 30][index];
  const step = index === 0 ? hour : 24 * hour;
  const end = rows[0].time;
  const bins = Array<number>(n).fill(0);
  let total = 0,
    subs = 0;
  for (const { time, kind } of rows) {
    const offset = Math.floor((end - time) / step);
    if (offset < n) {
      bins[n - 1 - offset]++;
      total++;
      if (kind === "Get_SUB" || kind === "Get_Best_SUB") subs++;
    }
  }
  return { bins, total, subs };
}
const rows = example().logs!;
let sum = 0;
function time(fn: typeof reference, index: number) {
  const start = performance.now();
  for (let i = 0; i < 100; i++) sum += fn(rows, index).total;
  return (performance.now() - start) / 100;
}
function median(times: number[]) {
  return times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
}
console.log("Synthetic events:", rows.length, "Node", process.version);
for (const [index, hours] of [24, 168, 720].entries()) {
  const { bins, total, subs } = histogram(rows, index);
  assert.deepEqual({ bins, total, subs }, reference(rows, index));
  const a: number[] = [],
    b: number[] = [];
  for (let i = 0; i < 12; i++) {
    if (i % 2 === 0) a.push(time(reference, index));
    b.push(time(histogram, index));
    if (i % 2) a.push(time(reference, index));
  }
  const base = median(a.slice(1)),
    actual = median(b.slice(1));
  console.log(
    hours +
      "h | full scan " +
      base.toFixed(4) +
      " ms | UI incl. labels " +
      actual.toFixed(4) +
      " ms | " +
      (base / actual).toFixed(2) +
      "x",
  );
}
assert.ok(sum > 0);
