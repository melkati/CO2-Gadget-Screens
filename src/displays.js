// SPDX-License-Identifier: GPL-3.0-or-later
//
// Displays of the CO2 Gadget and what changes between them (see CO2_Gadget_TFT.h,
// CO2_Gadget_EINK.h and CO2_Gadget_OLED.h).
// type is the "display" of the files. No size is in two types.

const FONT_ROLES = { small: "FontNotoSansBold20", mini: "FontNotoSansBold15pt_mp" };

export const DISPLAYS = {
  "240x135": {
    type: "tft",
    width: 240,
    height: 135,
    name: "240×135",
    boards: "TTGO T-Display",
    fonts: { ...FONT_ROLES, big: "FontNotoSansBold90ptDigits" },
    bigFontBelowBaseline: 18, // BIG_FONT_BELOW_BASELINE
    espNowIconY: 1,
  },
  "320x170": {
    type: "tft",
    width: 320,
    height: 170,
    name: "320×170",
    boards: "LilyGO T-Display-S3",
    fonts: { ...FONT_ROLES, big: "FontNotoSansBold120ptDigits" },
    bigFontBelowBaseline: 20,
    espNowIconY: 2,
  },
  "320x240": {
    type: "tft",
    width: 320,
    height: 240,
    name: "320×240",
    boards: "ST7789 of 240×320",
    fonts: { ...FONT_ROLES, big: "FontNotoSansBold120ptDigits" },
    bigFontBelowBaseline: 20,
    espNowIconY: 2,
  },
  "250x122": eink(250, 122, "E-ink of 2.13″: DEPG0213BN, GDEM0213B74", "Digits_NotoSans_Bold46pt7b", 66, 52),
  "212x104": eink(212, 104, "E-ink of 2.13″: GDEW0213M21", "Digits_NotoSans_Bold38pt7b", 55, 43),
  "296x128": eink(296, 128, "E-ink of 2.9″", "Digits_NotoSans_Bold48pt7b", 69, 54),
  "200x200": eink(200, 200, "E-ink of 1.54″", "Digits_NotoSans_Bold38pt7b", 55, 43),
  "128x64": { ...eink(128, 64, "OLED: SH1106", "u8g2_font_7Segments_26x42_mn", 42, 32), type: "oled" },
};

export const defaultBackground = (type) => (type === "eink" ? "white" : "black");

// The last ones are MONO_BIG_HEIGHT and MONO_BIG_DIGIT_WIDTH
function eink(width, height, boards, bigFont, bigHeight, bigDigitWidth) {
  return { type: "eink", width, height, name: `${width}×${height}`, boards, fonts: { big: bigFont }, bigHeight, bigDigitWidth };
}
