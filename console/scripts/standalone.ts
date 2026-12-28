import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const html = readFileSync("dist/index.html", "utf8");
const notices = readFileSync("dist/.vite/license.md", "utf8")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
if (scripts.length !== 1) throw Error("Expected a single inline script");
const digest = createHash("sha256")
  .update(scripts[0][1].replace(/\r\n?/g, "\n"))
  .digest("base64");
const policy =
  "default-src 'none'; script-src 'sha256-" +
  digest +
  "'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
writeFileSync(
  "dist/index.html",
  html
    .replace(
      "<head>",
      '<head><meta http-equiv="Content-Security-Policy" content="' +
        policy +
        '">',
    )
    .replace(
      "</body>",
      () =>
        '<template id="third-party-licenses">' + notices + "</template></body>",
    ),
);
