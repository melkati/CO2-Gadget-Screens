// SPDX-License-Identifier: GPL-3.0-or-later
//
// Displays of one color: e-ink and OLED.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COLORS } from "../src/colors.js";
import { DISPLAYS } from "../src/displays.js";
import { addItem, blankScreen, checkScreen, displayType, setItemProperty, setSize } from "../src/document.js";
import { TYPES, parseScreen } from "../src/format.js";
import { itemFields } from "../src/item-types.js";
import { SAMPLE_DATA } from "../src/measurements.js";
import { itemBox, renderScreen } from "../src/render.js";
import { checkSchema } from "../tools/schema.mjs";

const { black: BLACK, white: WHITE } = COLORS;
const schema = JSON.parse(readFileSync(new URL("../docs/screen-v1.schema.json", import.meta.url), "utf8"));
const file = (display, size, ...items) => ({ format: 1, id: "test", name: "Test", display, size, items });
const eink = (...items) => file("eink", [250, 122], ...items);
const oled = (...items) => file("oled", [128, 64], ...items);
const draw = (json, data = {}) => renderScreen(parseScreen(json), { ...SAMPLE_DATA, ...data });
const at = (surface, x, y) => surface.pixels[y * surface.width + x];
const count = (surface, color) => surface.pixels.filter((pixel) => pixel === color).length;

const co2 = { type: "value", source: "co2", x: 20, y: 20 };
const text = { type: "text", text: "Hello", x: 20, y: 20 };
const rect = { type: "rect", x: 10, y: 10, width: 60, height: 40, fill: true };

test("the reader and the schema accept the same files", () => {
  const right = [eink(co2), oled(co2), file("eink", [200, 200], text), { ...eink({ ...text, color: "white" }), background: "black" }, { ...oled({ ...text, color: "auto" }), background: "white" }, eink({ ...text, font: "mini" })];
  for (const json of right) {
    parseScreen(json);
    assert.deepEqual(checkSchema(schema, json), []);
  }
  const wrong = [
    [file("eink", [240, 135], co2), "display"],
    [file("eink", [128, 64], co2), "display"],
    [file("oled", [250, 122], co2), "display"],
    [file("tft", [128, 64], co2), "display"],
    [eink({ ...co2, color: "red" }), "color"],
    [oled({ ...co2, color: "#ffffff" }), "color"],
    [{ ...oled(co2), background: "blue" }, "background"],
  ];
  for (const [json, field] of wrong) {
    assert.throws(() => parseScreen(json), { field });
    assert.notDeepEqual(checkSchema(schema, json), [], JSON.stringify(json));
  }
});

test("the background, and the automatic color against what is below", () => {
  for (const [json, background] of [[eink(text), WHITE], [oled(text), BLACK], [{ ...eink(text), background: "black" }, BLACK]]) {
    const surface = draw(json);
    assert.equal(at(surface, 0, 0), background);
    assert.ok(count(surface, background === BLACK ? WHITE : BLACK) > 20);
    assert.equal(count(surface, BLACK) + count(surface, WHITE), surface.pixels.length);
  }
  for (const make of [eink, oled]) {
    const below = draw(make(rect));
    const written = draw(make(rect, text));
    assert.ok(written.pixels.some((pixel, index) => pixel !== below.pixels[index]));
  }
});

test("a high value is drawn inverted, with its margin", () => {
  for (const [make, normal, inverted] of [[eink, WHITE, BLACK], [oled, BLACK, WHITE]]) {
    for (const [item, value, isInverted] of [
      [co2, { co2: 642 }, false],
      [co2, { co2: 9999 }, true],
      [{ ...co2, color: "auto" }, { co2: 9999 }, true],
      [{ ...co2, color: make === eink ? "black" : "white" }, { co2: 9999 }, false],
      [{ ...co2, source: "pm25" }, { pm25: 37 }, false],
      [{ ...co2, source: "pm25" }, { pm25: 38 }, true],
      [{ ...co2, source: "temperature" }, { temperature: 45 }, false],
      [{ ...text, source: "co2" }, { co2: 9999 }, true],
      [text, { co2: 9999 }, false],
    ]) {
      const json = make(item);
      assert.equal(at(draw(json, value), 20, 19), isInverted ? inverted : normal, JSON.stringify([item, value]));
      const screen = parseScreen(json);
      assert.equal(itemBox(screen, screen.items[0], { ...SAMPLE_DATA, ...value }).margin, isInverted ? 2 : 0);
    }
  }
  const big = parseScreen(eink({ ...co2, font: "big" }));
  assert.equal(itemBox(big, big.items[0], { ...SAMPLE_DATA, co2: 9999 }).margin, 5);
});

test("a warning rectangle is only there with a high value, and its text is not inverted again", () => {
  const warning = { ...rect, source: "co2" };
  assert.equal(at(draw(eink(warning), { co2: 642 }), 12, 12), WHITE);
  assert.equal(at(draw(eink(warning), { co2: 9999 }), 12, 12), BLACK);
  assert.equal(at(draw(eink(warning, co2), { co2: 9999 }), 20, 19), BLACK);
  assert.equal(at(draw(eink(rect, co2), { co2: 9999 }), 20, 19), WHITE);
});

test("the statistics look at their own number", () => {
  const history = { co2: [600, 9000, 700], pm25: [] };
  const isInverted = (stat) => at(draw(eink({ ...co2, stat }), { co2: 700, history }), 20, 19) === BLACK;
  assert.deepEqual(["max", "min", "period"].map(isInverted), [true, false, false]);
});

test("sizes of the texts", () => {
  const boxOf = (json, data = {}) => {
    const screen = parseScreen(json);
    const { left, right, top, bottom } = itemBox(screen, screen.items[0], { ...SAMPLE_DATA, ...data });
    return [right - left, bottom - top];
  };
  assert.deepEqual(boxOf(oled({ ...text, text: "ab12" })), [24, 11]); // 6 for each character
  assert.deepEqual(boxOf(oled({ ...co2, font: "big", x: 0, y: 0 }), { co2: 1234 }), [128, 42]);
  assert.deepEqual(boxOf(eink({ ...co2, font: "big", x: 0 }), { co2: 1234 }), [208, 66]);
  assert.deepEqual(boxOf(eink({ ...co2, font: "big", source: "temperature" }), { temperature: -1.5 }), [26 + 52 + 17 + 52, 66]);
  assert.equal(boxOf(eink({ ...text, text: "a°" }))[0] - boxOf(eink({ ...text, text: "a" }))[0], 6);
});

test("the chart has one color, and dotted limits also on the filled part", () => {
  const history = { co2: Array(240).fill(1900), pm25: [] };
  const chart = { type: "chart", source: "co2", x: 0, y: 0, width: 128, height: 64, hours: 4 };
  const line = draw(oled(chart), { co2: 1900, history });
  const filled = draw(oled({ ...chart, fill: true }), { co2: 1900, history });
  assert.ok(count(filled, WHITE) > count(line, WHITE) * 5);
  const dotted = Array.from({ length: 64 }, (_, y) => y).filter((y) => at(filled, 64, y) === BLACK && at(filled, 65, y) === WHITE);
  assert.equal(dotted.length, 2);
});

test("the editor has only the colors of the display, and changes them with its type", () => {
  for (const size of Object.keys(DISPLAYS).filter((name) => DISPLAYS[name].type !== "tft")) {
    const type = displayType(blankScreen(size));
    for (const itemType of TYPES) {
      const { json } = addItem(blankScreen(size), itemType);
      for (const field of itemFields(json.items[0], type)) {
        if (field.name !== "color") continue;
        assert.deepEqual(Object.keys(field.choices).toSorted(), ["auto", "black", "white"], itemType);
        for (const choice of Object.keys(field.choices)) assert.deepEqual(checkScreen(setItemProperty(json, 0, "color", choice)).errors, []);
      }
    }
  }
  const color = { ...blankScreen("240x135"), items: [{ ...text, color: "red" }] };
  const mono = setSize(color, "250x122");
  assert.deepEqual([mono.display, mono.size, mono.background, mono.items], ["eink", [250, 122], undefined, [text]]);
  assert.deepEqual(checkScreen(mono).errors, []);
  assert.deepEqual(setSize(color, "320x170").items, color.items);
  assert.equal(setSize(mono, "128x64").display, "oled");
});
