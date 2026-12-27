// SPDX-License-Identifier: GPL-3.0-or-later
//
// Writes screens/index.json, the list of screens that the page reads. Run it after changing screens/.
//
//   node tools/build-index.mjs

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { DISPLAYS } from "../src/displays.js";
import { parseScreen } from "../src/format.js";

const folder = new URL("../screens/", import.meta.url);
const BUILT_IN = ["main", "climate", "particles", "summary"]; // Included in the firmware, listed first

export function buildIndex() {
  const ids = readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const order = (id) => (BUILT_IN.includes(id) ? BUILT_IN.indexOf(id) : BUILT_IN.length);
  ids.sort((a, b) => order(a) - order(b) || (a < b ? -1 : 1));
  const screens = ids.map((id) => {
    const files = {};
    let first;
    for (const size of Object.keys(DISPLAYS)) {
      const path = `${id}/${size}.json`;
      if (!readdirSync(new URL(`${id}/`, folder)).includes(`${size}.json`)) continue;
      const screen = parseScreen(readFileSync(new URL(path, folder), "utf8"));
      if (screen.id !== id || `${screen.width}x${screen.height}` !== size) throw new Error(`${path}: id or size do not match its path`);
      if (screen.warnings.length) throw new Error(`${path}: ${screen.warnings.join("; ")}`);
      first ??= screen;
      for (const field of ["name", "author", "license", "description", "display"]) {
        if (screen[field] !== first[field]) throw new Error(`${path}: ${field} is different in another size`);
      }
      files[size] = path;
    }
    if (!first) throw new Error(`${id}: without screens`);
    const { name, author, license, description, display } = first;
    return { id, name, author, license, description, display, builtIn: BUILT_IN.includes(id), provisional: true, files };
  });
  return `${JSON.stringify({ version: 1, screens }, null, 2)}\n`;
}

if (process.argv[1]?.endsWith("build-index.mjs")) writeFileSync(new URL("index.json", folder), buildIndex());
