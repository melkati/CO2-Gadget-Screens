// SPDX-License-Identifier: GPL-3.0-or-later
//
// Draws a screen (the result of parseScreen()) with some data, as CO2_Gadget_TFT.h does. As in the
// firmware, each piece is drawn on a small opaque image and then copied to its place, so a later
// item hides what is below it.

import { COLORS } from "./colors.js";
import { DISPLAYS } from "./displays.js";
import { ICONS } from "./generated/icons.js";
import {
  PARTICLE_NAMES,
  SAMPLE_DATA,
  batteryVoltageColor,
  isParticles,
  mainText,
  measurementColor,
  secondaryText,
  temperatureUnit,
} from "./measurements.js";
import { loadFont } from "./smooth-font.js";
import { Surface } from "./surface.js";

const ICON_COLOR = COLORS.cyan; // iconDefaultColor
const MEASUREMENT_ICONS = { temperature: ICONS.iconTemperature, humidity: ICONS.iconHumidity };

// Returns a Surface. It does not need a browser
export function renderScreen(screen, data = SAMPLE_DATA) {
  const display = DISPLAYS[`${screen.width}x${screen.height}`];
  if (!display) throw new Error(`There is no display of ${screen.width}x${screen.height}`);
  const surface = new Surface(screen.width, screen.height, screen.background);
  const context = {
    surface,
    data,
    display,
    background: screen.background,
    font: (role) => loadFont(display.fonts[role]),
  };
  for (const item of screen.items) {
    if (item.source && data[item.source] === undefined) continue; // Without its sensor
    DRAW[item.kind](context, item);
  }
  return surface;
}

// Draws on a canvas element. Each pixel of the display takes scale x scale pixels of the canvas
export function paintScreen(canvas, screen, { data = SAMPLE_DATA, scale = 1 } = {}) {
  const image = renderScreen(screen, data).toRGBA(scale);
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d").putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
}

const DRAW = {
  // showMainValue()
  bigValue({ surface, data, display, background, font }, item) {
    const text = mainText(item.source, data) || (isParticles(item.source) ? "--" : "");
    if (!text) return;
    const color = item.color ?? measurementColor(item.source, data);
    const big = font("big");
    const digitWidth = big.textWidth("0");
    const height = big.height - display.bigFontBelowBaseline;
    const top = Math.max(0, item.y - height);
    const left = Math.max(0, item.x - digitWidth * 4);
    let x = item.x;
    for (const character of [...text].reverse()) {
      const isDigit = character >= "0" && character <= "9";
      let width = digitWidth;
      if (character === ".") width = big.textWidth(character);
      if (character === "-") width = Math.floor(digitWidth / 2);
      x -= width;
      const sprite = new Surface(width, height, background);
      if (character === "-") {
        sprite.fillRect(Math.floor(width / 8), Math.floor((height * 2) / 3), Math.floor((width * 3) / 4), Math.floor(height / 12), color);
      } else {
        big.draw(sprite, character, width - big.textWidth(character, isDigit), 0, color, background);
      }
      surface.push(sprite, x, top);
    }
    surface.fillRect(left, top, x - left, height, background);
  },

  // showMainUnits()
  units({ surface, data, background, font }, item) {
    const color = item.color ?? measurementColor(item.source, data);
    if (item.source === "co2") {
      drawText(surface, font("mini"), "ppm", item.x, item.y, color, background);
      return;
    }
    let text = "PM";
    if (item.source === "temperature") text = temperatureUnit(data);
    if (item.source === "humidity") text = "%";
    drawText(surface, font("small"), text, item.x, item.y - 4, color, background); // Same baseline as "ppm"
  },

  // showSecondaryValue()
  smallValue({ surface, data, background, font }, item) {
    let text = secondaryText(item.source, data);
    if (!text) return;
    text = (item.label ?? defaultLabel(item.source)) + text;
    const icon = item.icon ? MEASUREMENT_ICONS[item.source] : undefined;
    const small = font("small");
    const width = (icon ? 18 : 0) + drawnWidth(small, text);
    let x = alignedLeft(item, width);
    if (icon) {
      icon.forEach((color, index) => surface.pixel(x + (index % 16), item.y + (index >> 4), color || background));
      x += 18;
    }
    drawText(surface, small, text, x, item.y, item.color ?? measurementColor(item.source, data), background);
  },

  text({ surface, background, font }, item) {
    const small = font("small");
    drawText(surface, small, item.text, alignedLeft(item, drawnWidth(small, item.text)), item.y, item.color, background);
  },

  // showBatteryIcon()
  batteryIcon({ surface, data: { battery }, background }, item) {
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
  statusIcons({ surface, data: { status }, display, background }, item) {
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

  line({ surface }, item) {
    surface.drawLine(item.x, item.y, item.x2, item.y2, item.color);
  },

  rect({ surface }, { x, y, width, height, radius, fill, color }) {
    if (!fill) {
      surface.drawRoundRect(x, y, width, height, radius, color);
      return;
    }
    // The outlines of the corners, filled row by row
    const mask = new Surface(width, height);
    mask.drawRoundRect(0, 0, width, height, radius, 1);
    for (let row = 0; row < height; row++) {
      const start = mask.pixels.subarray(row * width, (row + 1) * width).indexOf(1);
      if (start >= 0) surface.fillRect(x + start, y + row, width - 2 * start, 1, color);
    }
  },
};

function wifiIcon(rssi) {
  const strength = Math.abs(rssi);
  if (strength < 60) return [ICONS.iconWiFi, ICON_COLOR];
  if (strength < 70) return [ICONS.iconWiFiMed, COLORS.orange];
  if (strength < 80) return [ICONS.iconWiFiMed, COLORS.yellow];
  return [ICONS.iconWiFiLow, COLORS.blue];
}

const defaultLabel = (source) => (source === "pm25" ? "PM " : isParticles(source) ? `${PARTICLE_NAMES[source]} ` : "");
const drawnWidth = (font, text) => font.leftMargin(text) + font.textWidth(text);

function alignedLeft({ x, align }, width) {
  if (align === "right") return x - width;
  return align === "center" ? x - Math.floor(width / 2) : x;
}

// drawCanvasText()
function drawText(surface, font, text, x, y, color, background) {
  const margin = font.leftMargin(text);
  surface.fillRect(x, y, margin, font.height, background);
  surface.push(font.render(text, color, background), x + margin, y);
}
