// SPDX-License-Identifier: GPL-3.0-or-later
//
// The page of the editor. document.js changes the file, format.js checks it and render.js draws it.
// editor.html?screen=co2-wall&size=240x135 starts with a screen of the gallery.

import { CASES } from "./cases.js";
import { COLORS } from "./colors.js";
import { DISPLAYS, defaultBackground } from "./displays.js";
import { History, addItem, alignItems, blankScreen, checkScreen, displayType, dragHandle, duplicateItems, moveItems, openScreen, removeItems, reorderItems, screenSize, screenText, setItemProperty, setProperty, setSize } from "./document.js";
import { COLOR_NAMES, MAX_FILE_SIZE, MAX_ITEMS, MAX_TEXTS, MONO_COLOR_NAMES, parseScreen } from "./format.js";
import { ITEM_TYPES, colorChoices, describeItem, itemFields, itemHandles, itemNote } from "./item-types.js";
import { checkLayout } from "./layout.js";
import { LICENSES } from "./licenses.js";
import { itemBox, paintScreen } from "./render.js";

const MAX_WARNINGS = 8; // In the list. Each item also says its own
const SCALE = 3; // Whole number, so that every pixel of the display has the same size
const STORE = "editor";
const SVG = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);
const element = (tag, properties, ...children) => {
  const created = Object.assign(document.createElement(tag), properties);
  created.append(...children);
  return created;
};

let history;
let savedText = ""; // Of the last file downloaded or opened
let checked; // checkScreen() of the file
let warnings = [];
let isSelectingSeveral = false;

const current = () => history.state.json;
const selected = () => history.state.selection;
const isChanged = () => checked.text !== savedText;

// ---- Readings ----

function readings(name = $("readings").value) {
  const data = CASES[name];
  return $("voltage").checked ? { ...data, battery: { ...data.battery, showVoltage: true } } : data;
}

$("readings").append(...Object.keys(CASES).map((name) => element("option", { value: name, textContent: name })));
for (const id of ["readings", "voltage"]) $(id).addEventListener("change", () => showDisplay());

// Place of an item of the file, or null if it is not drawn or has a mistake
function boxOf(index, data = readings()) {
  const { screen, positions } = checked;
  const position = positions.indexOf(index);
  return position < 0 ? null : itemBox(screen, screen.items[position], data);
}

// ---- Changes ----

function change({ json, selection = selected() }, key) {
  if (json === current()) return select(selection);
  history.change({ json, selection }, key);
  refresh();
}

function select(selection) {
  history.close();
  history.state = { ...history.state, selection };
  refresh();
}

function toggle(index) {
  const others = selected().filter((other) => other !== index);
  select(others.length < selected().length ? others : [...others, index].toSorted((a, b) => a - b));
}

const setField = (index, name, value) => change({ json: setItemProperty(current(), index, name, value) }, `${index} ${name}`);

function start(json, text = "") {
  const state = { json, selection: [] };
  if (history) history.change(state); // Undo brings the previous one back
  else history = new History(state);
  savedText = text;
  refresh();
}

function message(text, isBad = false) {
  $("message").textContent = text;
  $("message").classList.toggle("bad", isBad);
}

// ---- Storage ----

// The session is of this tab, so that two tabs do not mix their screens. The other one is for the next visit
function store() {
  const content = JSON.stringify({ json: current(), savedText });
  for (const storage of ["sessionStorage", "localStorage"]) {
    try {
      window[storage].setItem(STORE, content);
    } catch {
      // Not allowed or full: beforeunload warns
    }
  }
}

function restore() {
  for (const storage of ["sessionStorage", "localStorage"]) {
    try {
      const { json, savedText: text } = JSON.parse(window[storage].getItem(STORE));
      return { json: openScreen(JSON.stringify(json)), text: String(text) };
    } catch {
      // Nothing there, or it cannot be read
    }
  }
  return null;
}

window.addEventListener("beforeunload", (event) => {
  let stored = null;
  try {
    stored = sessionStorage.getItem(STORE);
  } catch {}
  if (isChanged() && stored !== JSON.stringify({ json: current(), savedText })) event.preventDefault();
});

// ---- Everything that depends on the file ----

function refresh() {
  const json = current();
  checked = checkScreen(json);
  store();
  warnings = checkLayout(checked.screen).map(({ items, readings: name }) => ({ items: items.map((position) => checked.positions[position]), readings: name }));
  $("title").textContent = `${json.name || "Without a name"}, ${json.size.join("×")}${isChanged() ? " (not downloaded)" : ""}`;
  $("voltageLabel").hidden = !json.items.some((item) => item?.type === "batteryVoltage");
  showDisplay();
  showItems();
  showItemForm();
  showScreenForm();
  showCheck();
  showTools();
}

// ---- Display ----

const svg = (tag, attributes) => {
  const created = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) created.setAttribute(name, value);
  return created;
};

function handlePoint(item, handle) {
  return handle.map((name, axis) => (["width", "height"].includes(name) ? item["xy"[axis]] + item[name] : item[name] + 0.5));
}

// Handles of the selected item: { index, handle, x, y }
function shownHandles() {
  if (selected().length !== 1) return [];
  const [index] = selected();
  if (!boxOf(index)) return [];
  const item = current().items[index];
  return itemHandles(item).map((handle) => {
    const [x, y] = handlePoint(item, handle);
    return { index, handle, x, y };
  });
}

function showDisplay() {
  const { screen } = checked;
  paintScreen($("canvas"), screen, { data: readings(), scale: SCALE });
  const overlay = $("overlay");
  overlay.setAttribute("viewBox", `0 0 ${screen.width} ${screen.height}`);
  const pixel = screen.width / ($("canvas").clientWidth || screen.width); // One of the page, in those of the display
  const shapes = selected().flatMap((index) => {
    const box = boxOf(index);
    if (!box) return [];
    const place = { x: box.left - pixel, y: box.top - pixel, width: box.right - box.left + 2 * pixel, height: box.bottom - box.top + 2 * pixel };
    return [svg("rect", { ...place, class: "shadow" }), svg("rect", place)];
  });
  for (const { handle, x, y } of shownHandles()) shapes.push(svg("circle", { cx: x, cy: y, r: 7 * pixel, class: handle.includes("width") ? "" : "point" }));
  overlay.replaceChildren(...shapes);
}

addEventListener("resize", showDisplay);

// Items at a point, the smallest first: a text is easier to choose than the box around it
function itemsAt(x, y, margin) {
  const found = [];
  current().items.forEach((item, index) => {
    const box = boxOf(index);
    if (!box || x < box.left - margin || x > box.right + margin || y < box.top - margin || y > box.bottom + margin) return;
    if (item.type === "line") {
      const length = Math.hypot(item.x2 - item.x, item.y2 - item.y) || 1;
      if (Math.abs((item.x2 - item.x) * (item.y - y) - (item.x - x) * (item.y2 - item.y)) / length > margin + 1) return;
    }
    found.push({ index, area: (box.right - box.left) * (box.bottom - box.top) });
  });
  return found.sort((a, b) => a.area - b.area || b.index - a.index).map(({ index }) => index);
}

const stage = $("stage");
let drag = null;
let drags = 0;

function pointOf(event) {
  const place = $("canvas").getBoundingClientRect();
  const pixel = current().size[0] / place.width;
  return { x: (event.clientX - place.left) * pixel, y: (event.clientY - place.top) * pixel, pixel };
}

stage.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || drag) return;
  stage.focus({ preventScroll: true });
  event.preventDefault();
  const { x, y, pixel } = pointOf(event);
  const reach = (event.pointerType === "mouse" ? 10 : 22) * pixel;
  const grabbed = shownHandles().findLast((handle) => Math.hypot(handle.x - x, handle.y - y) <= reach);
  const under = itemsAt(x, y, event.pointerType === "mouse" ? 1 : 3);
  const isToggle = isSelectingSeveral || event.shiftKey || event.ctrlKey || event.metaKey;
  if (!grabbed && isToggle) {
    if (under.length) toggle(under[0]);
    return;
  }
  // What is already selected is what moves, even under another one. A click without moving selects the first one
  if (!grabbed && !under.some((index) => selected().includes(index))) select(under.slice(0, 1));
  drag = { id: event.pointerId, x, y, grabbed, under, before: current(), selection: selected(), key: `drag ${++drags}`, hasMoved: false, slack: 3 * pixel };
  stage.setPointerCapture(event.pointerId);
});

stage.addEventListener("pointermove", (event) => {
  if (event.pointerId !== drag?.id) return;
  const { x, y } = pointOf(event);
  if (!drag.hasMoved && Math.hypot(x - drag.x, y - drag.y) < drag.slack) return;
  drag.hasMoved = true;
  const { grabbed, before, selection } = drag;
  const json = grabbed ? dragHandle(before, grabbed.index, grabbed.handle, grabbed.x + x - drag.x, grabbed.y + y - drag.y) : moveItems(before, selection, Math.round(x - drag.x), Math.round(y - drag.y));
  if (screenText(json) !== checked.text) change({ json, selection }, drag.key);
});

function endDrag(event) {
  if (event.pointerId !== drag?.id) return;
  const { hasMoved, grabbed, under } = drag;
  drag = null;
  history.close();
  if (event.type === "pointerup" && !hasMoved && !grabbed) select(under.slice(0, 1));
}
stage.addEventListener("pointerup", endDrag);
stage.addEventListener("pointercancel", endDrag);

// ---- Tools ----

const align = (side) => change({ json: alignItems(current(), selected(), selected().map((index) => boxOf(index) ?? boxOf(index, CASES.Normal)), side) });
const hasSelection = () => selected().length > 0;
const isFull = () => current().items.length + selected().length > MAX_ITEMS;
const TOOLS = {
  undo: { name: "Undo", keys: "Ctrl+Z", icon: "M4 9h10a5 5 0 0 1 0 10h-4M8 5 4 9l4 4", run: () => go("undo"), canRun: () => history.canUndo },
  redo: { name: "Redo", keys: "Ctrl+Y", icon: "M20 9H10a5 5 0 0 0 0 10h4M16 5l4 4-4 4", run: () => go("redo"), canRun: () => history.canRedo },
  several: { name: "Select several", icon: "M4 4h8v8H4zM14 16l2 2 4-4M4 16h6v4H4z", run: () => { isSelectingSeveral = !isSelectingSeveral; showTools(); }, canRun: () => true, isOn: () => isSelectingSeveral },
  duplicate: { name: "Duplicate", keys: "Ctrl+D", icon: "M9 9h11v11H9zM5 15H4V4h11v1", run: () => change(duplicateItems(current(), selected())), canRun: () => hasSelection() && !isFull() },
  delete: { name: "Delete", keys: "Delete", icon: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", run: () => change(removeItems(current(), selected())), canRun: hasSelection },
  later: { name: "Bring forward, over others", icon: "M12 19V5M6 11l6-6 6 6", run: () => change(reorderItems(current(), selected(), 1)), canRun: () => hasSelection() && !selected().includes(current().items.length - 1) },
  earlier: { name: "Send backward, under others", icon: "M12 5v14M6 13l6 6 6-6", run: () => change(reorderItems(current(), selected(), -1)), canRun: () => hasSelection() && !selected().includes(0) },
  left: { name: "Align left", icon: "M4 3v18M8 7h12M8 16h7" },
  center: { name: "Center horizontally", icon: "M12 3v18M5 7h14M8 16h8" },
  right: { name: "Align right", icon: "M20 3v18M4 7h12M9 16h7" },
  top: { name: "Align to the top", icon: "M3 4h18M7 8v12M16 8v7" },
  middle: { name: "Center vertically", icon: "M3 12h18M7 5v14M16 8v8" },
  bottom: { name: "Align to the bottom", icon: "M3 20h18M7 4v12M16 9v7" },
};

function go(step) {
  history[step]();
  refresh();
}

for (const [id, tool] of Object.entries(TOOLS)) {
  tool.run ??= () => align(id);
  tool.canRun ??= hasSelection;
  const picture = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
  picture.append(svg("path", { d: tool.icon }));
  tool.button = element("button", { type: "button", title: tool.name + (tool.keys ? ` (${tool.keys})` : "") }, picture);
  tool.button.setAttribute("aria-label", tool.name);
  tool.button.addEventListener("click", () => tool.canRun() && tool.run());
  if (["several", "later", "left"].includes(id)) $("tools").append(element("span", { className: "gap" }));
  $("tools").append(tool.button);
}

// aria-disabled and not disabled, so that the keyboard does not lose its place
function showTools() {
  for (const { button, canRun, isOn } of Object.values(TOOLS)) {
    button.setAttribute("aria-disabled", !canRun());
    if (isOn) button.setAttribute("aria-pressed", isOn());
  }
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]")) return;
  const isInItems = stage.contains(event.target) || $("items").contains(event.target);
  const key = event.key.toLowerCase();
  let tool;
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    if (key === "z") tool = event.shiftKey ? "redo" : "undo";
    else if (key === "y") tool = "redo";
    else if (key === "d" && isInItems) tool = "duplicate";
    else if (key === "a" && isInItems) {
      event.preventDefault();
      return select(current().items.map((_, index) => index));
    }
  } else if (isInItems && ["Delete", "Backspace"].includes(event.key)) tool = "delete";
  else if (stage === event.target && Object.hasOwn(ARROWS, event.key) && !drag) {
    event.preventDefault();
    const [dx, dy] = ARROWS[event.key].map((step) => step * (event.shiftKey ? 10 : 1));
    if (hasSelection()) change({ json: moveItems(current(), selected(), dx, dy) }, "arrows");
    return;
  } else if (event.key === "Escape" && isInItems && !drag) return select([]);
  if (!tool || drag) return;
  event.preventDefault();
  if (TOOLS[tool].canRun()) TOOLS[tool].run();
});
document.addEventListener("keyup", (event) => Object.hasOwn(ARROWS, event.key) && !drag && history.close());
document.addEventListener("focusout", () => !drag && history.close());

// ---- List of items ----

for (const [type, { name }] of Object.entries(ITEM_TYPES)) {
  const button = element("button", { type: "button", textContent: name });
  button.addEventListener("click", () => change(addItem(current(), type)));
  $("add").append(button);
}

const errorsOf = (index) => checked.errors.filter(({ item }) => item === index + 1);
const describeWarning = ({ items: [, other] }) => (other === undefined ? "goes outside the display" : "overlaps another item");

function showItems() {
  const list = $("items");
  const { items } = current();
  while (list.children.length > items.length) list.lastChild.remove();
  while (list.children.length < items.length) {
    const index = list.children.length;
    const button = element("button", { type: "button" }, element("span", { className: "number", textContent: index + 1 }), element("span", { className: "name" }), element("span", { className: "problem" }));
    button.addEventListener("click", (event) => {
      if (isSelectingSeveral || event.ctrlKey || event.metaKey || event.shiftKey) toggle(index);
      else select([index]);
    });
    list.append(element("li", {}, button));
  }
  items.forEach((item, index) => {
    const button = list.children[index].firstChild;
    const [, name, problem] = button.children;
    const [error] = errorsOf(index);
    const warning = warnings.find((found) => found.items.includes(index));
    button.setAttribute("aria-pressed", selected().includes(index));
    name.textContent = describeItem(item);
    problem.textContent = error ? error.problem : warning ? `It ${describeWarning(warning)}` : "";
    problem.classList.toggle("warning", !error);
  });
  for (const button of $("add").children) button.disabled = items.length >= MAX_ITEMS;
}

// ---- Properties ----

// Builds the inputs only when they are other ones, so that writing in them is not interrupted
function showForm(form, id, fields, values, errors, set) {
  const signature = `${id} ${fields.map(({ name }) => name)}`;
  if (form.dataset.signature !== signature) {
    const focused = form.contains(document.activeElement) ? document.activeElement.id : null;
    form.dataset.signature = signature;
    form.replaceChildren(...fields.map((field) => createField(form.id, field)));
    if (focused) $(focused)?.focus();
  }
  fields.forEach((field, index) => {
    const row = form.children[index];
    const error = errors.find((found) => found.field === field.name);
    row.set = (value) => set(field.name, value);
    row.show(values[field.name], error);
  });
}

function createField(form, field) {
  const id = `${form}-${field.name}`;
  const { kind, name } = field;
  const problem = element("p", { className: "error", id: `${id}-error` });
  const row = element("div", { className: kind === "integer" ? "half" : "" });
  const label = element("label", { htmlFor: id, textContent: field.label });
  let input;
  let show;

  if (kind === "flag") {
    input = element("input", { type: "checkbox", id });
    input.addEventListener("change", () => row.set(input.checked));
    show = (value) => (input.checked = value ?? field.default);
    label.className = "check";
    label.prepend(input);
    row.append(label);
  } else if (kind === "choice") {
    const options = Object.entries(field.choices).map(([value, text]) => element("option", { value, textContent: text }));
    const other = element("option", { hidden: true });
    input = element("select", { id }, ...options, other);
    input.addEventListener("change", () => row.set(input.value));
    show = (value) => {
      const text = String(value ?? field.default ?? "");
      other.value = Object.hasOwn(field.choices, text) ? "\u0000" : text;
      other.textContent = text;
      input.value = text;
    };
    row.append(label, input);
  } else if (kind === "color") {
    const names = [...Object.entries(field.choices), ["custom", "Other…"]];
    input = element("select", { id }, ...names.map(([value, text]) => element("option", { value, textContent: text })));
    const picker = element("input", { type: "color" });
    picker.setAttribute("aria-label", `${field.label}: other`);
    input.addEventListener("change", () => row.set(input.value === "custom" ? picker.value : input.value));
    picker.addEventListener("input", () => row.set(picker.value));
    show = (value) => {
      const color = value ?? field.default;
      const isNamed = names.some(([known]) => known === color && known !== "custom");
      input.value = isNamed ? color : "custom";
      picker.hidden = !field.other || color === "auto";
      input.lastChild.hidden = !field.other && isNamed;
      if (/^#[0-9a-f]{6}$/i.test(color)) picker.value = color.toLowerCase();
      else if (Object.hasOwn(COLORS, color)) picker.value = toHex(COLORS[color]);
    };
    row.append(label, element("div", { className: "color" }, input, picker));
  } else {
    input = element("input", { id, type: kind === "integer" ? "number" : "text", autocomplete: "off", spellcheck: false });
    const read = () => (kind === "text" ? input.value : input.value === "" ? undefined : Number(input.value));
    if (kind === "integer") Object.assign(input, { min: field.min ?? 0, step: 1, inputMode: "numeric" });
    if (field.list) input.setAttribute("list", `${id}-list`);
    input.addEventListener("input", () => row.set(read()));
    show = (value) => {
      const shown = value ?? field.default ?? "";
      if (document.activeElement === input && (read() ?? field.default ?? "") === shown) return; // As it is being written
      if (input.value !== String(shown)) input.value = shown;
    };
    row.append(label, input);
    if (field.list) row.append(element("datalist", { id: `${id}-list` }, ...field.list.map((value) => element("option", { value }))));
  }
  input.setAttribute("aria-describedby", problem.id);
  row.append(problem);
  row.show = (value, error) => {
    show(value);
    input.setAttribute("aria-invalid", Boolean(error));
    problem.textContent = error?.problem ?? "";
    problem.hidden = !error;
  };
  return row;
}

function toHex(color) {
  const parts = [(color >> 11) << 3, ((color >> 5) & 0x3f) << 2, (color & 0x1f) << 3];
  return `#${parts.map((part) => (part | (part >> 5)).toString(16).padStart(2, "0")).join("")}`;
}

function showItemForm() {
  const form = $("itemForm");
  const indexes = selected();
  const item = current().items[indexes[0]];
  const say = (text) => {
    form.dataset.signature = "";
    form.replaceChildren(element("p", { textContent: text }));
  };
  $("fieldsTitle").textContent = indexes.length === 1 ? `${indexes[0] + 1}. ${ITEM_TYPES[item?.type]?.name ?? "Unknown item"}` : "Selected item";
  if (!current().items.length) return say("This screen is empty. Add its first item.");
  if (!indexes.length) return say("Select an item to change it.");
  if (indexes.length > 1) return say(`${indexes.length} items selected. You can move, align, copy, reorder or delete them together.`);
  const [index] = indexes;
  const fields = itemFields(item, displayType(current()));
  if (!fields.length) return say("The editor does not know this type. You can delete it.");
  const colors = Object.values(fields.find(({ kind }) => kind === "color")?.choices ?? {});
  showForm(form, `${item.type} ${index} ${colors}`, fields, item, errorsOf(index), (name, value) => setField(index, name, value));
  const hidden = !boxOf(index) && !errorsOf(index).length;
  const note = [itemNote(item), hidden ? "It is not drawn with these readings." : ""].filter(Boolean).join(" ");
  form.querySelector(".help")?.remove();
  if (note) form.append(element("p", { className: "help", textContent: note }));
}

const SCREEN_FIELDS = [
  { name: "name", label: "Name", kind: "text" },
  { name: "id", label: "Id: lowercase letters, digits and hyphens", kind: "text" },
  { name: "description", label: "Description, for the gallery", kind: "text", default: "" },
  { name: "author", label: "Author", kind: "text", default: "" },
  { name: "license", label: "License", kind: "text", default: "", list: LICENSES },
  { name: "size", label: "Display size", kind: "choice", choices: Object.fromEntries(Object.entries(DISPLAYS).map(([size, { name, boards }]) => [size, `${name}, ${boards}`])) },
];
const idFrom = (name) => String(name ?? "").normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 16).trim().replaceAll(" ", "-");

function showScreenForm() {
  const json = current();
  const type = displayType(json);
  const isTFT = type === "tft";
  const background = { name: "background", label: "Background", kind: "color", default: defaultBackground(type), choices: colorChoices(isTFT ? COLOR_NAMES : MONO_COLOR_NAMES), other: isTFT };
  const fields = [...SCREEN_FIELDS, background];
  showForm($("screenForm"), `screen ${type}`, fields, { ...json, size: json.size.join("x") }, checked.errors.filter(({ item }) => !item), (name, value) => {
    const field = fields.find((found) => found.name === name);
    let changed = name === "size" ? setSize(json, value) : setProperty(json, name, value, field.default === "" ? undefined : field.default);
    // The id follows the name until it is another one
    if (name === "name" && idFrom(value) && json.id === (idFrom(json.name) || json.id)) changed = { ...changed, id: idFrom(value) };
    change({ json: changed }, `screen ${name}`);
  });
}

// ---- Check ----

function showCheck() {
  const { errors, bytes, textBytes } = checked;
  const { items } = current();
  const isEmpty = items.length === 0;
  const plural = (count, name) => `${count} ${name}${count === 1 ? "" : "s"}`;
  let summary = "The device accepts this screen.";
  if (isEmpty && errors.length === 1) summary = "Add an item: the device does not accept an empty screen.";
  else if (errors.length) summary = `The device would not accept this screen: ${plural(errors.length, "error")}.`;
  else if (warnings.length) summary = `The device accepts this screen, with ${plural(warnings.length, "warning")}: what changes can erase what it touches.`;
  if ($("summary").textContent !== summary) $("summary").textContent = summary;

  const problems = errors.filter(({ field }) => !(isEmpty && field === "items")).map((error) => {
    const button = element("button", { type: "button", textContent: error.message });
    button.addEventListener("click", () => {
      if (error.item) select([error.item - 1]);
      $(`${error.item ? "itemForm" : "screenForm"}-${error.field}`)?.focus();
    });
    return button;
  });
  for (const warning of warnings.slice(0, MAX_WARNINGS)) {
    const [first, second] = warning.items;
    const what = second === undefined ? `Item ${first + 1} goes outside the display` : `Items ${first + 1} and ${second + 1} overlap`;
    const button = element("button", { type: "button", className: "warning", textContent: `${what} (readings: ${warning.readings})` });
    button.addEventListener("click", () => {
      $("readings").value = warning.readings;
      select(warning.items);
      stage.scrollIntoView({ block: "nearest" });
    });
    problems.push(button);
  }
  if (warnings.length > MAX_WARNINGS) problems.push(`And ${warnings.length - MAX_WARNINGS} more`);
  $("problems").replaceChildren(...problems.map((problem) => element("li", {}, problem)));

  const limits = [["File size", bytes, MAX_FILE_SIZE, " bytes"], ["Items", items.length, MAX_ITEMS, ""], ["All the texts", textBytes, MAX_TEXTS, " bytes"]];
  $("limits").replaceChildren(...limits.map(([name, value, limit, units]) => element("div", {}, element("dt", { textContent: name }), element("dd", { textContent: `${value} of ${limit}${units}`, className: value > limit ? "bad" : "" }))));
}

// ---- Files ----

// Runs replace() at once if there is nothing to lose
let replaceWith = null;
function askReplace(replace) {
  if (!isChanged() || !current().items.length) return replace();
  replaceWith = replace;
  $("replaceText").textContent = `“${current().name || "Without a name"}” has changes that are not downloaded.`;
  $("replaceDialog").showModal();
}
$("replaceCancel").addEventListener("click", () => $("replaceDialog").close());
$("replaceAccept").addEventListener("click", () => {
  $("replaceDialog").close();
  replaceWith();
});

async function openFile(file) {
  try {
    if (file.size > 1e6) throw new Error("The file is too big to be a screen.");
    const json = openScreen(await file.text());
    askReplace(() => {
      start(json, screenText(json));
      message(`${file.name}: open.`);
    });
  } catch (error) {
    message(`${file.name}: ${error.message}`, true);
  }
}

$("openButton").addEventListener("click", () => $("fileInput").click());
$("fileInput").addEventListener("change", () => {
  const [file] = $("fileInput").files;
  $("fileInput").value = ""; // To be able to choose the same one again
  if (file) openFile(file);
});
document.addEventListener("dragover", (event) => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  stage.classList.add("over");
});
document.addEventListener("dragleave", (event) => event.relatedTarget || stage.classList.remove("over"));
document.addEventListener("drop", (event) => {
  stage.classList.remove("over");
  const [file] = event.dataTransfer.files;
  if (!file) return;
  event.preventDefault();
  if (!document.querySelector("dialog[open]")) openFile(file);
});

$("downloadButton").addEventListener("click", () => {
  const { text, errors } = checked;
  const { id, size } = current();
  const link = element("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: `${/^[a-z0-9-]+$/.test(id) ? id : "screen"}-${size.join("x")}.json` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  savedText = text;
  refresh();
  message(errors.length ? `Downloaded as ${link.download}, but the device would not accept it yet: see Check.` : `Downloaded as ${link.download}.`, errors.length > 0);
});

// ---- New screen ----

async function readGallery(path) {
  const response = await fetch(new URL(`../screens/${path}`, import.meta.url));
  if (!response.ok) throw new Error(`${path}: error ${response.status}`);
  return response.text();
}

let gallery = null;
const readIndex = () => (gallery ??= readGallery("index.json").then((text) => JSON.parse(text).screens).catch((error) => {
  gallery = null; // To try again
  throw error;
}));
let newSize = "240x135";

async function showDesigns() {
  const size = newSize;
  const { width, height } = DISPLAYS[size];
  const card = (name, use) => {
    const canvas = element("canvas", { width, height });
    canvas.setAttribute("aria-hidden", "true");
    const button = element("button", { type: "button" }, canvas, element("span", { textContent: name }));
    button.addEventListener("click", () => {
      $("newDialog").close();
      askReplace(use);
    });
    return button;
  };
  $("newError").hidden = true;
  $("designs").replaceChildren(card("Empty", () => {
    start(blankScreen(size));
    message("");
  }));
  try {
    const screens = (await readIndex()).filter(({ files }) => Object.hasOwn(files, size));
    const texts = await Promise.all(screens.map(({ files }) => readGallery(files[size])));
    if (size !== newSize) return;
    $("designs").append(...screens.map((screen, index) => {
      const button = card(screen.name, () => useDesign(screen, texts[index]));
      paintScreen(button.firstChild, parseScreen(texts[index]));
      return button;
    }));
  } catch (error) {
    console.error(error);
    if (size !== newSize) return;
    $("newError").textContent = "The screens of the gallery could not be loaded. You can start with an empty one.";
    $("newError").hidden = false;
  }
}

function useDesign({ name, license }, text) {
  const json = openScreen(text);
  start(json, screenText(json));
  message(`Copy of ${name}${license ? `, with license ${license}` : ""}. To share it as another screen, change its name, id and author.`);
}

for (const [size, { name, boards }] of Object.entries(DISPLAYS)) {
  const input = element("input", { type: "radio", name: "newSize", value: size, checked: size === newSize });
  input.addEventListener("change", () => {
    newSize = size;
    showDesigns();
  });
  $("newSizes").append(element("label", {}, input, element("span", {}, element("strong", { textContent: name }), element("small", { textContent: boards }))));
}

function openNew() {
  newSize = current().size.join("x");
  document.querySelector(`[name="newSize"][value="${newSize}"]`).checked = true;
  $("newDialog").showModal();
  showDesigns();
}
$("newButton").addEventListener("click", openNew);
$("newCancel").addEventListener("click", () => $("newDialog").close());

// ---- Start ----

const stored = restore();
history = new History({ json: stored?.json ?? blankScreen("240x135"), selection: [] });
savedText = stored?.text ?? "";
refresh();

const asked = new URLSearchParams(location.search);
if (asked.has("screen")) {
  window.history.replaceState(null, "", location.pathname); // Reloading must not bring the design back
  try {
    const screen = (await readIndex()).find(({ id }) => id === asked.get("screen"));
    const size = asked.get("size") ?? Object.keys(screen?.files ?? {})[0];
    if (!screen || !Object.hasOwn(screen.files, size)) throw new Error("The gallery does not have that screen.");
    const text = await readGallery(screen.files[size]);
    askReplace(() => useDesign(screen, text));
  } catch (error) {
    console.error(error);
    message("That screen of the gallery could not be opened.", true);
  }
} else if (!stored) openNew();
