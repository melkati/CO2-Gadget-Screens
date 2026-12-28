// SPDX-License-Identifier: GPL-3.0-or-later
//
// Reads the JSON file of a screen, in format 1 (docs/format.md). It follows parseScreenFile() in
// CO2_Gadget_ScreenFile.h, so it must accept and reject the same files as the device. This is the
// only module that knows the names used in the files.
//
// Result of parseScreen():
//   { format, id, name, author, license, description, display, width, height, background, items }
// Each item has type, x, y and what that type needs. Colors are RGB565, or null for automatic.
//
// parseScreen() stops at the first mistake, as the device. inspectScreen() finds all of them, for the editor.

import { COLORS, parseHexColor } from "./colors.js";
import { HISTORY_SOURCES, MAX_HOURS, STATS } from "./history.js";
import { SOURCES } from "./measurements.js";

export const FORMAT_VERSION = 1;
export const MAX_FILE_SIZE = 4096; // Bytes
const MAX_NESTING = 3;
export const MAX_ITEMS = 32;
const MAX_TEXT = 32; // Bytes of each text or label
export const MAX_TEXTS = 256; // Bytes of all of them together, with one more for each one

export const SIZES = ["240x135", "320x170", "320x240"];
export const TYPES = ["icons", "battery", "batteryVoltage", "value", "units", "text", "line", "rect", "chart"];
export const FONTS = ["small", "big", "mini"];
export const ALIGNMENTS = ["left", "center", "right"];
export const COLOR_NAMES = ["black", "white", "lightgrey", "darkgrey", "red", "orange", "yellow", "green", "cyan", "skyblue", "blue", "magenta"];
const WITH_ICON = ["temperature", "humidity"];

// field is the name of the wrong property and item its position from 1, as the device says them
export class FormatError extends Error {
  constructor(message, field, item) {
    super(`${item ? `Item ${item}: ` : ""}${message}`);
    this.problem = message; // Without the number of the item
    this.field = field;
    this.item = item;
  }
}

// source: the text of the file, or the object already read from it
export function parseScreen(source) {
  let json = source;
  if (typeof source === "string") {
    if (byteLength(source) > MAX_FILE_SIZE) throw new FormatError(`The file has more than ${MAX_FILE_SIZE} bytes`, "file size");
    try {
      json = JSON.parse(source);
    } catch (error) {
      throw new FormatError(`Not a valid JSON file: ${error.message}`, "JSON");
    }
  }
  return readScreen(json, (read) => read(), { size: 0 });
}

// json: the object of the file, with a size of SIZES and a list of items. Returns
//   { screen, errors, positions, textBytes }
// screen has only the items without mistakes, and positions says where each one is in the file, from 0
export function inspectScreen(json) {
  const errors = [];
  const texts = { size: 0 };
  const screen = readScreen(json, (read, fallback) => {
    try {
      return read();
    } catch (error) {
      if (!(error instanceof FormatError)) throw error;
      errors.push(error);
      return fallback;
    }
  }, texts);
  const positions = screen.items.flatMap((item, index) => (item ? [index] : []));
  screen.items = screen.items.filter(Boolean);
  return { screen, errors, positions, textBytes: texts.size };
}

// attempt(read, fallback) decides what to do with a mistake
function readScreen(json, attempt, texts) {
  if (!isObject(json)) throw new FormatError("The file must contain an object", "JSON");
  attempt(() => {
    if (nesting(json) > MAX_NESTING) throw new FormatError("Too many objects or lists inside others", "JSON");
  });

  const top = new Fields(json);
  attempt(() => top.check("format", json.format === FORMAT_VERSION, `must be ${FORMAT_VERSION}`));
  const id = attempt(() => {
    const text = top.text("id", 16);
    top.check("id", /^[a-z0-9-]+$/.test(text), "can only have lowercase letters, digits and hyphens");
    return text;
  }, "");
  const name = attempt(() => top.text("name", 32), "");
  const author = attempt(() => top.text("author", 64, ""), "");
  const license = attempt(() => top.text("license", 64, ""), "");
  const display = attempt(() => top.choice("display", ["tft"]), "tft");
  const { size, items } = json;
  attempt(() => top.check("size", Array.isArray(size) && size.length === 2 && size.every(Number.isInteger) && SIZES.includes(size.join("x")), `must be one of: ${SIZES.join(", ")}`));
  const [width, height] = size;
  const background = attempt(() => {
    const color = top.color("background", COLORS.black);
    top.check("background", color !== null, 'cannot be "auto"');
    return color;
  }, COLORS.black);
  attempt(() => top.check("items", Array.isArray(items) && items.length >= 1 && items.length <= MAX_ITEMS, `must be a list of 1 to ${MAX_ITEMS} items`));

  return {
    format: json.format,
    id,
    name,
    author,
    license,
    description: typeof json.description === "string" ? json.description : "", // The device does not read it
    display,
    width,
    height,
    background,
    items: items.map((item, index) => attempt(() => readItem(new Fields(isObject(item) ? item : {}, index + 1), width, height, texts), null)),
  };
}

// In the same order as the device, to find the same mistake first
function readItem(fields, width, height, texts) {
  const type = fields.choice("type", TYPES);
  const x = fields.integer("x", 0, width);
  const y = fields.integer("y", 0, height - 1);
  const isMeasurement = ["value", "units", "chart"].includes(type);
  const source = fields.choice("source", SOURCES, isMeasurement ? undefined : null);
  const font = fields.choice("font", FONTS, "small");
  const align = fields.choice("align", ALIGNMENTS, "left");
  const color = fields.color("color", isMeasurement ? null : COLORS.white);
  fields.check("color", color !== null || source !== null, 'can only be "auto" with a source');
  const item = { type, x, y, source, font, align, color };

  if (type === "text") item.text = readText(fields, "text", undefined, texts);
  if (type === "value") item.label = readText(fields, "label", null, texts);
  const stat = type === "value" ? fields.choice("stat", STATS, null) : null;
  if (stat || type === "chart") {
    if (stat) item.stat = stat;
    item.hours = fields.integer("hours", 1, MAX_HOURS, MAX_HOURS);
    fields.check("source", HISTORY_SOURCES.includes(source), `must be one of: ${HISTORY_SOURCES.join(", ")}, the ones with history`);
  }
  if (type === "value") {
    item.units = fields.flag("units");
    item.icon = fields.flag("icon");
    fields.check("icon", !item.icon || WITH_ICON.includes(source), `is only for ${WITH_ICON.join(" and ")}`);
  }
  if (type === "line") {
    item.x2 = fields.integer("x2", 0, width - 1);
    item.y2 = fields.integer("y2", 0, height - 1);
  }
  if (type === "rect" || type === "chart") {
    item.width = fields.integer("width", 1, width - x);
    item.height = fields.integer("height", 1, height - y);
    item.fill = fields.flag("fill");
    if (type === "rect") item.radius = fields.integer("radius", 0, Math.floor(Math.min(item.width, item.height) / 2), 0);
  }
  fields.check("font", hasCharacters(item), `"${font}" does not have the characters of this item`);
  item.label ??= "";
  return item;
}

// The big font only has digits, point and hyphen, and the mini font only "m" and "p"
function hasCharacters({ type, font, source, text, label, units, icon }) {
  if (font === "small") return true;
  if (type === "text") return (font === "big" ? /^[0-9.-]+$/ : /^[mp]+$/).test(text);
  if (font === "big") return type === "value" && label === null && !units && !icon;
  return type === "units" && source === "co2";
}

function readText(fields, name, fallback, texts) {
  const text = fields.text(name, MAX_TEXT, fallback);
  if (text === null) return null;
  texts.size += byteLength(text) + 1;
  fields.check(name, texts.size <= MAX_TEXTS, `does not fit: all the texts together can have ${MAX_TEXTS} bytes, with one more for each one`);
  fields.check(name, /^[ -~°]*$/.test(text), "can only have the characters of ASCII and °");
  return text;
}

export const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
export const byteLength = (text) => new TextEncoder().encode(text).length;
const nesting = (value) => (typeof value === "object" && value !== null ? 1 + Object.values(value).reduce((most, inner) => Math.max(most, nesting(inner)), 0) : 0);

// Properties of an object, checked. Without a fallback, the property is compulsory
class Fields {
  constructor(object, item) {
    this.object = object;
    this.item = item;
  }

  check(name, isValid, problem) {
    if (!isValid) throw new FormatError(`${name} ${problem}`, name, this.item);
  }

  #read(name, fallback, isValid, expected) {
    const value = Object.hasOwn(this.object, name) ? this.object[name] : null;
    if (value === null && fallback !== undefined) return fallback;
    this.check(name, isValid(value), `must be ${expected}`);
    return value;
  }

  text(name, maxLength, fallback) {
    const isValid = (value) => typeof value === "string" && byteLength(value) <= maxLength && (value !== "" || fallback !== undefined);
    return this.#read(name, fallback, isValid, `a text of up to ${maxLength} bytes`);
  }

  flag(name) {
    return this.#read(name, false, (value) => typeof value === "boolean", "true or false");
  }

  integer(name, low, high, fallback) {
    return this.#read(name, fallback, (value) => Number.isInteger(value) && value >= low && value <= high, `a whole number from ${low} to ${high}`);
  }

  choice(name, choices, fallback) {
    return this.#read(name, fallback, (value) => choices.includes(value), `one of: ${choices.join(", ")}`);
  }

  color(name, fallback) {
    const isValid = (value) => value === "auto" || COLOR_NAMES.includes(value) || parseHexColor(value) !== undefined;
    const value = this.#read(name, fallback, isValid, `"auto", "#RRGGBB" or one of: ${COLOR_NAMES.join(", ")}`);
    if (typeof value !== "string") return value;
    return value === "auto" ? null : (COLORS[value] ?? parseHexColor(value));
  }
}
