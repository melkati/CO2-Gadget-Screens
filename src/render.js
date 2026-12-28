// SPDX-License-Identifier: GPL-3.0-or-later
//
// Draws a screen (the result of parseScreen()) with some data, as drawScreen() and drawFileItem() in
// CO2_Gadget_TFT.h. As in the firmware, each piece is drawn on a small opaque image and then copied
// to its place, so a later item hides what is below it.

import { COLORS } from "./colors.js";
import { DISPLAYS } from "./displays.js";
import { historyChart, historyStat } from "./history.js";
import { ICONS } from "./generated/icons.js";
import { SAMPLE_DATA, batteryVoltageColor, measurementColor, measurementText, unitsText } from "./measurements.js";
import { loadFont } from "./smooth-font.js";
import { Surface } from "./surface.js";

const ICON_COLOR = COLORS.cyan; // iconDefaultColor
const MEASUREMENT_ICONS = { temperature: ICONS.iconTemperature, humidity: ICONS.iconHumidity };
const MEASUREMENT_ICON_WIDTH = 18; // With the space before the text
const SMALL_FONT_HEIGHT = 21;

// Returns a Surface. It does not need a browser
export function renderScreen(screen, data = SAMPLE_DATA) {
  const display = DISPLAYS[`${screen.width}x${screen.height}`];
  if (!display) throw new Error(`There is no display of ${screen.width}x${screen.height}`);
  const surface = new Surface(screen.width, screen.height, screen.background);
  const font = (role) => loadFont(display.fonts[role]);
  screen.items.forEach((item, index) => {
    if (isHidden(item, data)) return;
    const background = itemBackground(screen, index, data);
    DRAW[item.type]({ surface, data, display, font, background, color: itemColor(item, data) }, item);
  });
  return surface;
}

// Draws on a canvas element. Each pixel of the display takes scale x scale pixels of the canvas
export function paintScreen(canvas, screen, { data = SAMPLE_DATA, scale = 1 } = {}) {
  const image = renderScreen(screen, data).toRGBA(scale);
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d").putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
}

// Without the sensor of its source, nothing of the item is drawn
const isHidden = ({ source }, data) => source !== null && data[source] === undefined;

function itemColor({ color, source, stat, hours }, data) {
  if (color !== null) return color;
  if (!stat) return measurementColor(source, data);
  return stat === "period" ? COLORS.white : historyColor(source, historyStat(source, stat, hours, data), data);
}

const historyColor = (source, value, data) => measurementColor(source, { ...data, [source]: value });

// Color of the last filled rectangle before the item that contains its x, y, or the one of the screen.
// The column after the rectangle also counts, for the texts aligned to its right end
function itemBackground({ items, background }, index, data) {
  const { x, y } = items[index];
  const below = items
    .slice(0, index)
    .findLast((item) => item.type === "rect" && item.fill && !isHidden(item, data) && x >= item.x && x <= item.x + item.width && y >= item.y && y < item.y + item.height);
  return below ? itemColor(below, data) : background;
}

// getItemText()
function itemText(item, data) {
  if (item.type === "text") return item.text;
  if (item.type === "units") return unitsText(item.source, data);
  const value = item.stat ? String(historyStat(item.source, item.stat, item.hours, data) ?? "") : measurementText(item.source, data);
  const units = item.stat === "period" ? " h" : unitsText(item.source, data);
  return item.label + (value || "--") + (item.units ? units : "");
}

// Place that an item takes with some data: { left, top, right, bottom }, or null if it is not drawn.
// It can be partly outside the display
export function itemBox(screen, item, data) {
  const { type, x, y } = item;
  const box = (left, width, height) => ({ left, top: y, right: left + width, bottom: y + height });
  if (isHidden(item, data)) return null;
  if (type === "icons") return data.status ? box(x, 120, 22) : null;
  if (type === "battery") return data.battery ? box(x, 34, 20) : null;
  if (type === "line") return { left: Math.min(x, item.x2), top: Math.min(y, item.y2), right: Math.max(x, item.x2) + 1, bottom: Math.max(y, item.y2) + 1 };
  if (type === "rect" || type === "chart") return box(x, item.width, item.height);
  const display = DISPLAYS[`${screen.width}x${screen.height}`];
  const font = loadFont(display.fonts[type === "batteryVoltage" ? "small" : item.font]);
  if (type === "batteryVoltage") return data.battery?.showVoltage ? box(x, font.textWidth(voltageText(data.battery)), font.height) : null;
  const text = itemText(item, data);
  const isBig = item.font === "big";
  const width = isBig ? bigTextWidth(font, text) : textWidth(font, text) + (item.icon ? MEASUREMENT_ICON_WIDTH : 0);
  return box(x - beforeX(item, width), width, font.height - (isBig ? display.bigFontBelowBaseline : 0));
}

const drawItemText = (context, item) => (item.font === "big" ? drawBigText : drawText)(context, item, itemText(item, context.data));

const DRAW = {
  value: drawItemText,
  units: drawItemText,
  text: drawItemText,

  // showBatteryIcon()
  battery({ surface, data: { battery }, background }, item) {
    if (!battery || battery.voltage < 1) return;
    let color = battery.level < 20 ? COLORS.red : COLORS.silver;
    if (battery.voltage > 4.5) color = ICON_COLOR; // Charging
    const sprite = new Surface(34, 20, background);
    if (battery.externalPower) {
      sprite.drawRoundRect(12, 0, 20, 20, 2, COLORS.darkgrey);
      sprite.drawBitmap(14, 2, ICONS.iconUSB, ICON_COLOR, background);
    } else {
      sprite.drawRoundRect(0, 4, 32, 14, 2, color);
      sprite.drawLine(33, 8, 33, 14, color);
      [20, 40, 60, 80].forEach((level, index) => {
        if (battery.level > level) sprite.fillRect(4 + index * 7, 6, 4, 10, color);
      });
    }
    surface.push(sprite, item.x, item.y);
  },

  // showBatteryVoltage(). Hidden by default in the preferences of the device
  batteryVoltage({ surface, data: { battery }, background, font }, item) {
    if (!battery?.showVoltage || battery.voltage < 1) return;
    drawText({ surface, font, background, color: batteryVoltageColor(battery) }, { x: item.x, y: item.y, font: "small" }, voltageText(battery));
  },

  // drawStatusIconStrip(). Each icon has its own place, and it is empty when that function is off
  icons({ surface, data: { status }, display, background }, item) {
    if (!status) return;
    const sprite = new Surface(5 * 24, 22, background);
    const icons = [
      status.ble && [ICONS.iconBLE, ICON_COLOR],
      status.bthome && [ICONS.iconBTHome, ICON_COLOR],
      status.wifiRSSI != null && wifiIcon(status.wifiRSSI),
      status.mqtt && [ICONS.iconMQTT, ICON_COLOR],
      status.espNow && [ICONS.iconEspNow, ICON_COLOR],
    ];
    icons.forEach((icon, index) => {
      if (!icon) return;
      const x = 2 + index * 24;
      const y = index === 4 ? display.espNowIconY : 2;
      sprite.drawRoundRect(x - 2, y - 2, 20, 20, 2, COLORS.darkgrey);
      sprite.drawBitmap(x, y, ...icon, background);
    });
    surface.push(sprite, item.x, item.y);
  },

  line({ surface, color }, { x, y, x2, y2 }) {
    surface.drawLine(x, y, x2, y2, color);
  },

  // drawChart(). In format.js, null is the automatic color: the one of the value of each column
  chart({ surface, data, background }, item) {
    const { x, y, width, height } = item;
    const { columns, limits } = historyChart(item, data);
    surface.fillRect(x, y, width, height, background);
    columns.forEach(({ value, first, end }, column) => {
      if (end > first) surface.fillRect(x + column, y + height - end, 1, end - first, item.color ?? historyColor(item.source, value, data));
      if (column % 4) return;
      for (const row of limits) {
        if (row < first || row >= end) surface.pixel(x + column, y + height - 1 - row, COLORS.darkgrey);
      }
    });
  },

  rect({ surface, color }, { x, y, width, height, radius, fill }) {
    if (fill) surface.fillRoundRect(x, y, width, height, radius, color);
    else surface.drawRoundRect(x, y, width, height, radius, color);
  },
};

function wifiIcon(rssi) {
  const strength = Math.abs(rssi);
  if (strength < 60) return [ICONS.iconWiFi, ICON_COLOR];
  if (strength < 70) return [ICONS.iconWiFiMed, COLORS.orange];
  if (strength < 80) return [ICONS.iconWiFiMed, COLORS.yellow];
  return [ICONS.iconWiFiLow, COLORS.blue];
}

// Part of width that is on the left of x
const beforeX = ({ align }, width) => (align === "right" ? width : align === "center" ? Math.floor(width / 2) : 0);

const voltageText = ({ voltage }) => ` ${voltage.toFixed(1)}V `;
const textWidth = (font, text) => font.leftMargin(text) + font.textWidth(text);

// The big font does not have the hyphen, which is drawn with half the width of a digit
function bigCharacterWidth(font, character) {
  if (character === ".") return font.textWidth(".");
  return character === "-" ? Math.floor(font.textWidth("0") / 2) : font.textWidth("0");
}
const bigTextWidth = (font, text) => [...text].reduce((sum, character) => sum + bigCharacterWidth(font, character), 0);

// drawCanvasText() and drawMeasurementIcon()
function drawText({ surface, font, background, color }, item, text) {
  const icon = item.icon && MEASUREMENT_ICONS[item.source];
  const letters = font(item.font);
  const margin = letters.leftMargin(text);
  const iconWidth = icon ? MEASUREMENT_ICON_WIDTH : 0;
  const x = item.x - beforeX(item, iconWidth + textWidth(letters, text)) + iconWidth;
  surface.fillRect(x, item.y, margin, letters.height, background);
  surface.push(letters.render(text, color, background), x + margin, item.y);
  if (!icon) return;
  const sprite = new Surface(iconWidth, SMALL_FONT_HEIGHT, background);
  icon.forEach((pixel, index) => pixel && sprite.pixel(index % 16, index >> 4, pixel));
  surface.push(sprite, x - iconWidth, item.y);
}

// drawBigText()
function drawBigText({ surface, display, font, background, color }, item, text) {
  const big = font("big");
  const height = big.height - display.bigFontBelowBaseline;
  let x = item.x - beforeX(item, bigTextWidth(big, text));
  for (const character of text) {
    const width = bigCharacterWidth(big, character);
    const sprite = new Surface(width, height, background);
    if (character === "-") {
      sprite.fillRect(Math.floor(width / 8), Math.floor((height * 2) / 3), Math.floor((width * 3) / 4), Math.floor(height / 12), color);
    } else {
      big.draw(sprite, character, width - big.textWidth(character, character !== "."), 0, color, background);
    }
    surface.push(sprite, x, item.y);
    x += width;
  }
}
