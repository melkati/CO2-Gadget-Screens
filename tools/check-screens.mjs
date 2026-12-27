// SPDX-License-Identifier: GPL-3.0-or-later
//
// Checks everything in screens/ and says all the mistakes at once. It fails if there is any error.
//
//   node tools/check-screens.mjs

import { readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { DISPLAYS } from "../src/displays.js";
import { parseScreen } from "../src/format.js";
import { itemBox } from "../src/render.js";
import { buildIndex } from "./build-index.mjs";
import { CASES } from "./cases.mjs";
import { checkSchema } from "./schema.mjs";

const root = new URL("../", import.meta.url);
const schema = JSON.parse(readFileSync(new URL("docs/screen-v1.schema.json", root), "utf8"));
const SAME_IN_ALL_SIZES = ["name", "author", "license", "description"];
export const LICENSES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "MIT", "GPL-3.0-or-later"];

// files: { "<id>/<size>.json": Buffer }. Returns a list of { path, level, message }
export function checkFiles(files) {
  const found = [];
  const add = (level, path, message) => found.push({ level, path, message });
  const first = {}; // First valid file of each folder
  const names = new Map();

  for (const [path, content] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const error = (message) => add("error", path, message);
    const [, folder, size] = /^([a-z0-9-]{1,16})\/(\d+x\d+)\.json$/.exec(path) ?? [];
    if (!Object.hasOwn(DISPLAYS, size ?? "")) {
      error(`The path must be <id>/<size>.json, with one of these sizes: ${Object.keys(DISPLAYS).join(", ")}`);
      continue;
    }
    let json;
    let screen;
    try {
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content);
      screen = parseScreen(text);
      json = JSON.parse(text);
    } catch (reason) {
      error(reason.message);
      continue;
    }
    checkSchema(schema, json).forEach((message) => error(`Schema: ${message}`));
    if (screen.id !== folder) error(`id is "${screen.id}", but its folder is "${folder}"`);
    if (`${screen.width}x${screen.height}` !== size) error(`size is ${screen.width}x${screen.height}, but the file is for ${size}`);
    if (!screen.author.trim()) error("author is missing");
    if (!screen.description.trim()) error("description is missing");
    if (!LICENSES.includes(screen.license)) error(`license must be one of: ${LICENSES.join(", ")}`);

    first[folder] ??= { path, screen };
    for (const field of SAME_IN_ALL_SIZES) {
      if (screen[field] !== first[folder].screen[field]) error(`${field} is not the same as in ${first[folder].path}`);
    }
    if (first[folder].path === path) {
      const name = screen.name.trim().toLowerCase();
      if (names.has(name)) error(`name is already used by ${names.get(name)}`);
      else names.set(name, path);
    }
    checkLayout(screen).forEach((message) => add("warning", path, message));
  }
  return found;
}

const isText = ({ type }) => ["value", "units", "text"].includes(type);
const touch = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const contains = (a, b) => a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom;

// Texts that do not fit in the display or in their place, with any of the readings
function checkLayout(screen) {
  const messages = new Map();
  for (const [name, data] of Object.entries(CASES)) {
    const all = screen.items.map((item) => itemBox(screen, item, data));
    // Without the ones that a later rectangle hides, which is a way to show a text only without a sensor
    const boxes = all.map((box, index) => (box && screen.items.some((item, later) => later > index && item.type === "rect" && item.fill && all[later] && contains(all[later], box)) ? null : box));
    const add = (message) => messages.has(message) || messages.set(message, name);
    screen.items.forEach((item, index) => {
      const box = boxes[index];
      if (!box || !isText(item)) return;
      if (!contains({ left: 0, top: 0, right: screen.width, bottom: screen.height }, box)) add(`Item ${index + 1} goes outside the display`);
      screen.items.forEach((other, otherIndex) => {
        const otherBox = boxes[otherIndex];
        if (!otherBox || otherIndex === index || !touch(box, otherBox)) return;
        if (isText(other) && otherIndex < index) return; // Already found from the other item
        if (other.type === "rect") {
          const inside = { left: otherBox.left + 1, top: otherBox.top + 1, right: otherBox.right - 1, bottom: otherBox.bottom - 1 };
          if (otherIndex < index && contains(other.fill ? otherBox : inside, box)) return;
        }
        add(`Items ${Math.min(index, otherIndex) + 1} and ${Math.max(index, otherIndex) + 1} overlap`);
      });
    });
  }
  return Array.from(messages, ([message, name]) => `${message} (readings: ${name})`);
}

export function readScreens(folder = new URL("screens/", root)) {
  const files = {};
  for (const entry of readdirSync(folder, { withFileTypes: true, recursive: true })) {
    if (entry.isDirectory()) continue;
    const url = new URL(entry.name, pathToFileURL(`${entry.parentPath}/`));
    const path = decodeURIComponent(url.href.slice(folder.href.length));
    if (path !== "index.json") files[path] = readFileSync(url);
  }
  return files;
}

// The texts come from the files of a contribution: in GitHub Actions, they must not write other commands
const escape = (text) => text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
const escapeProperty = (text) => escape(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
export function report({ level, path, message }, isGitHub) {
  if (isGitHub) return `::${level} file=${escapeProperty(`screens/${path}`)}::${escape(message)}`;
  return `${level}: screens/${path}: ${message}`.replace(/[^\x20-\x7e\u00a0-\uffff]/g, "?");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = readScreens();
  const found = checkFiles(files);
  if (!found.some(({ level }) => level === "error")) {
    const index = readFileSync(new URL("screens/index.json", root), "utf8").replaceAll("\r\n", "\n");
    if (index !== buildIndex()) found.push({ level: "error", path: "index.json", message: "It is not up to date. Run: node tools/build-index.mjs" });
  }
  found.forEach((mistake) => console.log(report(mistake, process.env.GITHUB_ACTIONS === "true")));
  const errors = found.filter(({ level }) => level === "error").length;
  console.log(`${Object.keys(files).length} files, ${errors} errors, ${found.length - errors} warnings`);
  process.exitCode = errors ? 1 : 0;
}
