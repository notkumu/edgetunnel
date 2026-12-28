import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const worker = readFileSync(new URL("../../_worker.js", import.meta.url));
const lfStart = worker.indexOf("/*\n\nGenesis");
const start = lfStart >= 0 ? lfStart : worker.indexOf("/*\r\n\r\nGenesis");
const tail =
  start >= 0 &&
  worker.indexOf("*/", start) === worker.lastIndexOf("*/") &&
  worker.toString("utf8", worker.lastIndexOf("*/")).trim() === "*/"
    ? worker.length - start
    : 0;
const html = readFileSync(new URL("../dist/index.html", import.meta.url));
console.table({
  workerBytes: worker.length,
  tailCommentBytes: tail,
  tailPercent: ((100 * tail) / worker.length).toFixed(2),
  consoleBytes: html.length,
  consoleGzip: gzipSync(html).length,
});
if (html.length > 600 * 1024) throw Error("Standalone HTML exceeded 600 KiB");
if (/<script[^>]+\ssrc=|<link[^>]+rel="stylesheet"/i.test(html.toString()))
  throw Error("Expected inline JS and CSS");
