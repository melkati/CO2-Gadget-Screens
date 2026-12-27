// SPDX-License-Identifier: GPL-3.0-or-later
//
// Draws a screen (the result of parseScreen()) with some data, as drawScreen() and drawFileItem() in
// CO2_Gadget_TFT.h. As in the firmware, each piece is drawn on a small opaque image and then copied
// to its place, so a later item hides what is below it.

import { COLORS } from "./colors.js";
import { DISPLAYS } from "./displays.js";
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
const itemColor = ({ color, source }, data) => color ?? measurementColor(source, data);

// Color of the last filled rectangle before the item that contains its x, y, or the one of the screen.
// The column after the rectangle also counts, for the texts aligned to its right end
function itemBackground({ items, background }, index, data) {
  const { x, y } = items[index];
  const below = items
    .slice(0, index)
    .findLast((item) => item.type === "rect" && item.fill && !isHidden(item, data) && x >= item.x && x <= item.x + item.width && y >= item.y && y < item.y + item.height);
  return below ? itemColor(below, data) : background;
}

const DRAW = {
  value(context, item) {
    const text = measurementText(item.source, context.data) || "--";
    if (item.font === "big") drawBigText(context, item, text);
    else drawText(context, item, item.label + text + (item.units ? unitsText(item.source, context.data) : ""), MEASUREMENT_ICONS[item.icon && item.source]);
  },

  units(context, item) {
    drawText(context, item, unitsText(item.source, context.data));
  },

  text(context, item) {
    if (item.font === "big") drawBigText(context, item, item.text);
    else drawText(context, item, item.text);
  },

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
    drawText(surface, font("small"), ` ${battery.voltage.toFixed(1)}V `, item.x, item.y, batteryVoltageColor(battery), background);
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

// drawCanvasText() and drawMeasurementIcon()
function drawText({ surface, font, background, color }, item, text, icon) {
  const letters = font(item.font);
  const margin = letters.leftMargin(text);
  const iconWidth = icon ? MEASUREMENT_ICON_WIDTH : 0;
  const x = item.x - beforeX(item, iconWidth + margin + letters.textWidth(text)) + iconWidth;
  surface.fillRect(x, item.y, margin, letters.height, background);
  surface.push(letters.render(text, color, background), x + margin, item.y);
  if (!icon) return;
  const sprite = new Surface(iconWidth, SMALL_FONT_HEIGHT, background);
  icon.forEach((pixel, index) => pixel && sprite.pixel(index % 16, index >> 4, pixel));
  surface.push(sprite, x - iconWidth, item.y);
}

// drawBigText(). The font does not have the hyphen
function drawBigText({ surface, display, font, background, color }, item, text) {
  const big = font("big");
  const height = big.height - display.bigFontBelowBaseline;
  const digitWidth = big.textWidth("0");
  const widthOf = (character) => (character === "." ? big.textWidth(".") : character === "-" ? Math.floor(digitWidth / 2) : digitWidth);
  let x = item.x - beforeX(item, [...text].reduce((sum, character) => sum + widthOf(character), 0));
  for (const character of text) {
    const width = widthOf(character);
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
