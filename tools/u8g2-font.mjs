// SPDX-License-Identifier: GPL-3.0-or-later
//
// Reads a font of the U8g2 library, as u8g2_font.c.

// Bytes of the C strings of a font
function readBytes(source, name) {
  const start = source.indexOf(`const uint8_t ${name}[`);
  if (start < 0) throw new Error(`${name} not found`);
  const size = Number(/\[(\d+)\]/.exec(source.slice(start))[1]);
  const bytes = [];
  const text = source.slice(source.indexOf("=", start));
  for (const [, part] of text.slice(0, text.search(/;[\r\n]/)).matchAll(/"((?:[^"\\]|\\[^])*)"/g)) {
    for (const [, octal, escaped, character] of part.matchAll(/\\([0-7]{1,3})|\\([^0-7])|([^\\])/g)) {
      const escapes = { n: 10, r: 13, t: 9, v: 11, f: 12, a: 7, b: 8 };
      bytes.push(octal ? parseInt(octal, 8) : (escapes[escaped] ?? (escaped ?? character).charCodeAt(0)));
    }
  }
  if (bytes.length !== size && bytes.length !== size - 1) throw new Error(`${name}: ${bytes.length} bytes, and not ${size}`);
  return bytes;
}

// The same result as convertGfxFont() in convert-assets.mjs. isUsed(code) chooses the glyphs
export function convertU8g2Font(source, name, isUsed) {
  const font = readBytes(source, name);
  const [, , bits0, bits1, bitsWidth, bitsHeight, bitsX, bitsY, bitsAdvance] = font;
  const glyphs = [];
  const bitmaps = [];
  for (let position = 23; font[position + 1]; position += font[position + 1]) {
    let bit = (position + 2) * 8;
    const read = (count) => Array.from({ length: count }, (_, index) => ((font[(bit + index) >> 3] >> ((bit + index) & 7)) & 1) << index).reduce((sum, value) => sum + value, (bit += count) * 0);
    const signed = (count) => read(count) - (1 << (count - 1));
    const [width, height, x, y, advance] = [read(bitsWidth), read(bitsHeight), signed(bitsX), signed(bitsY), signed(bitsAdvance)];
    if (!isUsed(font[position])) continue;
    const pixels = [];
    while (width && pixels.length < width * height) {
      const [empty, filled] = [read(bits0), read(bits1)];
      do pixels.push(...Array(empty).fill(0), ...Array(filled).fill(1));
      while (read(1));
    }
    const bytes = new Array(Math.ceil((width * height) / 8)).fill(0);
    pixels.slice(0, width * height).forEach((pixel, index) => (bytes[index >> 3] |= pixel << (7 - (index & 7))));
    glyphs.push([font[position], bitmaps.length, width, height, advance, x, -(height + y)]);
    bitmaps.push(...bytes);
  }
  return { glyphs, bitmaps: Buffer.from(bitmaps).toString("base64") };
}
