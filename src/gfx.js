// SPDX-License-Identifier: GPL-3.0-or-later
//
// How the e-ink displays draw: the functions of Adafruit_GFX 1.12 that CO2_Gadget_EINK.h uses, on a
// Surface. The corners are not the ones of TFT_eSPI, which are in surface.js.

import { GFX_FONTS } from "./generated/gfx-fonts.js";
import { OLED_FONTS } from "./generated/oled-fonts.js";

export const FONTS = {
  small: { name: "NotoSans_SemiCondensed_Bold10pt7b", ascent: 14, height: 18 },
  mini: { name: "NotoSans_Bold6pt7b", ascent: 9, height: 12 },
};
export const BIG_MARGIN = 5; // Around a big value drawn inverted
export const ICON_STEP = 24; // Between the status icons
export const HAS_WIFI_LEVELS = true;
const DEGREE_WIDTH = 6; // The fonts do not have the degree sign: it is drawn as a circle

const cache = new Map();

export function loadGfxFont(name) {
  if (!cache.has(name)) {
    const { glyphs, bitmaps } = GFX_FONTS[name] ?? OLED_FONTS[name];
    cache.set(name, { glyphs: new Map(glyphs.map(([code, ...glyph]) => [code, glyph])), bitmaps: Uint8Array.from(atob(bitmaps), (character) => character.charCodeAt(0)) });
  }
  return cache.get(name);
}

// y is the baseline
export function drawGlyph(surface, font, x, y, code, color) {
  const glyph = font.glyphs.get(code);
  if (!glyph) return;
  const [offset, width, height, , xOffset, yOffset] = glyph;
  for (let bit = 0; bit < width * height; bit++) {
    if (font.bitmaps[offset + (bit >> 3)] & (0x80 >> (bit & 7))) surface.pixel(x + xOffset + (bit % width), y + yOffset + Math.floor(bit / width), color);
  }
}

const characterWidth = (font, character) => (character === "°" ? DEGREE_WIDTH : (font.glyphs.get(character.codePointAt(0))?.[3] ?? 0));
export const textWidth = ({ name }, text) => Array.from(text).reduce((sum, character) => sum + characterWidth(loadGfxFont(name), character), 0);

// y is the top
export function drawText(surface, { name, ascent }, x, y, text, color) {
  const font = loadGfxFont(name);
  for (const character of text) {
    if (character === "°") drawCircle(surface, x + 2, y + 2, 2, color);
    else drawGlyph(surface, font, x, y + ascent - 1, character.codePointAt(0), color);
    x += characterWidth(font, character);
  }
}

export function drawRect(surface, x, y, width, height, radius, fill, color) {
  (fill ? fillRoundRect : drawRoundRect)(surface, x, y, width, height, radius, color);
}

// Vertical line that, as in the library, has 2 pixels with height 0
function verticalLine(surface, x, y, height, color) {
  const end = y + height - 1;
  surface.fillRect(x, Math.min(y, end), 1, Math.abs(end - y) + 1, color);
}

// Calls draw(x, y) with the points of an eighth of a circle, from the top
function walkCircle(radius, draw) {
  let f = 1 - radius;
  let ddfX = 1;
  let ddfY = -2 * radius;
  let x = 0;
  let y = radius;
  while (x < y) {
    if (f >= 0) {
      y--;
      ddfY += 2;
      f += ddfY;
    }
    x++;
    ddfX += 2;
    f += ddfX;
    draw(x, y);
  }
}

function drawRoundRect(surface, x, y, width, height, radius, color) {
  surface.fillRect(x + radius, y, width - 2 * radius, 1, color);
  surface.fillRect(x + radius, y + height - 1, width - 2 * radius, 1, color);
  surface.fillRect(x, y + radius, 1, height - 2 * radius, color);
  surface.fillRect(x + width - 1, y + radius, 1, height - 2 * radius, color);
  const [left, right, top, bottom] = [x + radius, x + width - radius - 1, y + radius, y + height - radius - 1];
  walkCircle(radius, (a, b) => {
    for (const [dx, dy] of [[a, b], [b, a]]) {
      surface.pixel(left - dx, top - dy, color);
      surface.pixel(right + dx, top - dy, color);
      surface.pixel(right + dx, bottom + dy, color);
      surface.pixel(left - dx, bottom + dy, color);
    }
  });
}

function fillRoundRect(surface, x, y, width, height, radius, color) {
  surface.fillRect(x + radius, y, width - 2 * radius, height, color);
  const [left, right, top, delta] = [x + radius, x + width - radius - 1, y + radius, height - 2 * radius];
  const column = (distance, side) => {
    verticalLine(surface, right + distance, top - side, 2 * side + delta, color);
    verticalLine(surface, left - distance, top - side, 2 * side + delta, color);
  };
  let lastX = 0;
  let lastY = radius;
  walkCircle(radius, (a, b) => {
    if (a < b + 1) column(a, b);
    if (b !== lastY) {
      column(lastY, lastX);
      lastY = b;
    }
    lastX = a;
  });
}

function drawCircle(surface, x, y, radius, color) {
  for (const [dx, dy] of [[0, radius], [0, -radius], [radius, 0], [-radius, 0]]) surface.pixel(x + dx, y + dy, color);
  walkCircle(radius, (a, b) => {
    for (const [dx, dy] of [[a, b], [b, a]]) {
      for (const sideX of [-1, 1]) for (const sideY of [-1, 1]) surface.pixel(x + sideX * dx, y + sideY * dy, color);
    }
  });
}
