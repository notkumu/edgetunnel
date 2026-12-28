import { load } from "./fixture.mjs";
import assert from "node:assert/strict";
const api = load(process.argv[2] === "original");
const keep = [];
const chunk = new Uint8Array(512);
global.gc();
global.gc();
const before = process.memoryUsage().arrayBuffers;
for (let i = 0; i < 512; i++) {
  const group = api.grain(32768, true);
  group.收纳({ chunk });
  group.收纳({ chunk });
  keep.push([group, group.合包().chunk]);
}
global.gc();
global.gc();
const delta = process.memoryUsage().arrayBuffers - before;
assert.ok(keep.every(([, out]) => out.length === 1024));
assert.ok(delta > 0);
console.log(delta);
