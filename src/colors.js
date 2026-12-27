// SPDX-License-Identifier: GPL-3.0-or-later
//
// Colors are RGB565, as in the displays. The names are those of TFT_eSPI.h without "TFT_".

export const COLORS = {
  black: 0x0000,
  navy: 0x000f,
  darkgreen: 0x03e0,
  darkcyan: 0x03ef,
  maroon: 0x7800,
  purple: 0x780f,
  olive: 0x7be0,
  lightgrey: 0xd69a,
  darkgrey: 0x7bef,
  blue: 0x001f,
  green: 0x07e0,
  cyan: 0x07ff,
  red: 0xf800,
  magenta: 0xf81f,
  yellow: 0xffe0,
  white: 0xffff,
  orange: 0xfda0,
  greenyellow: 0xb7e0,
  pink: 0xfe19,
  brown: 0x9a60,
  gold: 0xfea0,
  silver: 0xc618,
  skyblue: 0x867d,
  violet: 0x915c,
};

// Name or "#rrggbb" to RGB565, or undefined if it is not a color
export function parseColor(text) {
  if (typeof text !== "string") return undefined;
  if (Object.hasOwn(COLORS, text)) return COLORS[text];
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text);
  if (!match) return undefined;
  const [red, green, blue] = match.slice(1).map((part) => parseInt(part, 16));
  return ((red >> 3) << 11) | ((green >> 2) << 5) | (blue >> 3);
}

// TFT_eSPI::alphaBlend(), with its rounding
export function blend(alpha, foreground, background) {
  const redBlue = background & 0xf81f;
  const green = background & 0x07e0;
  const newRedBlue = redBlue + (Math.imul((foreground & 0xf81f) - redBlue, alpha >> 2) >>> 6);
  const newGreen = green + (Math.imul((foreground & 0x07e0) - green, alpha) >>> 8);
  return (newRedBlue & 0xf81f) | (newGreen & 0x07e0);
}
