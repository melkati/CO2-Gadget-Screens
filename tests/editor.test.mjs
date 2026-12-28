// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { History, addItem, alignItems, blankScreen, checkScreen, dragHandle, duplicateItems, moveItems, openScreen, removeItems, reorderItems, screenText, setItemProperty } from "../src/document.js";
import { MAX_FILE_SIZE, MAX_ITEMS, SIZES, TYPES, parseScreen } from "../src/format.js";
import { ITEM_TYPES, describeItem, itemFields } from "../src/item-types.js";
import { itemBox } from "../src/render.js";
import { CASES } from "../src/cases.js";
import { readScreens } from "../tools/check-screens.mjs";

const files = Object.entries(readScreens()).map(([path, content]) => [path, content.toString("utf8").replaceAll("\r\n", "\n")]);
const withItems = (...items) => ({ ...blankScreen("240x135"), items });
const text = { type: "text", text: "a", x: 10, y: 10 };
const line = { type: "line", x: 10, y: 20, x2: 50, y2: 5 };
const rect = { type: "rect", x: 10, y: 10, width: 40, height: 20, radius: 10 };
const messages = (json) => checkScreen(json).errors.map(({ message }) => message);

test("opening and saving a file keeps everything", () => {
  for (const [path, content] of files) {
    const json = openScreen(content);
    assert.deepEqual(JSON.parse(screenText(json)), JSON.parse(content), path);
    assert.deepEqual(messages(json), [], path);
  }
  const strange = { ...withItems({ ...text, later: [1] }, 5, null, { type: "new" }), other: { a: [true, null] } };
  assert.deepEqual(openScreen(screenText(strange)), strange);
});

test("files that cannot be opened", () => {
  const cases = [["{", /JSON/], ["[]", /not a screen/], ["{}", /not a screen/], [JSON.stringify({ ...withItems(), format: 2 }), /format 1/], [JSON.stringify({ ...withItems(), size: [1, 2] }), /1×2/], [" ".repeat(70000), /too big/]];
  for (const [content, expected] of cases) assert.throws(() => openScreen(content), expected);
});

test("the editor finds the same first mistake as the device, and also the others", () => {
  const wrong = [
    { ...blankScreen("240x135") },
    { ...withItems(text), id: "A", name: "", background: "auto" },
    withItems({ ...text, x: 999 }, text, { type: "value", x: 0, y: 0 }, 5, { ...rect, radius: 99 }),
    withItems(...Array(9).fill({ ...text, text: "x".repeat(32) })),
    { ...withItems(text), extra: [[[[1]]]] },
    { ...withItems(text), description: "x".repeat(5000) },
  ];
  for (const json of wrong) {
    const checked = checkScreen(json);
    assert.throws(() => parseScreen(checked.text), { message: checked.errors[0].message });
  }
  const { errors, positions, screen } = checkScreen(wrong[2]);
  assert.deepEqual(errors.map(({ item, field }) => [item, field]), [[1, "x"], [3, "source"], [4, "type"], [5, "radius"]]);
  assert.deepEqual(positions, [1]);
  assert.equal(screen.items.length, 1);
});

test("a file that is too long is written without spaces", () => {
  const long = withItems(...Array(MAX_ITEMS).fill({ type: "value", source: "temperature", x: 100, y: 100, color: "#123456", align: "center" }));
  assert.ok(JSON.stringify(long, null, 1).length > MAX_FILE_SIZE);
  assert.deepEqual(messages(long), []);
  assert.deepEqual(openScreen(checkScreen(long).text), long);
});

test("every type of the format can be added in every size, and is valid", () => {
  assert.deepEqual(Object.keys(ITEM_TYPES).toSorted(), TYPES.toSorted());
  for (const size of SIZES) {
    let json = blankScreen(size);
    for (const type of [...TYPES, ...TYPES]) {
      const added = addItem(json, type);
      json = added.json;
      assert.deepEqual(added.selection, [json.items.length - 1]);
      assert.equal(typeof describeItem(json.items.at(-1)), "string");
    }
    assert.deepEqual(messages(json), []);
    assert.equal(new Set(json.items.map((item) => JSON.stringify(item))).size, json.items.length); // None on another
  }
});

test("the choices of the editor are valid, with the default values of the format", () => {
  for (const type of TYPES) {
    const { json } = addItem(blankScreen("320x170"), type);
    const [item] = json.items;
    for (const field of itemFields(item, "tft")) {
      if (field.default !== undefined && field.default !== "") {
        const explicit = { ...item, [field.name]: field.default };
        const implicit = Object.fromEntries(Object.entries(item).filter(([name]) => name !== field.name));
        assert.deepEqual(parseScreen({ ...json, items: [explicit] }), parseScreen({ ...json, items: [implicit] }), `${type} ${field.name}`);
      }
      if (field.kind === "integer") {
        const highest = field.max(item, { width: 320, height: 170 });
        const isValid = (value) => messages({ ...json, items: [{ ...item, [field.name]: value }] }).length === 0;
        assert.ok(isValid(highest) && isValid(field.min ?? 0), `${type} ${field.name}`);
        assert.ok(!isValid((field.min ?? 0) - 1), `${type} ${field.name}`);
        if (type !== "line" || field.name !== "x") assert.ok(!isValid(highest + 1), `${type} ${field.name}`); // x = width is valid, but out of sight
      }
      if (field.kind !== "choice") continue;
      for (const choice of Object.keys(field.choices)) {
        const found = messages(setItemProperty(json, 0, field.name, choice));
        if (field.name !== "font") assert.deepEqual(found, [], `${type} ${field.name} ${choice}`);
        else assert.ok(found.every((message) => message.includes("characters")), choice);
      }
    }
  }
});

test("a default value is not written", () => {
  assert.deepEqual(setItemProperty(withItems({ ...text, color: "red" }), 0, "color", "white").items, [text]);
  assert.deepEqual(setItemProperty(withItems(text), 0, "x", undefined).items, [{ type: "text", text: "a", y: 10 }]);
});

test("items move together and stay in the display", () => {
  const json = withItems(text, line, rect);
  assert.deepEqual(moveItems(json, [0, 1], 5, 2).items, [{ ...text, x: 15, y: 12 }, { ...line, x: 15, y: 22, x2: 55, y2: 7 }, rect]);
  const far = moveItems(json, [0, 1, 2], 999, 999);
  assert.deepEqual(messages(far), []);
  assert.deepEqual([far.items[1].x2, far.items[2].x], [239, 199]);
  assert.deepEqual(moveItems(json, [1], -999, -999).items[1], { ...line, x: 0, y: 15, x2: 40, y2: 0 });
  assert.deepEqual(moveItems(withItems({ ...text, x: 999 }), [0], -5, 0).items[0].x, 994); // From outside, only inwards
  assert.deepEqual(moveItems(withItems({ ...text, x: 999 }), [0], 5, 0).items[0].x, 999);
});

test("handles change the size inside the limits", () => {
  assert.deepEqual(dragHandle(withItems(rect), 0, ["width", "height"], 22, 999).items[0], { ...rect, width: 12, height: 125, radius: 6 });
  assert.deepEqual(dragHandle(withItems(rect), 0, ["width", "height"], -5, 0).items[0], { type: "rect", x: 10, y: 10, width: 1, height: 1 });
  assert.deepEqual(dragHandle(withItems(line), 0, ["x2", "y2"], 999, -9).items[0], { ...line, x2: 239, y2: 0 });
});

test("alignment with the display and between items", () => {
  const align = (json, selection, side) => {
    const { screen } = checkScreen(json);
    return alignItems(json, selection, selection.map((index) => itemBox(screen, screen.items[index], CASES.Normal)), side);
  };
  const json = withItems(text, rect, line);
  const boxOf = (changed, index) => itemBox(checkScreen(changed).screen, checkScreen(changed).screen.items[index], CASES.Normal);
  assert.deepEqual(align(json, [0], "right").items[0], { ...text, align: "right", x: 240 });
  assert.equal(boxOf(align(json, [1], "right"), 1).right, 240);
  assert.equal(boxOf(align(json, [1], "bottom"), 1).bottom, 135);
  assert.deepEqual(align(json, [1], "center").items[1].x, 100);
  const together = align(json, [0, 1, 2], "top");
  assert.deepEqual([0, 1, 2].map((index) => boxOf(together, index).top), [5, 5, 5]);
  assert.deepEqual(messages(together), []);
});

test("order, copies and deletion", () => {
  const items = ["a", "b", "c", "d"].map((letter, index) => ({ ...text, text: letter, x: index * 9 }));
  const letters = ({ json, selection }) => [json.items.map((item) => item.text).join(""), selection];
  const json = withItems(...items);
  assert.deepEqual(letters(reorderItems(json, [0, 1], 1)), ["cabd", [1, 2]]);
  assert.deepEqual(letters(reorderItems(json, [2, 3], 1)), ["abcd", [2, 3]]);
  assert.deepEqual(letters(reorderItems(json, [0, 2], -1)), ["acbd", [0, 1]]);
  assert.deepEqual(letters(removeItems(json, [0, 2])), ["bd", []]);
  assert.deepEqual(letters(duplicateItems(json, [1, 3])), ["abcdbd", [4, 5]]);
  const full = withItems(...Array(MAX_ITEMS).fill(text));
  assert.equal(duplicateItems(full, [0]).json, full);
  assert.equal(addItem(full, "text").json, full);
});

test("undo and redo", () => {
  const history = new History(0);
  history.change(1, "x");
  history.change(2, "x"); // The same step
  history.close();
  history.change(3, "x");
  history.undo();
  assert.equal(history.state, 2);
  history.undo();
  assert.deepEqual([history.state, history.canUndo, history.canRedo], [0, false, true]);
  history.undo();
  history.redo();
  assert.equal(history.state, 2);
  history.change(4);
  assert.equal(history.canRedo, false);
});
