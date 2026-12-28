import { test } from "node:test";
import assert from "node:assert/strict";
import { load, MemoryKV, request, logConfig, id, rows } from "./fixture.mjs";
import { randomUUID } from "node:crypto";
const api = load();
const emptyCtx = { waitUntil() {} };

test("configuration reads batch and parallel requests never share mutable settings", async () => {
  const stores = Array.from({ length: 12 }, () => new MemoryKV());
  const ids = stores.map(() => randomUUID());
  const values = await Promise.all(
    stores.map((KV, i) => {
      KV.delay = 1 + (i % 3);
      return api.config({ KV }, i + ".invalid", ids[i]);
    }),
  );
  values.forEach((c, i) => {
    assert.equal(c.UUID, ids[i]);
    assert.equal(c.HOST, i + ".invalid");
    assert.deepEqual(stores[i].reads, [["config.json", "tg.json", "cf.json"]]);
  });
  const KV = stores[0];
  KV.reads = [];
  await api.config({ KV }, "example.invalid", id, "ua", true);
  assert.deepEqual(KV.reads, [["tg.json", "cf.json"]]);
});
test("old and new settings produce the same client-facing fields", async () => {
  const original = load(true);
  const KV = new MemoryKV();
  const clean = ({ TIME, 加载时间, ...rest }) => rest;
  const before = await original.config({ KV }, "example.invalid", id);
  const after = await api.config({ KV }, "example.invalid", id);
  assert.deepEqual(clean(after), clean(before));
});
test("login and protected log response on an isolated test store", async () => {
  const KV = new MemoryKV();
  const env = { KV, UUID: id, ADMIN: randomUUID(), OFF_LOG: "1" };
  const call = (path, init) =>
    api.worker.fetch(request(path, init), env, emptyCtx);
  assert.equal((await call("/admin/log.json")).status, 302);
  const login = await call("/login", {
    method: "POST",
    body: new URLSearchParams({ password: env.ADMIN }),
  });
  const headers = { cookie: login.headers.get("set-cookie").split(";")[0] };
  assert.deepEqual(
    await (await call("/admin/log.json", { headers })).json(),
    [],
  );
  await KV.put("log.json", JSON.stringify(rows(4)));
  const records = await call("/admin/log.json", { headers });
  assert.deepEqual(await records.json(), rows(4));
  KV.reads = [];
  const config = await call("/admin/init", { headers });
  assert.equal(config.status, 200);
  assert.deepEqual(KV.reads, [["tg.json", "cf.json"]]);
});
test("single address-list read, matching direct subscription response", async () => {
  const KV = new MemoryKV();
  const env = { KV, UUID: id, ADMIN: randomUUID(), OFF_LOG: "1" };
  const cfg = await api.config(env, "example.invalid", id);
  cfg.优选订阅生成.本地IP库.随机IP = false;
  await KV.put("config.json", JSON.stringify(cfg));
  await KV.put("ADD.txt", "example.invalid#Demo");
  const sub = async (runner) =>
    runner.worker.fetch(
      request("/sub?target=mixed&token=" + cfg.优选订阅生成.TOKEN),
      env,
      emptyCtx,
    );
  const expected = await sub(load(true));
  KV.reads = [];
  const actual = await sub(api);
  assert.equal(actual.status, 200);
  assert.equal(await actual.text(), await expected.text());
  assert.equal(KV.reads.filter((k) => k === "ADD.txt").length, 1);
});
test("JSON log migration, delimiters, deduplication and UTF-8 size", async () => {
  const KV = new MemoryKV();
  const key = "log.json";
  const old = [{ ...rows(1)[0], UA: "测试,\n😀" }];
  await KV.put(key, JSON.stringify(old, null, 2));
  const append = (type) =>
    api.log({ KV }, request(), "sample", type, logConfig);
  await append("Get_SUB");
  await append("Get_SUB");
  await append("Admin_Login");
  await append("Admin_Login");
  const js = KV.data.get(key);
  assert.equal(JSON.parse(js).length, 4);
  assert.deepEqual(JSON.parse(js)[0], old[0]);
  assert.equal(KV.meta.get(key).bytes, Buffer.byteLength(js));
  await KV.put(key, "broken");
  await append("Get_SUB");
  assert.equal(JSON.parse(KV.data.get(key)).length, 1);
});
test("eviction preserves a recent suffix below 4 MiB on both paths", async () => {
  const KV = new MemoryKV();
  const key = "log.json";
  await KV.put(
    key,
    JSON.stringify(
      Array.from({ length: 5 }, (_, i) => ({
        TIME: i,
        UA: "文".repeat(350000),
      })),
    ),
  );
  for (let i = 0; i < 3; i++) {
    await api.log({ KV }, request(), "sample", "Get_SUB", logConfig);
    const raw = KV.data.get(key);
    assert.ok(Buffer.byteLength(raw) <= 4194304);
    assert.equal(KV.meta.get(key).bytes, Buffer.byteLength(raw));
    assert.equal(JSON.parse(raw)[0].TIME, 2);
  }
  const near = JSON.stringify([{ UA: "a".repeat(4194270) }]);
  await KV.put(key, near, {
    metadata: { format: "rows-v1", bytes: Buffer.byteLength(near) },
  });
  await api.log({ KV }, request(), "sample", "Get_SUB", logConfig);
  assert.equal(JSON.parse(KV.data.get(key)).length, 1);
});
test("batched callbacks resolve in order and retry preserves bytes", async () => {
  const out = [];
  let retries = 0,
    fail = true;
  const writer = {
    async write(chunk) {
      if (fail) {
        fail = false;
        throw Error("synthetic");
      }
      out.push(...chunk);
    },
  };
  const q = api.queue({
    获取写入器: () => writer,
    重试连接: async () => {
      retries++;
    },
  });
  const results = await Promise.all(
    Array.from({ length: 2048 }, (_, i) => q.写入并等待(Uint8Array.of(i))),
  );
  await q.等待空();
  assert.ok(results.every((x) => x === true));
  assert.equal(retries, 1);
  assert.deepEqual(
    out,
    Array.from({ length: 2048 }, (_, i) => i % 256),
  );
});
test("close releases all pending writes including active batch", async () => {
  let finish;
  const blocked = new Promise((r) => (finish = r));
  const q = api.queue({ 获取写入器: () => ({ write: () => blocked }) });
  const tasks = Array.from({ length: 6 }, () => q.写入并等待(Uint8Array.of(1)));
  await Promise.resolve();
  q.清空();
  finish();
  assert.ok(
    (await Promise.allSettled(tasks)).every((r) => r.status === "rejected"),
  );
  await q.等待空();
  assert.equal(q.写入(Uint8Array.of(1)), false);
});
test("retained bundles own their storage", () => {
  const g = api.grain(32768, true);
  function pair(i) {
    g.收纳({ chunk: Uint8Array.of(i) });
    g.收纳({ chunk: Uint8Array.of(i + 1) });
    return g.合包().chunk;
  }
  const a = pair(1),
    b = pair(3);
  assert.deepEqual([...a, ...b], [1, 2, 3, 4]);
  assert.equal(a.buffer.byteLength, 2);
});
test("gRPC framing preserves variable length boundaries and payload", () => {
  for (const len of [0, 1, 127, 128, 16383, 16384, 65536, 2097152]) {
    const data = new Uint8Array(len).fill(71);
    const frame = api.frame(data);
    assert.equal(new DataView(frame.buffer).getUint32(1), frame.length - 5);
    assert.equal(frame[0], 0);
    assert.equal(frame[5], 10);
    let n = 0,
      i = 6;
    do {
      n |= (frame[i] & 127) << (7 * (i - 6));
    } while (frame[i++] & 128);
    assert.equal(n, len);
    assert.deepEqual(frame.subarray(i), data);
  }
});
test("unsupported KV batch falls back to parallel single reads", async () => {
  const KV = new MemoryKV();
  KV.delay = 2;
  const read = KV.get.bind(KV);
  KV.get = async (key) => {
    if (Array.isArray(key)) throw Error("no batch support");
    return read(key);
  };
  const cfg = await api.config({ KV }, "example.invalid", id);
  assert.equal(cfg.UUID, id);
  assert.equal(KV.peak, 3);
});
test("identifier generation agrees with the baseline for UTF-8 and long input", async () => {
  const old = load(true);
  for (const input of ["", "测试", "x".repeat(1025)]) {
    assert.equal(await api.digest(input), await old.digest(input));
  }
});
test("a failed upload with retry disabled rejects every queued write", async () => {
  const q = api.queue({
    获取写入器: () => ({
      write() {
        throw Error("offline");
      },
    }),
  });
  const results = await Promise.allSettled([
    q.写入并等待(Uint8Array.of(1), false),
    q.写入并等待(Uint8Array.of(2)),
  ]);
  assert.deepEqual(
    results.map((r) => r.status),
    ["rejected", "rejected"],
  );
  await q.等待空();
});
