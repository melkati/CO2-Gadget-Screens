// SPDX-License-Identifier: GPL-3.0-or-later
//
// Saves one PNG image for each screen, with all its sizes (rows) and different readings (columns), to
// see how it looks with long values, and without readings or sensors.
//
//   node tools/preview.mjs [id...]     all the screens, without any id. The images go to preview/

import { mkdirSync, writeFileSync } from "node:fs";
import { DISPLAYS } from "../src/displays.js";
import { parseScreen } from "../src/format.js";
import { renderScreen } from "../src/render.js";
import { loadFont } from "../src/smooth-font.js";
import { Surface } from "../src/surface.js";
import { CASES } from "../src/cases.js";
import { readScreens } from "./check-screens.mjs";
import { encodePNG } from "./png.mjs";

const COLUMNS = ["Normal", "High", "Cold", "No reading", "No particles", "Only CO2", "No CO2"];
const SCALE = 2;
const GAP = 10;
const PAPER = 0x4a49;
const TITLE_HEIGHT = 26;

const folder = new URL("../preview/", import.meta.url);
const ids = process.argv.slice(2);
const screens = {};
for (const [path, content] of Object.entries(readScreens())) {
  const [id, name] = path.split("/");
  if (ids.length === 0 || ids.includes(id)) (screens[id] ??= {})[name.replace(".json", "")] = parseScreen(content.toString("utf8"));
}
for (const id of ids) if (!Object.hasOwn(screens, id)) throw new Error(`There is no screen ${id}`);

mkdirSync(folder, { recursive: true });
for (const [id, sizes] of Object.entries(screens)) {
  const rows = Object.keys(DISPLAYS).filter((size) => sizes[size]).map((size) => sizes[size]);
  const cell = Math.max(...rows.map(({ width }) => width)) + GAP;
  const sheet = new Surface(cell * COLUMNS.length + GAP, rows.reduce((sum, { height }) => sum + height + GAP, TITLE_HEIGHT + GAP), PAPER);
  const font = loadFont("FontNotoSansBold20");
  COLUMNS.forEach((name, column) => {
    const x = GAP + column * cell;
    sheet.push(font.render(name, 0xffff, PAPER), x, GAP / 2);
    let y = TITLE_HEIGHT + GAP;
    for (const screen of rows) {
      sheet.push(renderScreen(screen, CASES[name]), x, y);
      y += screen.height + GAP;
    }
  });
  const { width, height, data } = sheet.toRGBA(SCALE);
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++) rgb.set(data.subarray(i * 4, i * 4 + 3), i * 3);
  writeFileSync(new URL(`${id}.png`, folder), encodePNG({ width, height, data: rgb }));
}
console.log(`${Object.keys(screens).length} images in preview/`);
