// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { test } from "node:test";
import { CASES } from "../src/cases.js";
import { checkFiles, readScreens, report } from "../tools/check-screens.mjs";

const base = {
  format: 1, id: "a", name: "A", description: "Something", author: "Me", license: "MIT", display: "tft", size: [240, 135],
  items: [{ type: "text", text: "a", x: 0, y: 0 }],
};
const small = "a/240x135.json";
const encode = (json) => Buffer.from(typeof json === "string" ? json : JSON.stringify(json));
const check = (files) => checkFiles(Object.fromEntries(Object.entries(files).map(([path, json]) => [path, encode(json)])));
const messages = (files, level = "error") => check(files).filter((mistake) => mistake.level === level).map(({ path, message }) => `${path}: ${message}`);

test("the screens of the gallery have no errors, and its own designs no warnings", () => {
  const found = checkFiles(readScreens());
  assert.deepEqual(found.filter(({ level }) => level === "error"), []);
  const fromFirmware = ["main", "climate", "particles", "summary", "chart", "co2-tile", "room", "room-co2"];
  assert.deepEqual(found.filter(({ path }) => !fromFirmware.includes(path.split("/")[0])), []);
});

test("each mistake is found", () => {
  assert.deepEqual(check({ [small]: base, "a/320x170.json": { ...base, size: [320, 170] } }), []);
  const cases = [
    [{ [small]: "{" }, /JSON/],
    [{ [small]: { ...base, items: [] } }, /items/],
    [{ [small]: `\ufeff${JSON.stringify(base)}` }, /JSON/],
    [{ [small]: JSON.stringify(base).padEnd(4097) }, /4096/],
    [{ [small]: { ...base, background: null } }, /Schema/],
    [{ [small]: { ...base, id: "b" } }, /its folder is "a"/],
    [{ "a/320x170.json": base }, /size is 240x135/],
    [{ "a/200x201.json": base }, /path must be/],
    [{ "a.json": base }, /path must be/],
    [{ "A/240x135.json": base }, /path must be/],
    [{ "a/readme.txt": "hello" }, /path must be/],
    [{ [small]: { ...base, author: " " } }, /author is missing/],
    [{ [small]: { ...base, description: undefined } }, /description is missing/],
    [{ [small]: { ...base, license: undefined } }, /license must be/],
    [{ [small]: { ...base, license: "All rights reserved" } }, /license must be/],
    [{ [small]: base, "a/320x170.json": { ...base, size: [320, 170], author: "You" } }, /author is not the same/],
    [{ [small]: base, "b/240x135.json": { ...base, id: "b", name: "a " } }, /name is already used/],
  ];
  for (const [files, expected] of cases) {
    const found = messages(files);
    assert.ok(found.some((message) => expected.test(message)), `${expected}: ${found.join("; ")}`);
  }
  // Two folders with the same id: at least one does not match
  assert.equal(messages({ [small]: base, "b/240x135.json": base }).filter((message) => /its folder/.test(message)).length, 1);
});

test("texts that do not fit are warnings", () => {
  const warnings = (...items) => messages({ [small]: { ...base, items } }, "warning").join("; ");
  const co2 = { type: "value", source: "co2", x: 0, y: 0, font: "big" };
  const rect = { type: "rect", x: 0, y: 0, width: 200, height: 80, fill: true, color: "blue" };
  const text = { type: "text", text: "a", x: 20, y: 20 };
  assert.equal(warnings(rect, co2), "");
  assert.match(warnings({ ...co2, x: 60 }), /Item 1 goes outside.*High/);
  assert.match(warnings(co2, { ...text, x: 180 }), /Items 1 and 2 overlap.*High/);
  assert.match(warnings({ ...rect, width: 150 }, co2), /Items 1 and 2 overlap.*High/);
  assert.match(warnings(co2, { type: "line", x: 0, y: 40, x2: 239, y2: 40 }), /overlap/);
  assert.equal(warnings(text, rect), ""); // Hidden on purpose
  assert.equal(CASES.High.co2, 9999);
});

test("the texts of a file cannot write commands of GitHub Actions", () => {
  const mistake = { level: "error", path: "a\n::set-env,x:y", message: "50%\r\n::warning::x" };
  assert.equal(report(mistake, true), "::error file=screens/a%0A%3A%3Aset-env%2Cx%3Ay::50%25%0D%0A::warning::x");
  assert.ok(!/[\r\n]/.test(report(mistake, false)));
});
