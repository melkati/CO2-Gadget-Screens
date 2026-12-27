// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blend } from "../src/colors.js";
import { FormatError, parseScreen } from "../src/format.js";
import { SAMPLE_DATA, secondaryText } from "../src/measurements.js";
import { renderScreen } from "../src/render.js";
import { buildIndex } from "../tools/build-index.mjs";

const base = { format: 1, id: "test", name: "Test", author: "Me", license: "MIT", display: "tft", size: [240, 135], items: [] };
const withItems = (...items) => parseScreen({ ...base, items });

test("index.json is up to date, and every screen can be drawn", () => {
  const read = (path) => readFileSync(new URL(`../screens/${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.equal(read("index.json"), buildIndex());
  for (const { files } of JSON.parse(read("index.json")).screens) {
    for (const path of Object.values(files)) {
      const { pixels } = renderScreen(parseScreen(read(path)));
      assert.ok(pixels.some((pixel) => pixel !== 0), path);
    }
  }
});

test("wrong files are rejected", () => {
  for (const wrong of ["{", "[]", { ...base, format: 2 }, { ...base, id: "../x" }, { ...base, size: [240] }, { ...base, name: 5 }, { ...base, items: [null] }]) {
    assert.throws(() => parseScreen(wrong), FormatError);
  }
  assert.throws(() => withItems({ type: "value", source: "co2", x: 1.5, y: 0 }), /x must be a whole number/);
  assert.throws(() => withItems({ type: "value", source: "radon", x: 0, y: 0 }), /source must be one of/);
  assert.throws(() => withItems({ type: "text", text: "a", x: 0, y: 0, color: "auto" }), /cannot be "auto"/);
  assert.throws(() => withItems({ type: "text", text: "a", x: 0, y: 0, color: "constructor" }), /color must be/);
});

test("unknown items are skipped with a warning", () => {
  const screen = withItems({ type: "constructor", x: 0, y: 0 }, { type: "icons", x: 0, y: 0 });
  assert.equal(screen.items.length, 1);
  assert.equal(screen.warnings.length, 1);
});

test("values without their sensor are not drawn", () => {
  const screen = withItems({ type: "value", source: "pm25", x: 0, y: 0 });
  const isBlank = (pm25) => renderScreen(screen, { ...SAMPLE_DATA, pm25 }).pixels.every((pixel) => pixel === 0);
  assert.ok(isBlank(undefined));
  assert.ok(!isBlank(null)); // "PM --"
});

test("texts and colors follow the firmware", () => {
  assert.equal(secondaryText("temperature", { ...SAMPLE_DATA, temperature: 20, fahrenheit: true }), "68.0°F");
  assert.equal(secondaryText("humidity", { ...SAMPLE_DATA, humidity: 7 }), " 7%");
  assert.equal(blend(0, 0xffff, 0x1234), 0x1234);
  assert.equal(blend(128, 0x0000, 0xffff), 0x7bef);
});
