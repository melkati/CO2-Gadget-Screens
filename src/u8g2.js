// SPDX-License-Identifier: GPL-3.0-or-later
//
// How the OLED displays draw: the functions of U8g2 2.36 that CO2_Gadget_OLED.h uses, on a Surface.
// The same functions as in gfx.js, for render-mono.js.

import { drawGlyph, loadGfxFont } from "./gfx.js";

export const FONTS = {
  small: { name: "u8g2_font_6x13B_tf", ascent: 9, height: 11 },
  mini: { name: "u8g2_font_5x7_tf", ascent: 6, height: 7 },
};
export const BIG_MARGIN = 2;
export const ICON_STEP = 20;
export const HAS_WIFI_LEVELS = false;

// u8g2_GetUTF8Width(): the last character counts with its pixels, and the margin of the first one twice
export function textWidth({ name }, text) {
  const { glyphs } = loadGfxFont(name);
  const drawn = Array.from(text, (character) => glyphs.get(character.codePointAt(0))).filter(Boolean);
  const width = drawn.reduce((sum, [, , , advance]) => sum + advance, 0);
  const [, lastWidth, , lastAdvance, lastOffset] = drawn.at(-1) ?? [0, 0];
  return lastWidth ? width - lastAdvance + lastWidth + lastOffset + Math.max(0, drawn[0][4]) : width;
}

// y is the top
export function drawText(surface, { name, ascent }, x, y, text, color) {
  const font = loadGfxFont(name);
  for (const character of text) {
    const code = character.codePointAt(0);
    drawGlyph(surface, font, x, y + ascent, code, color);
    x += font.glyphs.get(code)?.[3] ?? 0;
  }
}

// drawMonoRect()
export function drawRect(surface, x, y, width, height, radius, fill, color) {
  width += Math.min(0, x);
  height += Math.min(0, y);
  x = Math.max(0, x);
  y = Math.max(0, y);
  if (width <= 0 || height <= 0) return;
  radius = Math.min(radius, Math.trunc((Math.min(width, height) - 2) / 2));
  if (radius < 1) return fill ? surface.fillRect(x, y, width, height, color) : surface.drawRect(x, y, width, height, color);

  const [left, right, top, bottom] = [x + radius, x + width - radius - 1, y + radius, y + height - radius - 1];
  const corner = (a, b) => {
    for (const [dx, dy] of [[a, b], [b, a]]) {
      for (const column of [left - dx, right + dx]) {
        surface.fillRect(column, top - dy, 1, fill ? dy + 1 : 1, color);
        surface.fillRect(column, fill ? bottom : bottom + dy, 1, fill ? dy + 1 : 1, color);
      }
    }
  };
  let f = 1 - radius;
  let ddfX = 1;
  let ddfY = -2 * radius;
  let a = 0;
  let b = radius;
  corner(a, b);
  while (a < b) {
    if (f >= 0) {
      b--;
      ddfY += 2;
      f += ddfY;
    }
    a++;
    ddfX += 2;
    f += ddfX;
    corner(a, b);
  }
  const innerWidth = width - 2 * radius - 2;
  const innerHeight = height - 2 * radius - 2;
  if (fill) {
    surface.fillRect(left + 1, y, innerWidth, radius + 1, color);
    surface.fillRect(left + 1, bottom, innerWidth, radius + 1, color);
    surface.fillRect(x, top + 1, width, innerHeight, color);
  } else {
    surface.fillRect(left + 1, y, innerWidth, 1, color);
    surface.fillRect(left + 1, y + height - 1, innerWidth, 1, color);
    surface.fillRect(x, top + 1, 1, innerHeight, color);
    surface.fillRect(x + width - 1, top + 1, 1, innerHeight, color);
  }
}
