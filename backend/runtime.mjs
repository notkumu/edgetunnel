import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { baseline } from "./fixture.mjs";
import { execFileSync } from "node:child_process";

const current = readFileSync(new URL("../_worker.js", import.meta.url), "utf8");
const original = execFileSync("git", ["show", baseline + ":_worker.js"], {
  encoding: "utf8",
  maxBuffer: 8 << 20,
});
const UUID = randomUUID(),
  ADMIN = randomUUID();
async function run(script) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: "worker",
          script,
          modules: true,
          compatibilityDate: "2025-11-04",
          kvNamespaces: ["KV"],
          bindings: { ADMIN, UUID, OFF_LOG: "1" },
          outboundService: () => new Response(null, { status: 503 }),
        },
      ],
    }),
  );
  try {
    const send = (path, opts = {}) =>
      mf.dispatchFetch("https://example.invalid" + path, {
        ...opts,
        redirect: "manual",
        cf: { colo: "TEST" },
      });
    const response = await send("/login", {
      method: "POST",
      body: new URLSearchParams({ password: ADMIN }).toString(),
    });
    assert.equal(response.status, 200);
    const headers = {
      cookie: response.headers.get("set-cookie").split(";")[0],
    };
    await response.text();
    const read = async (path) => {
      const r = await send(path, { headers });
      assert.equal(r.status, 200);
      return r.json();
    };
    const config = await read("/admin/config.json");
    assert.equal(config.UUID, UUID);
    assert.equal(config.HOST, "example.invalid");
    assert.deepEqual(await read("/admin/log.json"), []);
    const kv = await mf.getKVNamespace("KV");
    await kv.put("log.json", JSON.stringify([{ TYPE: "Other", TIME: 42 }]));
    assert.deepEqual(await read("/admin/log.json"), [
      { TYPE: "Other", TIME: 42 },
    ]);
    const elapsed = [];
    for (let i = 0; i < 110; i++) {
      const t = performance.now();
      const { UUID: uid } = await read("/admin/config.json");
      assert.equal(uid, UUID);
      if (i >= 10) elapsed.push(performance.now() - t);
    }
    elapsed.sort((x, y) => x - y);
    return [elapsed[49], elapsed[94]].map((x) => +x.toFixed(3));
  } finally {
    await mf.dispose();
  }
}
console.log("Miniflare HTTP config p50 / p95 ms, local KV");
for (const [name, source] of [
  ["original", original],
  ["current", current],
  ["current", current],
  ["original", original],
]) {
  console.log(name, await run(source));
}
