import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash, webcrypto, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

export const baseline = "fc736822f42c8fe3ce400ae6c638471fdcf459c6";
export const id = randomUUID();
export function load(old = false) {
  const source = old
    ? execFileSync("git", ["show", baseline + ":_worker.js"], {
        encoding: "utf8",
        maxBuffer: 8 << 20,
      })
    : readFileSync(new URL("../_worker.js", import.meta.url), "utf8");
  // Expose internals only in this test process. No production exports or external services.
  const expose = `
 return {
   worker,queue:创建上行写入队列,grain:创建Grain收纳器,config:读取config_JSON,log:请求日志记录,
   frame:typeof 编码响应帧==='function'?编码响应帧:null, digest:MD5MD5
 };`;
  const crypto = {
    subtle: {
      async digest(name, bytes) {
        const hash = createHash(name).update(bytes).digest();
        return hash.buffer.slice(
          hash.byteOffset,
          hash.byteOffset + hash.length,
        );
      },
    },
    getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
  };
  return new Function(
    "crypto",
    "fetch",
    source.replace("export default", "const worker =") + expose,
  )(crypto, async () => {
    throw Error("External fetch disabled in tests");
  });
}
export class MemoryKV {
  data = new Map();
  meta = new Map();
  reads = [];
  writes = 0;
  delay = 0;
  active = 0;
  peak = 0;
  async get(key, type) {
    this.reads.push(key);
    this.peak = Math.max(this.peak, ++this.active);
    if (this.delay) await sleep(this.delay);
    this.active--;
    if (Array.isArray(key))
      return new Map(key.map((k) => [k, this.data.get(k) ?? null]));
    const value = this.data.get(key) ?? null;
    if (value && type === "stream") return new Response(value).body;
    return value;
  }
  async getWithMetadata(key) {
    return { value: await this.get(key), metadata: this.meta.get(key) };
  }
  async put(key, value, options) {
    this.writes++;
    this.data.set(key, value);
    this.meta.set(key, options?.metadata);
  }
}
export const request = (path = "/", init = {}) =>
  Object.assign(new Request("https://example.invalid" + path, init), {
    cf: { colo: "TEST", country: "ZZ", city: "Test" },
  });
export const logConfig = { TG: { 启用: false } };
export function rows(n) {
  return Array.from({ length: n }, (_, i) => ({
    TIME: i,
    TYPE: "Get_SUB",
    IP: "sample",
    ASN: "sample",
    CC: "ZZ",
    URL: "https://example.invalid/" + i,
    UA: "Test client",
  }));
}
