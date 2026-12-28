import { load, MemoryKV, id, logConfig, request, rows } from "./fixture.mjs";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const pair = [load(true), load()];
const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const fmt = (n) => +n.toFixed(4);
async function timed(fn, count) {
  const before = process.cpuUsage();
  const start = performance.now();
  for (let i = 0; i < count; i++) await fn();
  const elapsed = performance.now() - start;
  const cpu = process.cpuUsage(before);
  return { ms: elapsed / count, cpu: (cpu.user + cpu.system) / (1000 * count) };
}
async function compare(name, fns, { latencyOnly = false } = {}) {
  const results = [[], []];
  const counts = [];
  for (const fn of fns) {
    for (let k = 0; k < 4; k++) await fn();
    const warm = await timed(fn, 10);
    counts.push(
      Math.max(
        8,
        Math.min(10000, Math.ceil((latencyOnly ? 55 : 180) / warm.ms)),
      ),
    );
  }
  for (let round = 0; round < 7; round++) {
    for (const i of round % 2 ? [1, 0] : [0, 1]) {
      global.gc();
      results[i].push(await timed(fns[i], counts[i]));
    }
  }
  const columns = {};
  for (const k of latencyOnly ? ["ms"] : ["ms", "cpu"]) {
    const [old, current] = results.map((s) => median(s.map((r) => r[k])));
    columns[k] = {
      before: fmt(old),
      after: fmt(current),
      speedup: fmt(old / current),
    };
  }
  console.log(name, JSON.stringify(columns));
}

console.log("Version", process.version, process.platform);
const block = new Uint8Array(8);
for (const size of [16, 2048]) {
  await compare(
    "queue " + size,
    pair.map((api) => async () => {
      let bytes = 0;
      const writer = {
        write(chunk) {
          bytes += chunk.length;
        },
      };
      const q = api.queue({ 获取写入器: () => writer });
      const tasks = [];
      for (let i = 0; i < size; i++) tasks.push(q.写入并等待(block));
      await Promise.all(tasks);
      assert.equal(bytes, size * 8);
    }),
  );
}
const configs = await Promise.all(
  pair.map(async (api) => {
    const KV = new MemoryKV();
    await api.config({ KV }, "example.invalid", id);
    KV.delay = 4;
    return async () => {
      KV.reads.length = 0;
      await api.config({ KV }, "example.invalid", id);
    };
  }),
);
await compare("config (4ms per simulated KV read)", configs, {
  latencyOnly: true,
});

const req = request();
const key = "log.json";
const initial = JSON.stringify(rows(8000), null, 2);
const logCalls = [];
for (const api of pair) {
  const KV = new MemoryKV();
  await KV.put(key, initial);
  await api.log({ KV }, req, "sample", "Get_SUB", logConfig);
  const value = KV.data.get(key),
    metadata = KV.meta.get(key);
  assert.equal(JSON.parse(value).length, 8001);
  logCalls.push(async () => {
    KV.reads.length = 0;
    KV.data.set(key, value);
    KV.meta.set(key, metadata);
    const writes = KV.writes;
    await api.log({ KV }, req, "sample", "Get_SUB", logConfig);
    assert.equal(KV.writes, writes + 1);
    // Force materialization of the complete output, not just a V8 rope.
    return Buffer.from(KV.data.get(key));
  });
}
await compare("append (8001 stored events)", logCalls);
const sampleMemory = () => {
  const m = process.memoryUsage();
  return m.heapUsed + m.arrayBuffers;
};
const scratch = [];
for (const fn of logCalls) {
  const samples = [];
  for (let i = 0; i < 11; i++) {
    global.gc();
    const before = sampleMemory();
    const bytes = await fn();
    samples.push(sampleMemory() - before);
    assert.equal(JSON.parse(bytes).length, 8002);
  }
  scratch.push(median(samples));
}
console.log("log sampled heap + buffers (bytes)", scratch);
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const retained = ["original", "current"].map((mode) =>
  Number(
    execFileSync(process.execPath, [
      "--expose-gc",
      fileURLToPath(new URL("./memory.mjs", import.meta.url)),
      mode,
    ]),
  ),
);
console.log("retained ArrayBuffers (512 download queues, bytes)", retained);
