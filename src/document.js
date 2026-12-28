// SPDX-License-Identifier: GPL-3.0-or-later
//
// The file that the editor changes. It works with the object of the JSON file and not with the result
// of parseScreen(), so what the editor does not know is kept. No function changes its arguments.

import { DISPLAYS, defaultBackground } from "./displays.js";
import { FORMAT_VERSION, FormatError, MAX_FILE_SIZE, MAX_ITEMS, SIZES, byteLength, inspectScreen } from "./format.js";
import { ITEM_TYPES, findField, isObject, itemFields } from "./item-types.js";

const MAX_OPEN = 65536; // Bytes. Bigger than what the device accepts, to be able to reduce it here
const POSITIONS = ["x", "y", "x2", "y2"];

export const screenSize = (json) => ({ width: json.size[0], height: json.size[1] });

export const displayType = (json) => DISPLAYS[json.size.join("x")].type;

export function blankScreen(size) {
  const { type } = DISPLAYS[size];
  return { format: FORMAT_VERSION, id: "my-screen", name: "My screen", author: "", license: "CC-BY-4.0", display: type, size: size.split("x").map(Number), background: defaultBackground(type), items: [] };
}

// Text of a file to its object. It can have mistakes, if the editor can show and correct them
export function openScreen(text) {
  if (byteLength(text) > MAX_OPEN) throw new Error("The file is too big to be a screen.");
  let json;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(`It is not a valid JSON file: ${error.message}`);
  }
  if (!isObject(json) || !Array.isArray(json.items) || !Array.isArray(json.size)) throw new Error("It is not a screen of the CO₂ Gadget.");
  if (json.format !== FORMAT_VERSION) throw new Error(`This editor only reads format ${FORMAT_VERSION}, and the file says ${JSON.stringify(json.format)}.`);
  if (!SIZES.includes(json.size.join("x"))) throw new Error(`Its size is ${json.size.join("×")}, and this editor only has ${SIZES.join(", ")}.`);
  return json;
}

// Text of the file: an item in each line, as in screens/. Without spaces if it would not fit
export function screenText(json) {
  const inline = (value) => {
    if (Array.isArray(value)) return `[${value.map(inline).join(", ")}]`;
    if (!isObject(value)) return JSON.stringify(value);
    const properties = Object.entries(value).map(([name, inner]) => `${JSON.stringify(name)}: ${inline(inner)}`);
    return properties.length ? `{ ${properties.join(", ")} }` : "{}";
  };
  const lines = Object.entries(json).map(([name, value]) => {
    const isList = name === "items" && Array.isArray(value) && value.length;
    return `  ${JSON.stringify(name)}: ${isList ? `[\n${value.map((item) => `    ${inline(item)}`).join(",\n")}\n  ]` : inline(value)}`;
  });
  const text = `{\n${lines.join(",\n")}\n}\n`;
  return byteLength(text) <= MAX_FILE_SIZE ? text : JSON.stringify(json);
}

// inspectScreen() with the text of the file and its bytes. Without errors, the device accepts it
export function checkScreen(json) {
  const text = screenText(json);
  const bytes = byteLength(text);
  const result = inspectScreen(json);
  if (bytes > MAX_FILE_SIZE) result.errors.unshift(new FormatError(`The file has more than ${MAX_FILE_SIZE} bytes`, "file size"));
  return { ...result, text, bytes };
}

// A property with its default value, or undefined, is taken out of the file
export function setProperty(object, name, value, fallback) {
  const changed = isObject(object) ? { ...object } : {};
  if (value === undefined || value === fallback) delete changed[name];
  else changed[name] = value;
  return changed;
}

const withItems = (json, items) => ({ ...json, items });

// Another type of display has other colors: they go back to the automatic ones
export function setSize(json, size) {
  const { type } = DISPLAYS[size];
  const changed = { ...json, display: type, size: size.split("x").map(Number) };
  if (type === displayType(json)) return changed;
  delete changed.background;
  return withItems(changed, json.items.map((item) => (isObject(item) ? setProperty(item, "color") : item)));
}

export function setItemProperty(json, index, name, value) {
  const fallback = findField(json.items[index], name, displayType(json))?.default;
  return withItems(json, json.items.map((item, position) => (position === index ? setProperty(item, name, value, fallback) : item)));
}

// These return { json, selection }, with the positions of the items that must be selected

export function addItem(json, type) {
  if (json.items.length >= MAX_ITEMS) return { json, selection: [] };
  const { width, height } = screenSize(json);
  const { start = {}, size } = ITEM_TYPES[type];
  const item = { type, x: Math.round((width - size[0]) / 2), y: Math.round((height - size[1]) / 2), ...start };
  if (type === "line") Object.assign(item, { x2: item.x + start.x2, y2: item.y + start.y2 });
  const selection = [json.items.length];
  return { json: separate(withItems(json, [...json.items, item]), selection), selection };
}

export function duplicateItems(json, selection) {
  const copies = selection.map((index) => structuredClone(json.items[index]));
  if (json.items.length + copies.length > MAX_ITEMS) return { json, selection };
  const added = copies.map((_, index) => json.items.length + index);
  return { json: separate(withItems(json, [...json.items, ...copies]), added), selection: added };
}

// Moves the new items until none is exactly on another one
function separate(json, added) {
  const isOnAnother = () => added.some((index) => json.items.some((other, position) => !added.includes(position) && ["type", "x", "y"].every((name) => other?.[name] === json.items[index]?.[name])));
  for (let step = 0; step < MAX_ITEMS && isOnAnother(); step++) json = moveItems(json, added, 6, 6);
  return json;
}

export const removeItems = (json, selection) => ({ json: withItems(json, json.items.filter((_, index) => !selection.includes(index))), selection: [] });

// step: 1 to draw them later, over the others, or -1 to draw them before
export function reorderItems(json, selection, step) {
  const items = [...json.items];
  const moved = [];
  for (const index of selection.toSorted((a, b) => (b - a) * step)) {
    const target = index + step;
    const canMove = target >= 0 && target < items.length && !moved.includes(target);
    if (canMove) [items[index], items[target]] = [items[target], items[index]];
    moved.push(canMove ? target : index);
  }
  return { json: withItems(json, items), selection: moved.toSorted((a, b) => a - b) };
}

// Moves the items together, as far as all of them can
export function moveItems(json, selection, dx, dy) {
  const screen = screenSize(json);
  const steps = { x: dx, y: dy };
  const positions = selection.flatMap((index) => itemFields(json.items[index], displayType(json)).filter(({ name }) => POSITIONS.includes(name) && Number.isInteger(json.items[index][name])).map((field) => ({ index, field })));
  for (const { index, field } of positions) {
    const item = json.items[index];
    const axis = field.name[0];
    const lowest = Math.min(0, -item[field.name]);
    const highest = Math.max(0, field.max(item, screen) - item[field.name]);
    steps[axis] = Math.min(highest, Math.max(lowest, steps[axis]));
  }
  const items = [...json.items];
  for (const { index, field } of positions) items[index] = { ...items[index], [field.name]: items[index][field.name] + steps[field.name[0]] };
  return withItems(json, items);
}

// Moves a handle of item-types.js to a point
export function dragHandle(json, index, handle, x, y) {
  const screen = screenSize(json);
  let item = { ...json.items[index] };
  [x, y].forEach((point, axis) => {
    const field = findField(item, handle[axis], displayType(json));
    const isLength = !POSITIONS.includes(field.name);
    const value = isLength ? point - item["xy"[axis]] : point;
    item[field.name] = Math.max(field.min ?? 0, Math.min(field.max(item, screen), Math.round(value)));
  });
  const radius = findField(item, "radius", displayType(json));
  if (radius && item.radius) item = setProperty(item, "radius", Math.min(item.radius, radius.max(item)), 0);
  return withItems(json, json.items.map((other, position) => (position === index ? item : other)));
}

// side: "left", "center", "right", "top", "middle" or "bottom". boxes has the place of each selected
// item, as itemBox(). One item goes to the side of the display, and several to the side of all of them
export function alignItems(json, selection, boxes, side) {
  const { width, height } = screenSize(json);
  const placed = selection.map((index, order) => ({ index, box: boxes[order] })).filter(({ box }) => box);
  if (!placed.length) return json;
  const all = placed.map(({ box }) => box);
  const target =
    placed.length === 1
      ? { left: 0, top: 0, right: width, bottom: height }
      : { left: Math.min(...all.map(({ left }) => left)), top: Math.min(...all.map(({ top }) => top)), right: Math.max(...all.map(({ right }) => right)), bottom: Math.max(...all.map(({ bottom }) => bottom)) };
  const middle = (box) => [Math.floor((box.left + box.right) / 2), Math.floor((box.top + box.bottom) / 2)];
  for (const { index, box } of placed) {
    // A text keeps its side when its value has another length
    if (["left", "center", "right"].includes(side) && findField(json.items[index], "align", displayType(json))) {
      json = setItemProperty(json, index, "align", side);
      json = setItemProperty(json, index, "x", Math.max(0, Math.min(width, side === "center" ? middle(target)[0] : target[side])));
      continue;
    }
    const dx = { left: target.left - box.left, center: middle(target)[0] - middle(box)[0], right: target.right - box.right }[side] ?? 0;
    const dy = { top: target.top - box.top, middle: middle(target)[1] - middle(box)[1], bottom: target.bottom - box.bottom }[side] ?? 0;
    json = moveItems(json, [index], dx, dy);
  }
  return json;
}

// Undo and redo. The states are { json, selection }
export class History {
  static #LIMIT = 200;
  #past = [];
  #future = [];
  #key = null;

  constructor(state) {
    this.state = state;
  }

  get canUndo() {
    return this.#past.length > 0;
  }

  get canRedo() {
    return this.#future.length > 0;
  }

  // Changes in a row with the same key are one step, until close()
  change(state, key = null) {
    if (key === null || key !== this.#key) {
      this.#past.push(this.state);
      if (this.#past.length > History.#LIMIT) this.#past.shift();
    }
    this.#key = key;
    this.#future = [];
    this.state = state;
  }

  close() {
    this.#key = null;
  }

  undo() {
    this.#go(this.#past, this.#future);
  }

  redo() {
    this.#go(this.#future, this.#past);
  }

  #go(from, to) {
    if (!from.length) return;
    to.push(this.state);
    this.state = from.pop();
    this.#key = null;
  }
}
