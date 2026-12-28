// SPDX-License-Identifier: GPL-3.0-or-later
//
// What the editor needs to know about each type of item: its name, its properties and how it starts.
// format.js decides what is valid. To add a type to the editor, add it here (docs/editor.md).
//
// Each field has:
//   name      property of the file
//   label     text for the user
//   kind      "integer", "text", "choice", "flag" or "color"
//   default   what the device uses without the property. Without it, the property is compulsory
//   choices   for "choice", { value: text }
//   min, max  for "integer". max(item, screen) can depend on the rest
//   when      when(item) says if it can be used. If it is already in the file, it is always shown
//
// handles are the points that can be dragged to change the size: the properties for its x and its y

import { COLOR_NAMES, MONO_COLOR_NAMES } from "./format.js";
import { HISTORY_SOURCES, MAX_HOURS } from "./history.js";
import { SOURCES } from "./measurements.js";

const SOURCE_NAMES = { co2: "CO₂", temperature: "Temperature", humidity: "Humidity", pm1: "PM1", pm25: "PM2.5", pm4: "PM4", pm10: "PM10" };
const names = (sources) => Object.fromEntries(sources.map((source) => [source, SOURCE_NAMES[source] ?? source]));

const x = { name: "x", label: "X", kind: "integer", max: (item, screen) => screen.width };
const y = { name: "y", label: "Y", kind: "integer", max: (item, screen) => screen.height - 1 };
const source = { name: "source", label: "Measurement", kind: "choice", choices: names(SOURCES) };
const onlyWith = { ...source, label: "Only with the sensor of", default: "", choices: { "": "Always shown", ...source.choices } };
const autoColor = { name: "color", label: "Color", kind: "color", default: "auto" };
const color = { ...autoColor, default: "white" };
const align = { name: "align", label: "X is its", kind: "choice", default: "left", choices: { left: "Left end", center: "Center", right: "Right end" } };
const font = { name: "font", label: "Font", kind: "choice", default: "small", choices: { small: "Small", big: "Big, only digits", mini: "Mini" } };
const flag = (name, label, when) => ({ name, label, kind: "flag", default: false, when });

const hasHistory = ({ source }) => HISTORY_SOURCES.includes(source);
const hours = { name: "hours", label: "Hours at most", kind: "integer", min: 1, max: () => MAX_HOURS, default: MAX_HOURS };
const STAT_NAMES = { "": "Current value", min: "Lowest value", max: "Highest value", average: "Average", period: "Hours of the chart" };

const area = [
  { ...x, max: (item, screen) => screen.width - (item.width || 1) },
  { ...y, max: (item, screen) => screen.height - (item.height || 1) },
  { name: "width", label: "Width", kind: "integer", min: 1, max: (item, screen) => screen.width - (item.x || 0) },
  { name: "height", label: "Height", kind: "integer", min: 1, max: (item, screen) => screen.height - (item.y || 0) },
];

export const ITEM_TYPES = {
  value: {
    name: "Value",
    describe: (item) => `${SOURCE_NAMES[item.source] ?? "?"} ${Object.hasOwn(STAT_NAMES, item.stat ?? "") && item.stat ? STAT_NAMES[item.stat].toLowerCase() : "value"}`,
    start: { source: "co2", align: "center" },
    size: [0, 21],
    fields: [
      source,
      { name: "stat", label: "What it shows", kind: "choice", default: "", choices: STAT_NAMES, when: hasHistory },
      { ...hours, when: ({ stat }) => Boolean(stat) },
      font,
      { name: "label", label: "Text before it", kind: "text", default: "", when: ({ font }) => font !== "big" },
      flag("units", "With units", ({ font }) => font !== "big"),
      flag("icon", "With icon", ({ font, source }) => font !== "big" && ["temperature", "humidity"].includes(source)),
      x, y, align, autoColor,
    ],
  },
  units: {
    name: "Units",
    describe: (item) => `${SOURCE_NAMES[item.source] ?? "?"} units`,
    start: { source: "co2", align: "center" },
    size: [0, 21],
    fields: [source, font, x, y, align, autoColor],
  },
  text: {
    name: "Text",
    describe: (item) => `“${item.text ?? ""}”`,
    start: { text: "Text", align: "center" },
    size: [0, 21],
    fields: [{ name: "text", label: "Text", kind: "text" }, font, x, y, align, color, onlyWith],
  },
  line: {
    name: "Line",
    start: { x2: 60, y2: 0 },
    size: [60, 1],
    fields: [
      { ...x, label: "From X", max: (item, screen) => screen.width - 1 },
      { ...y, label: "From Y" },
      { ...x, name: "x2", label: "To X", max: (item, screen) => screen.width - 1 },
      { ...y, name: "y2", label: "To Y" },
      color, onlyWith,
    ],
    handles: [["x", "y"], ["x2", "y2"]],
  },
  rect: {
    name: "Rectangle",
    start: { width: 80, height: 30 },
    size: [80, 30],
    fields: [
      ...area,
      { name: "radius", label: "Corner radius", kind: "integer", default: 0, max: ({ width, height }) => Math.floor(Math.min(width, height) / 2) || 0 },
      flag("fill", "Filled"),
      color, onlyWith,
    ],
    handles: [["width", "height"]],
  },
  chart: {
    name: "Chart",
    describe: (item) => `${SOURCE_NAMES[item.source] ?? "?"} chart`,
    start: { source: "co2", width: 120, height: 50, fill: true },
    size: [120, 50],
    fields: [{ ...source, choices: names(HISTORY_SOURCES) }, ...area, hours, flag("fill", "Filled"), autoColor],
    handles: [["width", "height"]],
  },
  icons: { name: "Status icons", size: [120, 22], fields: [x, y] },
  battery: { name: "Battery", size: [34, 20], fields: [x, y] },
  batteryVoltage: { name: "Battery voltage", size: [60, 21], fields: [x, y], note: "The device only shows it if it is on in its preferences." },
};

export const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const typeOf = (item) => (isObject(item) && Object.hasOwn(ITEM_TYPES, item.type) ? ITEM_TYPES[item.type] : null);

// display is its type, as in displays.js. A color also has choices, and other: if it can be any other one
function fieldsOf(item, display) {
  return (typeOf(item)?.fields ?? []).map((field) => {
    if (field.name === "font" && display === "tft") return { ...field, choices: { ...field.choices, mini: "Mini, only “ppm”" } };
    if (field.kind !== "color") return field;
    if (display === "tft") {
      const hasAuto = field.default === "auto" || Boolean(item.source) || item.color === "auto";
      return { ...field, choices: colorChoices(COLOR_NAMES, hasAuto && "By its level"), other: true };
    }
    const isWarning = ["line", "rect"].includes(item.type) && item.source;
    return { ...field, default: "auto", choices: colorChoices(MONO_COLOR_NAMES, isWarning ? "Automatic, only while it is high" : "Automatic") };
  });
}

export const colorChoices = (names, auto) => ({ ...(auto && { auto }), ...Object.fromEntries(names.map((name) => [name, name])) });

export const findField = (item, name, display) => fieldsOf(item, display).find((field) => field.name === name);

// Fields to show for an item. None if its type is unknown
export const itemFields = (item, display) => fieldsOf(item, display).filter(({ name, when }) => !when || when(item) || Object.hasOwn(item, name));
export const itemHandles = (item) => typeOf(item)?.handles ?? [];
export const itemNote = (item) => typeOf(item)?.note ?? "";

export function describeItem(item) {
  const type = typeOf(item);
  return type ? (type.describe?.(item) ?? type.name) : "Unknown item";
}
