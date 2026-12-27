// SPDX-License-Identifier: GPL-3.0-or-later
//
// Reads the JSON file of a screen. THE FORMAT IS NOT FINAL: it follows the draft of issue 335 of
// CO2-Gadget, plus the additions listed in docs/format.md. This is the only module that knows the
// names used in the files: everything else works with the object that parseScreen() returns, so a
// change of format must only need changes here (and in the files of screens/).
//
// Result of parseScreen():
//   { id, name, author, license, description, display, width, height, background, items, warnings }
// Each item has a kind, x, y and what that kind needs. Colors are RGB565, or null for automatic.

import { COLORS, parseColor } from "./colors.js";
import { SOURCES } from "./measurements.js";

export const FORMAT_VERSION = 1;

export class FormatError extends Error {}

const MAX_POSITION = 1000;
const ALIGNMENTS = ["left", "center", "right"];

export function parseScreen(json) {
  if (typeof json === "string") {
    try {
      json = JSON.parse(json);
    } catch (error) {
      throw new FormatError(`Not a valid JSON file: ${error.message}`);
    }
  }
  if (!isObject(json)) throw new FormatError("The file must contain an object");
  if (json.format !== FORMAT_VERSION) throw new FormatError(`Unknown format: ${json.format}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(json.id)) throw new FormatError("id: only lowercase letters, digits and hyphens");
  if (json.display !== "tft") throw new FormatError(`Unknown display: ${json.display}`);
  if (!Array.isArray(json.size) || json.size.length !== 2 || !json.size.every((side) => Number.isInteger(side) && side > 0 && side <= MAX_POSITION)) {
    throw new FormatError("size must be [width, height]");
  }
  if (!Array.isArray(json.items)) throw new FormatError("items must be a list");

  const warnings = [];
  const items = [];
  json.items.forEach((item, index) => {
    const where = `items[${index}]`;
    if (!isObject(item)) throw new FormatError(`${where} must be an object`);
    if (!Object.hasOwn(READERS, item.type)) {
      warnings.push(`${where}: unknown type "${item.type}", not drawn`);
      return;
    }
    items.push(READERS[item.type](new Fields(item, where)));
  });

  const top = new Fields(json, "screen");
  return {
    id: json.id,
    name: top.text("name"),
    author: top.text("author"),
    license: top.text("license"),
    description: top.text("description", ""),
    display: json.display,
    width: json.size[0],
    height: json.size[1],
    background: top.color("background", COLORS.black),
    items,
    warnings,
  };
}

const READERS = {
  value(fields) {
    const big = fields.choice("font", ["big", "small"], "small") === "big";
    const common = { source: fields.choice("source", SOURCES), ...fields.position(), color: fields.color("color", null) };
    // Big: x, y are the right end and the bottom of the digits. Small: y is the top
    if (big) {
      if (fields.choice("align", ALIGNMENTS, "right") !== "right") throw new FormatError(`${fields.where}: the big font only supports "align": "right"`);
      return { kind: "bigValue", ...common };
    }
    return {
      kind: "smallValue",
      ...common,
      align: fields.choice("align", ALIGNMENTS, "left"),
      label: fields.text("label", null),
      icon: fields.flag("icon", true),
    };
  },
  units: (fields) => ({ kind: "units", source: fields.choice("source", SOURCES), ...fields.position(), color: fields.color("color", null) }),
  text: (fields) => ({
    kind: "text",
    text: fields.text("text"),
    ...fields.position(),
    align: fields.choice("align", ALIGNMENTS, "left"),
    color: fields.color("color", COLORS.white),
  }),
  icons: (fields) => ({ kind: "statusIcons", ...fields.position() }),
  battery: (fields) => ({ kind: "batteryIcon", ...fields.position() }),
  batteryVoltage: (fields) => ({ kind: "batteryVoltage", ...fields.position() }),
  line: (fields) => ({ kind: "line", ...fields.position(), x2: fields.integer("x2"), y2: fields.integer("y2"), color: fields.color("color", COLORS.white) }),
  rect: (fields) => ({
    kind: "rect",
    ...fields.position(),
    width: fields.integer("width"),
    height: fields.integer("height"),
    radius: fields.integer("radius", 0),
    fill: fields.flag("fill", false),
    color: fields.color("color", COLORS.white),
  }),
};

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

// Fields of an object, checked. Without a fallback, the field is required
class Fields {
  constructor(object, where) {
    this.object = object;
    this.where = where;
  }

  #read(name, fallback, isValid, expected) {
    const value = Object.hasOwn(this.object, name) ? this.object[name] : undefined;
    if (value === undefined && fallback !== undefined) return fallback;
    if (!isValid(value)) throw new FormatError(`${this.where}: ${name} must be ${expected}`);
    return value;
  }

  text(name, fallback) {
    return this.#read(name, fallback, (value) => typeof value === "string" && value.length <= 200, "a text");
  }

  flag(name, fallback) {
    return this.#read(name, fallback, (value) => typeof value === "boolean", "true or false");
  }

  integer(name, fallback) {
    return this.#read(name, fallback, (value) => Number.isInteger(value) && Math.abs(value) <= MAX_POSITION, "a whole number");
  }

  choice(name, choices, fallback) {
    return this.#read(name, fallback, (value) => choices.includes(value), `one of: ${choices.join(", ")}`);
  }

  color(name, fallback) {
    const value = this.#read(name, null, (text) => text === "auto" || parseColor(text) !== undefined, "a color");
    if (value === null) return fallback;
    if (value === "auto") {
      if (fallback !== null) throw new FormatError(`${this.where}: ${name} cannot be "auto"`);
      return null;
    }
    return parseColor(value);
  }

  position() {
    return { x: this.integer("x"), y: this.integer("y") };
  }
}
