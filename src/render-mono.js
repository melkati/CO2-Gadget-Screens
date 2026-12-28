// SPDX-License-Identifier: GPL-3.0-or-later
//
// Draws a screen on a display of one color, as CO2_Gadget_ScreenMono.h. There is no red, so a high
// value is drawn inverted. gfx.js and u8g2.js have what changes between e-ink and OLED displays.

import { COLORS } from "./colors.js";
import { DISPLAYS } from "./displays.js";
import { ICONS } from "./generated/mono-icons.js";
import * as eink from "./gfx.js";
import { historyChart, historyStat } from "./history.js";
import { beforeX, isHidden, itemText } from "./item-text.js";
import { measurementColor } from "./measurements.js";
import { Surface } from "./surface.js";
import * as oled from "./u8g2.js";

const { black: BLACK, white: WHITE } = COLORS;
const ICON_WIDTH = 18; // With the space before the text
const LIBRARIES = { eink, oled };
const MEASUREMENT_ICONS = { temperature: "iconTempBW", humidity: "iconHumidityBW" };

const opposite = (color) => (color === BLACK ? WHITE : BLACK);
const displayOf = ({ width, height }) => {
  const display = DISPLAYS[`${width}x${height}`];
  return { ...display, library: LIBRARIES[display.type], icons: ICONS[display.type] };
};

export function renderMonoScreen(screen, data) {
  const surface = new Surface(screen.width, screen.height, screen.background);
  const display = displayOf(screen);
  screen.items.forEach((item, index) => {
    if (isMonoHidden(item, data)) return;
    const { background, isWarning } = backgroundOf(screen, index, data);
    DRAW[item.type]({ surface, display, data, background, isWarning, color: item.color ?? opposite(background) }, item);
  });
  return surface;
}

// As itemBox() in render.js. margin is what a value drawn inverted takes on each side
export function monoItemBox(screen, item, data) {
  const { type, x, y } = item;
  const box = (left, width, height, margin = 0) => ({ left, top: y, right: left + width, bottom: y + height, margin });
  if (isMonoHidden(item, data)) return null;
  if (type === "icons") return data.status ? box(x, displayOf(screen).library.ICON_STEP * 4 + 16, 16) : null;
  if (type === "battery") return hasBattery(data) ? box(x, 32, 16) : null;
  if (type === "line") return { left: Math.min(x, item.x2), top: Math.min(y, item.y2), right: Math.max(x, item.x2) + 1, bottom: Math.max(y, item.y2) + 1 };
  if (type === "rect" || type === "chart") return box(x, item.width, item.height);
  if (type === "batteryVoltage" && !hasVoltage(data)) return null;
  const display = displayOf(screen);
  const width = widthOf(item, display, textOf(item, data));
  const { isWarning } = backgroundOf(screen, screen.items.indexOf(item), data);
  return box(x - beforeX(item, width), width, fontOf(item, display).height, isInverted(item, isWarning, data) ? marginOf(item, display) : 0);
}

const hasBattery = ({ battery }) => Boolean(battery) && battery.voltage >= 1;
const hasVoltage = (data) => hasBattery(data) && data.battery.showVoltage;

const isHigh = (source, value, data) => ["co2", "pm25"].includes(source) && value != null && measurementColor(source, { ...data, [source]: value }) === COLORS.red;

// isItemHigh()
function isItemHigh({ source, stat, hours }, data) {
  if (!stat) return isHigh(source, data[source], data);
  return stat !== "period" && isHigh(source, historyStat(source, stat, hours, data), data);
}

// Lines and rectangles with the automatic color of a measurement are a warning: only drawn while it is high
function isMonoHidden(item, data) {
  if (isHidden(item, data)) return true;
  return ["line", "rect"].includes(item.type) && item.color === null && item.source !== null && !isHigh(item.source, data[item.source], data);
}

// getMonoBackground(). isWarning: the rectangle below is already the warning of the measurement of the item
function backgroundOf({ items, background }, index, data) {
  const { x, y, source } = items[index];
  const below = items.findLastIndex((item, position) => position < index && item.type === "rect" && item.fill && !isMonoHidden(item, data) && x >= item.x && x <= item.x + item.width && y >= item.y && y < item.y + item.height);
  if (below < 0) return { background, isWarning: false };
  const { color, source: warned } = items[below];
  if (color !== null) return { background: color, isWarning: false };
  return { background: opposite(backgroundOf({ items, background }, below, data).background), isWarning: warned !== null && warned === source };
}

const isInverted = (item, isWarning, data) => item.color === null && !isWarning && item.source !== null && isItemHigh(item, data);

// ---- Texts ----

const textOf = (item, data) => (item.type === "batteryVoltage" ? `${data.battery.voltage.toFixed(1)}V` : itemText(item, data));
const fontOf = ({ font }, display) => (font === "big" ? { name: display.fonts.big, ascent: display.bigHeight, height: display.bigHeight } : display.library.FONTS[font]);
const marginOf = ({ font }, { library }) => (font === "big" ? library.BIG_MARGIN : 2);

// The big font only has digits. The others are rectangles
function bigCharacterWidth({ bigDigitWidth }, character) {
  if (character === ".") return Math.floor(bigDigitWidth / 3);
  return character === "-" ? Math.floor(bigDigitWidth / 2) : bigDigitWidth;
}

function widthOf(item, display, text) {
  const width = item.font === "big" ? [...text].reduce((sum, character) => sum + bigCharacterWidth(display, character), 0) : display.library.textWidth(fontOf(item, display), text);
  return width + (item.icon ? ICON_WIDTH : 0);
}

// drawMonoTextItem()
function drawTextItem({ surface, display, data, background, isWarning, color }, item) {
  const text = textOf(item, data);
  const font = fontOf(item, display);
  const width = widthOf(item, display, text);
  let x = item.x - beforeX(item, width);
  if (isInverted(item, isWarning, data)) {
    const margin = marginOf(item, display);
    display.library.drawRect(surface, x - margin, item.y - margin, width + margin * 2, font.height + margin * 2, margin, true, color);
    color = background;
  }
  if (item.icon) {
    drawIcon(surface, x, item.y + Math.floor(font.ascent / 2) - 8, display.icons[MEASUREMENT_ICONS[item.source]], color);
    x += ICON_WIDTH;
  }
  if (item.font !== "big") return display.library.drawText(surface, font, x, item.y, text, color);
  for (const character of text) {
    drawBigCharacter(surface, display, font, x, item.y, character, color);
    x += bigCharacterWidth(display, character);
  }
}

// Icon of 16 rows of 16 bits, where 0 is drawn. Nothing is drawn in the others
function drawIcon(surface, x, y, rows, color) {
  rows.forEach((bits, row) => {
    for (let column = 0; column < 16; column++) if (!(bits & (0x8000 >> column))) surface.pixel(x + column, y + row, color);
  });
}

function drawBigCharacter(surface, display, font, x, y, character, color) {
  const height = display.bigHeight;
  const width = bigCharacterWidth(display, character);
  const thickness = Math.max(2, Math.floor(height / 7));
  if (character === ".") surface.fillRect(x + Math.floor((width - thickness) / 2), y + height - thickness, thickness, thickness, color);
  else if (character === "-") surface.fillRect(x + Math.floor(width / 8), y + Math.floor((height - thickness) / 2), Math.floor((width * 3) / 4), thickness, color);
  else display.library.drawText(surface, font, x, y, character, color);
}

const DRAW = {
  value: drawTextItem,
  units: drawTextItem,
  text: drawTextItem,

  batteryVoltage(context, item) {
    if (hasVoltage(context.data)) drawTextItem(context, item);
  },

  // showBatteryIcon()
  battery({ surface, display, data, color }, { x, y }) {
    if (!hasBattery(data)) return;
    const { battery } = data;
    surface.fillRect(x, y, 32, 16, opposite(color));
    if (battery.externalPower) return drawIcon(surface, x + 16, y, display.icons.iconUSB, color);
    surface.fillRect(x, y + 4, 2, 6, color);
    display.library.drawRect(surface, x + 2, y, 27, 14, 3, false, color);
    [80, 60, 40, 20].forEach((level, index) => {
      if (battery.level > level) surface.fillRect(x + 6 + index * 5, y + 2, 4, 10, color);
    });
  },

  // drawMonoStatusIcons(). Each icon has its own place, and it is empty when that function is off
  icons({ surface, display, data: { status }, color }, { x, y }) {
    if (!status) return;
    const { icons: known, library } = display;
    const icons = [status.ble && known.iconBluetoothBW, status.bthome && known.iconBTHome, status.wifiRSSI != null && known[library.HAS_WIFI_LEVELS ? wifiIcon(status.wifiRSSI) : "iconWiFi"], status.mqtt && known.iconMQTT, status.espNow && known.iconEspNow];
    icons.forEach((icon, index) => icon && drawIcon(surface, x + index * library.ICON_STEP, y, icon, color));
  },

  line({ surface, color }, { x, y, x2, y2 }) {
    surface.drawLine(x, y, x2, y2, color);
  },

  rect({ surface, display, color }, { x, y, width, height, radius, fill }) {
    display.library.drawRect(surface, x, y, width, height, radius, fill, color);
  },

  // drawMonoChart(). The limits are dotted lines, also seen on the filled part
  chart({ surface, data, color }, item) {
    const { x, y, width, height, fill } = item;
    const { columns, limits } = historyChart(item, data);
    columns.forEach(({ first, end }, column) => {
      if (end > first) surface.fillRect(x + column, y + height - end, 1, end - first, color);
      if (column % 4) return;
      for (const row of limits) {
        const isCovered = row >= first && row < end;
        if (!isCovered || fill) surface.pixel(x + column, y + height - 1 - row, isCovered ? opposite(color) : color);
      }
    });
  },
};

function wifiIcon(rssi) {
  const strength = Math.abs(rssi);
  if (strength < 60) return "iconWiFi";
  return strength < 80 ? "iconWiFiMed" : "iconWiFiLow";
}
