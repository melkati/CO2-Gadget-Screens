// SPDX-License-Identifier: GPL-3.0-or-later
//
// The page of the gallery. ?size=320x170 opens it with the screens of that display, and ?install
// shows the Install buttons, until there is a published firmware that can use them.

import { deviceHost, installURL, saveHost, savedHost } from "./device.js";
import { DISPLAYS } from "./displays.js";
import { parseScreen } from "./format.js";
import { paintScreen } from "./render.js";

const PREVIEW_SCALE = 3; // Whole number, so that every pixel of the display has the same size
const canInstall = new URLSearchParams(location.search).has("install");
const grid = document.getElementById("grid");
const count = document.getElementById("count");
const files = new Map();
let screens = [];
let filter = new URLSearchParams(location.search).get("size");
if (!Object.hasOwn(DISPLAYS, filter ?? "")) filter = "";

async function readFile(path) {
  const response = await fetch(new URL(`../screens/${path}`, import.meta.url));
  if (!response.ok) throw new Error(`${path}: error ${response.status}`);
  return response;
}

function loadScreen(path) {
  if (!files.has(path)) files.set(path, readFile(path).then((response) => response.text()).then(parseScreen));
  return files.get(path);
}

function element(tag, properties) {
  return Object.assign(document.createElement(tag), properties);
}

function createFilter() {
  const options = [["", "All", ""], ...Object.entries(DISPLAYS).map(([size, display]) => [size, display.name, display.boards])];
  const bar = element("div", { className: "options" });
  for (const [size, name, boards] of options) {
    const label = element("label");
    const input = element("input", { type: "radio", name: "size", value: size, checked: size === filter });
    input.addEventListener("change", () => {
      filter = size;
      const url = new URL(location.href);
      if (size) url.searchParams.set("size", size);
      else url.searchParams.delete("size");
      history.replaceState(null, "", url);
      showScreens();
    });
    const text = element("span");
    text.append(element("strong", { textContent: name }));
    if (boards) text.append(element("small", { textContent: boards }));
    label.append(input, text);
    bar.append(label);
  }
  document.getElementById("filter").append(bar);
}

const dialog = document.getElementById("deviceDialog");
const deviceInput = document.getElementById("deviceInput");
const deviceError = document.getElementById("deviceError");
let installing = null; // id of the screen to install after the address, or null to only change it

function showDevice() {
  document.getElementById("device").hidden = !canInstall || !savedHost();
  document.getElementById("deviceName").textContent = savedHost() ?? "";
}

const openDevice = (id) => window.open(installURL(savedHost(), id), "_blank", "noopener");

function askDevice(id) {
  installing = id;
  deviceInput.value = savedHost() ?? "";
  deviceError.hidden = true;
  document.getElementById("deviceSubmit").textContent = id ? "Open my device" : "Save";
  dialog.showModal();
  deviceInput.select();
}

function install(id) {
  if (savedHost()) openDevice(id);
  else askDevice(id);
}

document.getElementById("changeDevice").addEventListener("click", () => askDevice(null));
document.getElementById("deviceCancel").addEventListener("click", () => dialog.close());
document.getElementById("deviceForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const host = deviceHost(deviceInput.value);
  deviceError.hidden = Boolean(host);
  if (!host) return deviceInput.focus();
  saveHost(host);
  showDevice();
  dialog.close();
  if (installing) openDevice(installing);
});

function createCard(screen) {
  const card = document.getElementById("cardTemplate").content.firstElementChild.cloneNode(true);
  const find = (selector) => card.querySelector(selector);
  const sizes = Object.keys(screen.files);
  const canvas = find("canvas");
  const download = find(".download");
  const error = find(".error");
  let shown;

  find("h2").textContent = screen.name;
  if (screen.builtIn) find(".badge").textContent = "Included in the firmware";
  else find(".badge").remove();
  find(".description").textContent = screen.description;
  find(".author").textContent = screen.author;
  find(".license").textContent = screen.license;

  const buttons = sizes.map((size) => {
    const button = element("button", { type: "button", textContent: DISPLAYS[size].name });
    button.addEventListener("click", () => show(size));
    return button;
  });
  find(".edit").setAttribute("aria-label", `Edit a copy of ${screen.name}`);
  find(".sizes").append(...buttons);
  find(".install").hidden = !canInstall;
  find(".install").setAttribute("aria-label", `Install ${screen.name}`);
  find(".install").addEventListener("click", () => install(screen.id));

  async function show(size) {
    shown = size;
    const path = screen.files[size];
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", sizes[index] === size));
    canvas.setAttribute("aria-label", `Preview of ${screen.name} at ${DISPLAYS[size].name}`);
    find(".edit").href = `./editor.html?${new URLSearchParams({ screen: screen.id, size })}`;
    download.href = new URL(`../screens/${path}`, import.meta.url).href;
    download.download = `${screen.id}-${size}.json`;
    download.textContent = `Download JSON for ${DISPLAYS[size].name}`;
    let problem = "";
    try {
      const parsed = await loadScreen(path);
      if (shown !== size) return; // Another size was chosen meanwhile
      paintScreen(canvas, parsed, { scale: PREVIEW_SCALE });
    } catch (reason) {
      if (shown !== size) return;
      console.error(reason);
      problem = `The preview could not be drawn. ${reason.message}`;
    }
    canvas.hidden = Boolean(problem);
    error.hidden = !problem;
    error.textContent = problem;
  }

  show(filter && sizes.includes(filter) ? filter : sizes[0]);
  return card;
}

function showScreens() {
  const visible = screens.filter((screen) => !filter || Object.hasOwn(screen.files, filter));
  const number = visible.length === 1 ? "1 screen" : `${visible.length} screens`;
  count.textContent = filter ? `${number} for ${DISPLAYS[filter].name}` : number;
  grid.replaceChildren(...visible.map(createCard));
}

createFilter();
showDevice();
try {
  screens = (await (await readFile("index.json")).json()).screens;
  showScreens();
} catch (reason) {
  console.error(reason);
  count.textContent = "The list of screens could not be loaded. Reload the page to try again.";
}
