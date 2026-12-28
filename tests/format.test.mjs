// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COLORS, blend } from "../src/colors.js";
import { FormatError, parseScreen } from "../src/format.js";
import { SAMPLE_DATA, SOURCES, measurementColor, measurementText } from "../src/measurements.js";
import { renderScreen } from "../src/render.js";
import { Surface } from "../src/surface.js";
import { buildIndex } from "../tools/build-index.mjs";
import { checkSchema } from "../tools/schema.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const schema = JSON.parse(read("docs/screen-v1.schema.json"));

const icons = { type: "icons", x: 0, y: 0 };
const base = { format: 1, id: "test", name: "Test", display: "tft", size: [240, 135], items: [icons] };
const value = { type: "value", source: "co2", x: 0, y: 0 };
const units = { ...value, type: "units" };
const text = { type: "text", text: "a", x: 0, y: 0 };
const line = { type: "line", x: 0, y: 0, x2: 9, y2: 9 };
const rect = { type: "rect", x: 0, y: 0, width: 20, height: 10 };
const withItems = (...items) => ({ ...base, items });
const without = (object, name) => Object.fromEntries(Object.entries(object).filter(([key]) => key !== name));
const repeat = (count, item) => Array(count).fill(item);

const isInSchema = (json) => checkSchema(schema, json).length === 0;
const pixels = (items, data = {}, top = {}) => renderScreen(parseScreen({ ...withItems(...items), ...top }), { ...SAMPLE_DATA, ...data });

test("index.json is up to date, and every screen is valid and can be drawn", () => {
  assert.equal(read("screens/index.json"), buildIndex());
  for (const { files } of JSON.parse(read("screens/index.json")).screens) {
    for (const path of Object.values(files)) {
      const file = read(`screens/${path}`);
      assert.deepEqual(checkSchema(schema, JSON.parse(file)), [], path);
      const surface = renderScreen(parseScreen(file));
      assert.ok(surface.pixels.some((pixel) => pixel !== surface.pixels[0]), path);
    }
  }
});

test("valid files", () => {
  const files = [
    base,
    { ...base, id: "-a-1-", name: "x".repeat(32), author: "x".repeat(64), license: "x".repeat(64), background: "#a0B1c2", extra: [1] },
    withItems(...repeat(32, icons)),
    withItems({ ...text, x: 240, y: 134 }),
    withItems({ ...text, text: "~ °" }, { ...text, text: "12.5-", font: "big" }, { ...text, text: "ppm", font: "mini" }),
    withItems({ ...value, font: "big", align: "center" }, { ...units, font: "mini" }, { ...value, label: "CO2 ", units: true }),
    withItems({ ...value, source: "humidity", icon: true }, { ...units, source: "pm10" }),
    withItems({ ...text, source: "pm25", color: "auto" }, { ...rect, source: "co2", color: "auto" }, { ...line, source: "co2", color: "auto" }),
    withItems({ ...rect, width: 240, height: 135, radius: 67, fill: true }, { ...rect, radius: 5 }),
    withItems(...repeat(7, { ...text, text: "x".repeat(32) }), { ...text, text: "x".repeat(24) }), // 256 bytes
    withItems(...repeat(7, { ...text, text: "x".repeat(32) }), { ...text, text: "°".repeat(12) }), // The same, with 2 bytes for each °
  ];
  for (const file of files) {
    parseScreen(file);
    assert.deepEqual(checkSchema(schema, file), []);
  }
});

test("the device and the schema reject the same files", () => {
  const top = {
    format: [undefined, 2, "1"],
    id: [undefined, "", "a_b", "Abc", "../x", "x".repeat(17), 5],
    name: [undefined, "", "x".repeat(33), 5],
    author: ["x".repeat(65), 5],
    license: ["x".repeat(65), false],
    display: [undefined, "lcd", "eink"],
    size: [undefined, [240], [135, 240], [240, 135, 1], "240x135", ["240", "135"], [240.5, 135], [true, 135], [[240], 135], { 0: 240, 1: 135 }],
    background: ["auto", "gray", "silver", "#12345", "#12345g", 0],
    items: [undefined, [], {}, repeat(33, icons)],
  };
  const items = {
    type: [{ x: 0, y: 0 }, { ...icons, type: "constructor" }, { ...icons, type: "voltage" }],
    x: [without(icons, "x"), { ...icons, x: -1 }, { ...icons, x: 1.5 }, { ...icons, x: "1" }, { ...icons, x: 321 }],
    y: [without(icons, "y"), { ...icons, y: 240 }],
    source: [without(value, "source"), without(units, "source"), { ...value, source: "radon" }, { ...text, source: "" }],
    font: [
      { ...text, font: "large" },
      { ...text, font: "big" },
      { ...text, font: "mini" },
      { ...value, font: "mini" },
      { ...value, font: "big", units: true },
      { ...value, font: "big", label: "" },
      { ...value, source: "humidity", font: "big", icon: true },
      { ...units, font: "big" },
      { ...units, source: "humidity", font: "mini" },
      { ...line, font: "big" },
    ],
    align: [{ ...text, align: "middle" }],
    color: [{ ...text, color: "auto" }, { ...rect, color: "auto" }, { ...text, color: "gray" }, { ...text, color: "constructor" }, { ...icons, color: 5 }],
    text: [without(text, "text"), { ...text, text: "" }, { ...text, text: "x".repeat(33) }, { ...text, text: "CO₂" }, { ...text, text: "a\n" }, { ...text, text: 5 }],
    label: [{ ...value, label: "ñ" }, { ...value, label: "x".repeat(33) }, { ...value, label: 5 }],
    units: [{ ...value, units: "yes" }],
    icon: [{ ...value, icon: true }, { ...value, source: "pm25", icon: true }, { ...value, icon: 1 }],
    x2: [without(line, "x2"), { ...line, x2: 320 }],
    y2: [without(line, "y2"), { ...line, y2: -1 }],
    width: [without(rect, "width"), { ...rect, width: 0 }, { ...rect, width: 321 }],
    height: [without(rect, "height"), { ...rect, height: 241 }],
    fill: [{ ...rect, fill: "true" }],
    radius: [{ ...rect, radius: -1 }, { ...rect, radius: 121 }, { ...rect, radius: "2" }],
  };
  const files = [
    ...Object.entries(top).flatMap(([field, values]) => values.map((wrong) => [field, undefined, wrong === undefined ? without(base, field) : { ...base, [field]: wrong }])),
    ...Object.entries(items).flatMap(([field, wrong]) => wrong.map((item) => [field, 2, withItems(icons, item)])),
  ];
  for (const [field, item, file] of files) {
    assert.throws(() => parseScreen(file), (error) => error instanceof FormatError && error.field === field && error.item === item, JSON.stringify(file));
    assert.ok(!isInSchema(file), `valid for the schema: ${JSON.stringify(file)}`);
  }
});

test("mistakes that the schema cannot find", () => {
  const files = {
    x: withItems({ ...icons, x: 241 }),
    y: withItems({ ...icons, y: 135 }),
    x2: withItems({ ...line, x2: 240 }),
    width: withItems({ ...rect, x: 230, width: 11 }),
    height: withItems({ ...rect, y: 130, height: 6 }),
    radius: withItems({ ...rect, radius: 6 }),
    name: { ...base, name: "ñ".repeat(17) },
    text: withItems({ ...text, text: "°".repeat(17) }),
    label: withItems(...repeat(7, { ...text, text: "x".repeat(32) }), { ...value, label: "x".repeat(25) }), // 257 bytes
    JSON: { ...withItems({ ...icons, extra: [1] }) },
  };
  for (const [field, file] of Object.entries(files)) {
    assert.throws(() => parseScreen(file), (error) => error instanceof FormatError && error.field === field, field);
    assert.ok(isInSchema(file), field);
  }
  for (const wrong of ["", "{", "[]", "null"]) assert.throws(() => parseScreen(wrong), FormatError);
  const file = JSON.stringify(base);
  parseScreen(file.padEnd(4096));
  assert.throws(() => parseScreen(file.padEnd(4097)), /4096 bytes/);
});

test("items without their sensor are not drawn, and without a reading they are --", () => {
  const blank = pixels([], {}, { items: [{ ...line, color: "black" }] }).pixels;
  const all = [value, units, text, line, rect, icons, { ...icons, type: "battery" }].map((item) => ({ ...item, source: "pm25" }));
  assert.deepEqual(pixels(all, { pm25: undefined }).pixels, blank);
  for (const source of ["co2", "temperature", "humidity", "pm25"]) {
    assert.deepEqual(pixels([{ ...value, source, color: "white" }], { [source]: null }).pixels, pixels([{ ...text, text: "--" }]).pixels);
  }
});

test("label, icon and units go with the value", () => {
  const data = { pm25: 8, humidity: 45 };
  for (const [align, x] of [["left", 3], ["center", 120], ["right", 240]]) {
    const place = { x, y: 9, align, color: "white" };
    assert.deepEqual(pixels([{ ...value, ...place, source: "pm25", label: "PM ", units: true }], data).pixels, pixels([{ ...text, ...place, text: "PM 8ug/m3" }]).pixels);
  }
  // The icon and its space are 18 pixels
  const drawn = pixels([{ ...value, source: "humidity", x: 50, y: 9, icon: true, units: true, color: "white" }], data);
  const alone = pixels([{ ...text, x: 68, y: 9, text: "45%" }]);
  for (let y = 0; y < 135; y++) for (let x = 68; x < 240; x++) assert.equal(drawn.get(x, y), alone.get(x, y));
  assert.ok(drawn.pixels.some((pixel, index) => pixel !== 0 && index % 240 < 68));
});

test("texts have the background of the rectangle below", () => {
  const tile = { ...rect, x: 10, y: 10, width: 100, height: 50, fill: true, color: "blue" };
  const corner = (item, x, y, ...below) => pixels([...below, item], {}, { background: "red" }).get(x, y);
  const label = { ...text, text: "l", y: 20 };
  assert.equal(corner({ ...label, x: 20 }, 20, 20, tile), COLORS.blue);
  assert.equal(corner({ ...label, x: 110, align: "right" }, 109, 20, tile), COLORS.blue);
  assert.equal(corner({ ...label, x: 20, y: 60 }, 20, 60, tile), COLORS.red);
  assert.equal(corner({ ...label, x: 20 }, 20, 20, { ...tile, fill: false }), COLORS.red);
  assert.equal(corner({ ...label, x: 20 }, 20, 20, tile, { ...tile, x: 15, width: 50, color: "green" }), COLORS.green);
  assert.equal(corner({ ...label, x: 20 }, 20, 20, { ...tile, source: "co2", color: "auto" }), COLORS.green); // 642 ppm
});

test("rounded rectangles are filled as in TFT_eSPI", () => {
  const rows = (radius) => {
    const surface = new Surface(12, 8);
    surface.fillRoundRect(0, 0, 12, 8, radius, 1);
    return Array.from({ length: 8 }, (_, y) => surface.pixels.subarray(y * 12, (y + 1) * 12).indexOf(1));
  };
  assert.deepEqual(rows(0), [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(rows(2), [1, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(rows(4), [3, 1, 1, 0, 0, 1, 1, 3]);
});

test("texts and colors follow the firmware", () => {
  assert.equal(measurementText("temperature", { temperature: 20, fahrenheit: true }), "68.0");
  assert.equal(measurementText("temperature", { temperature: 40, fahrenheit: true }), "104");
  assert.equal(measurementText("humidity", { humidity: 7 }), "7");
  for (const source of SOURCES) assert.equal(measurementColor(source, { ...SAMPLE_DATA, [source]: null }), COLORS.white);
  assert.equal(parseScreen({ ...base, background: "#101830" }).background, 0x10c6);
  assert.equal(blend(0, 0xffff, 0x1234), 0x1234);
  assert.equal(blend(128, 0x0000, 0xffff), 0x7bef);
});

test("the battery voltage is drawn when it is on", () => {
  const item = { type: "batteryVoltage", x: 20, y: 30 };
  const battery = { ...SAMPLE_DATA.battery, showVoltage: true };
  assert.ok(pixels([item]).pixels.every((pixel) => pixel === COLORS.black));
  assert.ok(pixels([item], { battery }).pixels.includes(COLORS.green));
  assert.ok(pixels([item], { battery: { ...battery, voltage: 3.5 } }).pixels.includes(COLORS.red));
});
