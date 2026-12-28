// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COLORS } from "../src/colors.js";
import { parseScreen } from "../src/format.js";
import { historyChart, historyStat, sampleHistory } from "../src/history.js";
import { SAMPLE_DATA } from "../src/measurements.js";
import { renderScreen } from "../src/render.js";
import { checkSchema } from "../tools/schema.mjs";

const schema = JSON.parse(readFileSync(new URL("../docs/screen-v1.schema.json", import.meta.url), "utf8"));
const file = (...items) => ({ format: 1, id: "test", name: "Test", display: "tft", size: [240, 135], items });
const chart = { type: "chart", source: "co2", x: 10, y: 20, width: 60, height: 50 };
const stat = { type: "value", source: "co2", stat: "max", x: 0, y: 0 };
const withHistory = (co2, more) => ({ ...SAMPLE_DATA, history: { co2 }, ...more });
const repeat = (count, value) => Array(count).fill(value);

test("charts and statistics: valid and wrong files", () => {
  for (const item of [chart, { ...chart, source: "pm25", hours: 1, fill: true, color: "red" }, { ...chart, x: 0, y: 0, width: 240, height: 135, hours: 24 }, stat, { ...stat, stat: "period", hours: 8, units: true, label: "In ", source: "pm25" }, { ...stat, font: "big" }]) {
    parseScreen(file(item));
    assert.deepEqual(checkSchema(schema, file(item)), []);
  }
  const { source, ...withoutSource } = chart;
  const wrong = [[withoutSource, "source"], [{ ...chart, source: "humidity" }, "source"], [{ ...stat, source: "pm10" }, "source"], [{ ...chart, hours: 0 }, "hours"], [{ ...chart, hours: 25 }, "hours"], [{ ...stat, stat: "last" }, "stat"]];
  for (const [item, field] of wrong) {
    assert.throws(() => parseScreen(file(item)), { field });
    assert.notDeepEqual(checkSchema(schema, file(item)), []);
  }
  assert.throws(() => parseScreen(file({ ...chart, width: 231 })), { field: "width" });
});

test("the period grows with the history, up to its limit", () => {
  const period = (minutes, hours = 24) => historyStat("co2", "period", hours, withHistory(repeat(minutes, 500)));
  assert.deepEqual([0, 60, 61, 121, 241, 481, 961, 1440].map((minutes) => period(minutes)), [1, 1, 2, 4, 8, 16, 24, 24]);
  assert.deepEqual([period(1440, 6), period(100, 1)], [6, 1]);
});

test("statistics only of their period, without the gaps", () => {
  const data = withHistory([...repeat(1380, 2000), ...repeat(58, 500), null, 601]);
  const stats = (hours) => ["min", "max", "average"].map((name) => historyStat("co2", name, hours, data));
  assert.deepEqual(stats(1), [500, 601, 502]);
  assert.deepEqual(stats(24), [500, 2000, 1939]);
  assert.deepEqual(historyStat("co2", "max", 24, withHistory([null, null])), null);
  assert.deepEqual(historyStat("pm25", "min", 24, data), null);
});

test("columns, scale and limits of a chart", () => {
  const item = { source: "co2", hours: 1, width: 60, height: 50, fill: true };
  const { columns, limits } = historyChart(item, withHistory([null, 400, 700, 1200, 300]));
  assert.deepEqual(columns.slice(-5).map(({ end }) => end), [0, 1, 19, 50, 1]);
  assert.equal(columns[0].end, 0); // Before the first value
  assert.deepEqual(limits, [18, 36]); // 700 and 1000 between 400 and 1200
  assert.equal(historyChart(item, withHistory([1201])).columns.at(-1).end, 1 + Math.floor((801 * 49) / 1200)); // Up to 1600
  assert.equal(historyChart({ ...item, width: 6 }, withHistory([...repeat(5, 500), 900, ...repeat(4, 500)])).columns.at(-1).value, 900); // The peak of its minutes
  const line = historyChart({ ...item, fill: false }, withHistory([400, 1200, 800]));
  assert.deepEqual(line.columns.slice(-3).map(({ first, end }) => [first, end]), [[0, 1], [0, 50], [23, 50]]);
});

test("a chart is drawn with the color of each value, over its background", () => {
  const draw = (item, data, ...before) => renderScreen(parseScreen(file(...before, { ...chart, hours: 1, ...item })), data);
  const data = withHistory([null, 500, 800, 1100]);
  const drawn = draw({ fill: true }, data);
  assert.deepEqual([66, 67, 68, 69].map((x) => drawn.get(x, 69)), [COLORS.black, COLORS.green, COLORS.orange, COLORS.red]);
  assert.equal(draw({ color: "blue" }, data).get(69, 20 + 50 - 43), COLORS.blue);
  assert.equal(drawn.get(10, 69 - 18), COLORS.darkgrey); // The dotted line of 700 ppm
  assert.equal(drawn.get(11, 69 - 18), COLORS.black);
  const box = { type: "rect", x: 0, y: 0, width: 240, height: 135, fill: true, color: "blue" };
  assert.equal(draw({}, data, box).get(11, 30), COLORS.blue);
  assert.ok(draw({ source: "pm25" }, { ...data, pm25: undefined }).pixels.every((pixel) => pixel === COLORS.black)); // No sensor
});

test("texts of the statistics", () => {
  const same = (first, second, data) => assert.deepEqual(renderScreen(parseScreen(file(first)), data).pixels, renderScreen(parseScreen(file(second)), data).pixels);
  const text = { type: "text", x: 0, y: 0 };
  const data = withHistory([500, 1100]);
  same({ ...stat, label: "Max ", units: true }, { ...text, text: "Max 1100ppm", color: "red" }, data);
  same({ ...stat, stat: "period", units: true }, { ...text, text: "1 h" }, data);
  same({ ...stat, stat: "min" }, { ...text, text: "--" }, withHistory([]));
});

test("the sample history ends with the current value", () => {
  assert.equal(sampleHistory(642, 430, 1180).length, 1440);
  assert.equal(sampleHistory(642, 430, 1180, 100).at(-1), 642);
});
