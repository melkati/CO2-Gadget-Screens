// SPDX-License-Identifier: GPL-3.0-or-later
//
// Web server to see the gallery on this computer. Other devices of the network cannot open it.
//
//   node tools/serve.mjs [port]

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.argv[2] ?? 8765);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };

async function answer(request, response) {
  try {
    const { pathname } = new URL(request.url, "http://localhost");
    const path = join(root, decodeURIComponent(pathname), pathname.endsWith("/") ? "index.html" : "");
    if (!path.startsWith(root + sep) || path.startsWith(join(root, ".git"))) throw new Error("Outside the gallery");
    const body = await readFile(path);
    response.writeHead(200, { "Content-Type": `${TYPES[extname(path)] ?? "text/plain"}; charset=utf-8`, "Cache-Control": "no-cache" });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain" });
    response.end("Not found");
  }
}

// Both addresses of localhost: with only one, browsers waste time trying the other one
for (const host of ["127.0.0.1", "::1"]) {
  createServer(answer)
    .on("error", (error) => console.error(`${host}: ${error.message}`))
    .listen(port, host, () => host === "::1" || console.log(`http://localhost:${port}/`));
}
