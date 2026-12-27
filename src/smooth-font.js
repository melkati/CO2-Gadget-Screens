// SPDX-License-Identifier: GPL-3.0-or-later
//
// Text with the smooth fonts of TFT_eSPI 2.5.43. It follows Smooth_font.cpp, Sprite.cpp and
// textWidth() in TFT_eSPI.cpp, including their quirks, to get the same pixels.

import { FONTS } from "./generated/fonts.js";
import { blend } from "./colors.js";
import { Surface } from "./surface.js";

const cache = new Map();

export function loadFont(name) {
  if (!cache.has(name)) cache.set(name, new SmoothFont(FONTS[name]));
  return cache.get(name);
}

const codes = (text) => Array.from(text, (character) => character.codePointAt(0));

class SmoothFont {
  constructor({ ascent, descent, glyphs, bitmaps }) {
    this.bitmaps = Uint8Array.from(atob(bitmaps), (character) => character.charCodeAt(0));
    this.glyphs = new Map();
    this.ascent = ascent;
    let maxDescent = descent;
    for (const [code, height, width, advance, dY, dX, offset] of glyphs) {
      this.glyphs.set(code, { height, width, advance, dY, dX, offset });
      const isNormal = (code > 0x20 && code < 0xa0 && code !== 0x7f) || code > 0xff;
      if (isNormal) maxDescent = Math.max(maxDescent, height - dY);
    }
    this.height = ascent + maxDescent;
    this.spaceWidth = Math.floor(((ascent + descent) * 2) / 7);
  }

  // With digits, the last character also counts with its full advance, as in drawNumber()
  textWidth(text, digits = false) {
    const list = codes(text);
    let width = 0;
    list.forEach((code, index) => {
      const glyph = this.glyphs.get(code);
      if (code === 0x20) width += this.spaceWidth;
      else if (!glyph) width += this.spaceWidth + 1;
      else {
        if (width === 0 && glyph.dX < 0) width -= glyph.dX;
        width += index < list.length - 1 || digits ? glyph.advance : glyph.dX + glyph.width;
      }
    });
    return width;
  }

  // Left margin that drawCanvasText() skips. It looks for the first byte of the text in UTF-8, not
  // for its first character
  leftMargin(text) {
    const byte = new TextEncoder().encode(text)[0];
    return this.glyphs.get(byte)?.dX ?? 0;
  }

  draw(surface, text, x, y, color, background) {
    for (const code of codes(text)) {
      if (code === 0x20) {
        x += this.spaceWidth;
        continue;
      }
      const glyph = this.glyphs.get(code);
      if (!glyph) {
        surface.drawRect(x, y, this.spaceWidth, this.ascent, color);
        x += this.spaceWidth + 1;
        continue;
      }
      if (x === 0) x -= glyph.dX;
      this.#drawGlyph(surface, glyph, x + glyph.dX, y + this.ascent - glyph.dY, color, background);
      x += glyph.advance;
    }
  }

  #drawGlyph(surface, glyph, left, top, color, background) {
    let index = glyph.offset;
    for (let y = top; y < top + glyph.height; y++) {
      for (let x = left; x < left + glyph.width; x++) {
        const alpha = this.bitmaps[index++];
        if (alpha === 0 || x < 0 || y < 0 || x >= surface.width || y >= surface.height) continue;
        surface.pixel(x, y, alpha === 0xff ? color : blend(alpha, color, background));
      }
    }
  }

  // The text on a background, as wide as the text
  render(text, color, background) {
    const sprite = new Surface(this.textWidth(text), this.height, background);
    this.draw(sprite, text, 0, 0, color, background);
    return sprite;
  }
}
