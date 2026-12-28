// SPDX-License-Identifier: GPL-3.0-or-later
//
// Converts the fonts and icons of the CO2 Gadget firmware to JavaScript modules, so that the
// previews use exactly the same pixels as the device. It only reads the firmware repository.
//
//   node tools/convert-assets.mjs [--firmware ../CO2-Gadget] [--ref origin/development] [--u8g2 <folder>]
//
// The fonts of the OLED displays are in the U8g2 library, which PlatformIO gets when esp32dev_OLED is
// built. Its folder is usually <firmware>/.pio/libdeps/esp32dev_OLED/U8g2.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { convertU8g2Font } from "./u8g2-font.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FONTS = ["FontNotoSansBold15pt_mp", "FontNotoSansBold20", "FontNotoSansBold90ptDigits", "FontNotoSansBold120ptDigits"];
const GFX_FONTS = ["NotoSans_SemiCondensed_Bold10pt7b", "NotoSans_Bold6pt7b", "Digits_NotoSans_Bold38pt7b", "Digits_NotoSans_Bold46pt7b", "Digits_NotoSans_Bold48pt7b"];
const U8G2_FONTS = ["u8g2_font_6x13B_tf", "u8g2_font_5x7_tf", "u8g2_font_7Segments_26x42_mn"];
const STATUS_ICONS = ["iconWiFi", "iconWiFiMed", "iconWiFiLow", "iconBLE", "iconBTHome", "iconMQTT", "iconEspNow", "iconUSB"];
const COLOR_ICONS = ["iconHumidity", "iconTemperature"];
const INVERTED_ICONS = ["iconBluetoothBW", "iconTempBW", "iconHumidityBW"]; // 1 is drawn

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
}

const firmware = resolve(root, option("firmware", "../CO2-Gadget"));
const u8g2 = resolve(root, option("u8g2", join(firmware, ".pio/libdeps/esp32dev_OLED/U8g2")));
const ref = option("ref", "origin/development");
const git = (...args) => execFileSync("git", ["-C", firmware, ...args], { encoding: "utf8", maxBuffer: 64 << 20 });
const commit = git("rev-parse", "--short=12", `${ref}^{commit}`).trim();
const readSource = (file) => git("show", `${commit}:${file}`);

// Numbers of the C array called name
function readArray(source, name) {
  const match = source.match(new RegExp(`\\b${name}\\s*\\[\\d*\\]\\s*(?:PROGMEM)?\\s*=\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`${name} not found`);
  return match[1].replace(/\/\/.*$/gm, "").match(/0x[0-9a-f]+|\d+/gi).map(Number);
}

// Smooth font of TFT_eSPI (vlw format): 6 numbers of 32 bits, 7 more for each glyph and then the
// bitmaps, with 1 byte (alpha) for each pixel. See Smooth_font.cpp in TFT_eSPI.
function convertFont(name) {
  const bytes = Buffer.from(readArray(readSource(`${name}.h`), name));
  const count = bytes.readUInt32BE(0);
  const glyphs = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const field = (n) => bytes.readInt32BE(24 + i * 28 + n * 4);
    // [code, height, width, advance, dY, dX, offset in the bitmaps]
    const glyph = [field(0), field(1), field(2), field(3), field(4), field(5), offset];
    glyphs.push(glyph);
    offset += glyph[1] * glyph[2];
  }
  const start = 24 + count * 28;
  if (start + offset > bytes.length) throw new Error(`${name} is truncated`);
  return {
    ascent: bytes.readUInt32BE(16),
    descent: bytes.readUInt32BE(20),
    glyphs,
    bitmaps: bytes.subarray(start, start + offset).toString("base64"),
  };
}

// Font of Adafruit_GFX, with 1 bit for each pixel. The digit fonts have other glyphs, all empty
function convertGfxFont(name) {
  const source = readSource(`${name}.h`);
  const bytes = Buffer.from(readArray(source, `${name}Bitmaps`));
  const [, table] = source.match(new RegExp(`${name}Glyphs\\[\\]\\s*PROGMEM\\s*=\\s*\\{([\\s\\S]*?)\\};`)) ?? [];
  if (!table) throw new Error(`${name}: glyphs not found`);
  const glyphs = [];
  const bitmaps = [];
  let offset = 0;
  [...table.matchAll(/\{([^}]*)\}/g)].forEach(([, numbers], index) => {
    const [start, width, height, advance, xOffset, yOffset] = numbers.split(",").map(Number);
    const code = 0x20 + index;
    if (name.startsWith("Digits") && (code < 0x30 || code > 0x39)) return;
    const length = Math.ceil((width * height) / 8);
    if (start + length > bytes.length) throw new Error(`${name} is truncated`);
    bitmaps.push(bytes.subarray(start, start + length));
    glyphs.push([code, offset, width, height, advance, xOffset, yOffset]);
    offset += length;
  });
  return { glyphs, bitmaps: Buffer.concat(bitmaps).toString("base64") };
}

// Text of one of the icon sets of icons.h
function readIconSet(name) {
  const source = readSource("icons.h");
  const start = source.search(new RegExp(`^#(el)?if CO2_GADGET_ICON_SET == ${name}$`, "m"));
  const end = source.indexOf("#elif", start + 1);
  if (start < 0 || end < 0) throw new Error("Icon set not found in icons.h");
  return source.slice(start, end);
}

function readIcon(set, name) {
  const bytes = readArray(set, name);
  if (bytes.length !== 32) throw new Error(`${name}: wrong size`);
  return Array.from({ length: 16 }, (_, row) => (bytes[row * 2] << 8) | bytes[row * 2 + 1]);
}

// Text characters, and only the digits of the big font
function convertOledFont(name) {
  const source = readFileSync(join(u8g2, "src/clib/u8g2_fonts.c"), "latin1");
  return convertU8g2Font(source, name, (code) => (name.includes("7Segments") ? code >= 0x30 && code <= 0x39 : (code >= 0x20 && code < 0x7f) || code === 0xb0));
}

function convertMonoIcons(setName) {
  const set = readIconSet(setName);
  const icons = Object.fromEntries(STATUS_ICONS.filter((name) => name !== "iconBLE").map((name) => [name, readIcon(set, name)]));
  for (const name of INVERTED_ICONS) icons[name] = readIcon(set, name).map((row) => row ^ 0xffff);
  return icons;
}

// The first icon set (Minimal Line) is the default one of the TFT displays
function convertIcons() {
  const set = readIconSet("ICON_SET_MINIMAL_LINE");
  const icons = Object.fromEntries(STATUS_ICONS.map((name) => [name, readIcon(set, name)]));
  for (const name of COLOR_ICONS) {
    const pixels = readArray(set, name);
    if (pixels.length !== 256) throw new Error(`${name}: wrong size`);
    icons[name] = pixels;
  }
  return icons;
}

function write(file, header, name, value) {
  const path = join(root, "src", "generated", file);
  mkdirSync(dirname(path), { recursive: true });
  const body = Object.entries(value).map(([key, item]) => `  ${key}: ${JSON.stringify(item)},`).join("\n");
  writeFileSync(path, `${header}//\n// Generated by tools/convert-assets.mjs from CO2-Gadget ${commit}. Do not edit.\n\nexport const ${name} = {\n${body}\n};\n`);
  console.log(`${path}: ${Object.keys(value).join(", ")}`);
}

const FONT_LICENSE =
  "// SPDX-FileCopyrightText: 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)\n// SPDX-License-Identifier: OFL-1.1\n//\n// Glyphs of Noto Sans Bold as bitmaps. License: licenses/OFL-1.1.txt\n";
write(
  "fonts.js",
  FONT_LICENSE,
  "FONTS",
  Object.fromEntries(FONTS.map((name) => [name, convertFont(name)])),
);
write("gfx-fonts.js", FONT_LICENSE, "GFX_FONTS", Object.fromEntries(GFX_FONTS.map((name) => [name, convertGfxFont(name)])));
write(
  "oled-fonts.js",
  "// SPDX-FileComment: Bitmap fonts of the U8g2 library. 6x13B and 5x7 are X11 fonts in the public domain.\n// 7Segments_26x42 was made with Fony, and the library does not say its license.\n",
  "OLED_FONTS",
  Object.fromEntries(U8G2_FONTS.map((name) => [name, convertOledFont(name)])),
);
write(
  "icons.js",
  "// SPDX-License-Identifier: GPL-3.0-or-later\n//\n// Icons of icons.h: status icons as 16 rows of 16 bits (0 is drawn), color icons as RGB565 pixels.\n",
  "ICONS",
  convertIcons(),
);
write(
  "mono-icons.js",
  "// SPDX-License-Identifier: GPL-3.0-or-later\n//\n// Icons of icons.h for displays of one color, as 16 rows of 16 bits (0 is drawn).\n",
  "ICONS",
  { eink: convertMonoIcons("ICON_SET_SOLID_BOLD"), oled: convertMonoIcons("ICON_SET_MINIMAL_LINE") }, // The default sets
);
