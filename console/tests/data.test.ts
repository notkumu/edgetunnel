import { test } from "node:test";
import assert from "node:assert/strict";
import {
  histogram,
  hour,
  limit,
  parse,
  readFiles,
  report,
} from "../src/data.ts";
import { example } from "../src/demo.ts";

function file(x: unknown) {
  return new File([JSON.stringify(x)], "fixture.json");
}
const row = { TIME: 25 * hour, TYPE: "Get_SUB", CC: "SG sample" };
test("sort events, exclude credentials, URLs, IPs and free-form strings", async () => {
  const marker = "PRIVATE_FIXTURE";
  const snapshot = await readFiles([
    file([
      { ...row, TIME: 0, TYPE: "__proto__", IP: marker },
      { ...row, URL: marker, UA: marker },
    ]),
    file({
      HOSTS: [marker],
      UUID: marker,
      协议类型: marker,
      优选订阅生成: { TOKEN: marker },
    }),
  ]);
  assert.deepEqual(snapshot.logs, [
    { time: 25 * hour, region: "SG", kind: "Get_SUB" },
    { time: 0, region: "SG", kind: "Other" },
  ]);
  assert.equal(snapshot.config?.hosts, 1);
  assert.equal(JSON.stringify(snapshot).includes(marker), false);
  const exported = report(snapshot, false);
  assert.deepEqual(exported.events, { Get_SUB: 1, Other: 1 });
  assert.doesNotMatch(
    JSON.stringify(exported),
    /PRIVATE_FIXTURE|SG|region|time"/,
  );
});
test("process original usage shape without trusting missing or invalid counts", () => {
  const u = { total: 40, max: 100, workers: 30, pages: 10 };
  const config = (x: unknown) =>
    parse(JSON.stringify({ CF: { Usage: x } })).config;
  assert.deepEqual(config({ ...u, success: true })?.usage, u);
  for (const x of [
    { ...u, success: false },
    { ...u, max: 0, success: true },
    { ...u, pages: -1, success: true },
    null,
  ])
    assert.equal(config(x)?.usage, undefined);
});
test("time buckets include latest record, exclude exactly 24 hours ago", () => {
  const { logs } = parse(
    JSON.stringify([
      row,
      { ...row, TIME: hour },
      { ...row, TIME: 24 * hour, TYPE: "Save_Config" },
    ]),
  );
  const h = histogram(logs!, 0);
  assert.equal(h.total, 2);
  assert.equal(h.subs, 1);
  assert.deepEqual(h.bins.slice(-2), [1, 1]);
  assert.equal(histogram(logs!, 1).total, 3);
  assert.equal(histogram([], 2).bins.length, 30);
});
test("invalid inputs fail closed and never echo user content", async () => {
  for (const text of [
    "{PRIVATE_FIXTURE",
    "null",
    "{}",
    "[null]",
    '[{"TYPE":"Get_SUB","TIME":-1}]',
  ])
    assert.throws(
      () => parse(text),
      (e) => e instanceof Error && !e.message.includes("PRIVATE_FIXTURE"),
    );
  await assert.rejects(readFiles([file([]), file([])]), /同类/);
  await assert.rejects(
    readFiles([new File([new Uint8Array(limit + 1)], "test")]),
    /8 MiB/,
  );
  assert.throws(() => parse(JSON.stringify(Array(50001).fill(row))), /50,000/);
  assert.deepEqual(parse("\uFEFF[]"), { logs: [] });
});
test("range counts match a separate full scan on the demo dataset", () => {
  const rows = example().logs!;
  for (const [index, hours] of [24, 168, 720].entries()) {
    const h = histogram(rows, index);
    assert.equal(
      h.total,
      rows.filter((r) => rows[0].time - r.time < hours * hour).length,
    );
    assert.equal(
      h.bins.reduce((s, n) => s + n),
      h.total,
    );
  }
});
