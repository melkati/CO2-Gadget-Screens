// SPDX-License-Identifier: GPL-3.0-or-later
//
// Compares the screens with captures of real devices, pixel by pixel.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseScreen } from "../src/format.js";
import { SAMPLE_DATA } from "../src/measurements.js";
import { renderScreen } from "../src/render.js";
import { decodePNG } from "../tools/png.mjs";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const noSensor = undefined;
const withUSB = { battery: { level: 100, voltage: 4.8, externalPower: true, showVoltage: false } };
const status = (wifiRSSI) => ({ ...SAMPLE_DATA.status, wifiRSSI });

const s3 = { ...withUSB, status: status(-75), co2: 1811, temperature: 26.5, humidity: 44, pm1: 5, pm25: 5, pm4: 6, pm10: 6 };
const ttgo = { ...withUSB, status: status(-75), co2: 1041, temperature: 29.8, humidity: 41, pm1: noSensor, pm25: noSensor, pm4: noSensor, pm10: noSensor };

const CAPTURES = {
  "main-320x170": s3,
  "climate-320x170": s3,
  "particles-320x170": s3,
  "summary-320x170": { ...s3, co2: 1806, temperature: 26.1, pm25: 6 },
  "main-240x135": { ...ttgo, status: status(-85) },
  "climate-240x135": ttgo,
  "particles-240x135": { ...ttgo, status: status(-85), pm25: null },
  "summary-240x135": ttgo,
};

// The files of these screens align the humidity to the right, and the built-in screens reserve a fixed
// width for it. In 240x135, the same happens with the CO2 of the particles screen
function asBuiltIn(screen, humidity, co2X) {
  const places = { humidity: screen.width - (humidity < 99.5 ? 60 : 70) };
  if (screen.id === "particles" && screen.width === 240) places.co2 = co2X;
  const isMoved = ({ type, source, font }) => type === "value" && font === "small" && source in places;
  return screen.id === "summary" ? screen : { ...screen, items: screen.items.map((item) => (isMoved(item) ? { ...item, x: places[item.source], align: "left" } : item)) };
}

// The first captures are older than the "PM" and "2.5" next to the big value: then there was only "PM", in
// the place of "2.5"
const isLabel = (item) => item.type === "text" && item.source === "pm25";
function withOldLabel(screen) {
  const [top, bottom] = screen.items.filter(isLabel);
  assert.deepEqual([top.text, bottom.text], ["PM", "2.5"]);
  return { ...screen, items: screen.items.filter((item) => item !== top).map((item) => (item === bottom ? { ...top, y: bottom.y } : item)) };
}

for (const [name, data] of Object.entries(CAPTURES)) {
  test(name, () => {
    const [id, size] = name.split("-");
    const capture = decodePNG(file(`tests/captures/${name}.png`));
    const shown = { ...SAMPLE_DATA, ...data };
    let screen = asBuiltIn(parseScreen(file(`screens/${id}/${size}.json`).toString()), data.humidity, 86);
    if (id === "particles") {
      // The new label only changes its place
      const now = renderScreen(screen, shown);
      const { x, y } = screen.items.find(isLabel);
      screen = withOldLabel(screen);
      const before = renderScreen(screen, shown);
      const changed = before.pixels.reduce((list, color, i) => (color === now.pixels[i] ? list : [...list, [i % now.width, Math.floor(i / now.width)]]), []);
      if (data.pm25 !== undefined) assert.ok(changed.length > 0);
      for (const [column, row] of changed) assert.ok(column >= x && row >= y && row < y + 42, `${column}, ${row}`);
    }
    const surface = renderScreen(screen, shown);
    assert.deepEqual([capture.width, capture.height], [surface.width, surface.height]);

    const captured = Array.from(surface.pixels, (_, i) => {
      const [red, green, blue] = capture.data.subarray(i * 3, i * 3 + 3);
      return ((red >> 3) << 11) | ((green >> 2) << 5) | (blue >> 3);
    });
    // The T-Display-S3 gives the real colors. The TTGO T-Display loses the low bits of each color
    // when it is read, so there each color must always give the same captured color.
    const expected = new Map();
    if (size === "240x135") surface.pixels.forEach((color, i) => expected.has(color) || expected.set(color, captured[i]));
    const wrong = [];
    surface.pixels.forEach((color, i) => {
      if (captured[i] !== (expected.get(color) ?? color)) wrong.push([i % surface.width, Math.floor(i / surface.width)]);
    });
    assert.equal(wrong.length, 0, `${wrong.length} different pixels, the first one at ${wrong[0]}`);
    if (size === "240x135") {
      for (const [color, seen] of expected) {
        for (const [shift, bits] of [[11, 31], [5, 63], [0, 31]]) {
          assert.ok(Math.abs(((color >> shift) & bits) - ((seen >> shift) & bits)) / bits < 0.25, `color ${color.toString(16)} seen as ${seen.toString(16)}`);
        }
      }
    }
  });
}

// Several captures of a TTGO T-Display in one image: one screen in each row, and the same readings in
// each column. They have the real colors, except the red of some isolated pixels, lost when it is read
const COLUMNS = [
  { co2: 1000, humidity: 48 },
  { co2: 1000, humidity: 100 },
  { co2: 2505, humidity: 99 },
  { co2: null, temperature: null, humidity: null },
  { co2: 834, humidity: 48 },
  { co2: 834, humidity: 48 },
  { co2: 1000, humidity: 100 },
];
const ROWS = { main: [0, 1, 2, 3, 4, 5, 6], climate: [1, 3, 5], particles: [1, 3, 5], summary: [1, 3] };
const NOISE = 20; // Pixels of each capture

function compareSheet(name, columns, prepare) {
  const sheet = decodePNG(file(`tests/captures/${name}.png`));
  Object.entries(ROWS).forEach(([id, used], row) => {
    for (const column of used.filter((number) => columns.includes(number))) {
      const { screen, data } = prepare(parseScreen(file(`screens/${id}/240x135.json`).toString()), column);
      const { pixels } = renderScreen(screen, { ...SAMPLE_DATA, ...ttgo, status: status(-55), temperature: 22.5, ...COLUMNS[column], ...data });
      let noise = 0;
      pixels.forEach((color, i) => {
        const [x, y] = [i % 240, Math.floor(i / 240)];
        const start = ((row * 141 + y) * sheet.width + column * 246 + x) * 3;
        const [red, green, blue] = sheet.data.subarray(start, start + 3);
        const place = `${id}, column ${column}, at ${x},${y}`;
        assert.deepEqual([green >> 2, blue >> 3], [(color >> 5) & 63, color & 31], place);
        if (red >> 3 !== color >> 11) noise++;
      });
      assert.ok(noise <= NOISE, `${id}, column ${column}: ${noise} pixels with another red`);
    }
  });
}

test("screens read from files", () => compareSheet("files-ttgo", [0, 1, 2, 3, 4, 5, 6], (screen) => ({ screen, data: {} })));

// Without the column without readings, where the built-in screens do not show "--"
test("built-in screens, with the new label and 100% of humidity", () =>
  compareSheet("built-in-ttgo", [0, 1, 2, 4, 5, 6], (screen, column) => ({
    screen: asBuiltIn(screen, COLUMNS[column].humidity, column === 1 ? 81 : 86),
    // The setting of the particles was on without a sensor. The orange WiFi icon has a medium signal
    data: { pm25: screen.id === "particles" ? null : noSensor, status: status(screen.id === "main" && [1, 2, 4].includes(column) ? -65 : -55) },
  })));
