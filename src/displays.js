// SPDX-License-Identifier: GPL-3.0-or-later
//
// Displays of the CO2 Gadget and what changes between them (see CO2_Gadget_TFT.h).

const FONT_ROLES = { small: "FontNotoSansBold20", mini: "FontNotoSansBold15pt_mp" };

export const DISPLAYS = {
  "240x135": {
    width: 240,
    height: 135,
    name: "240×135",
    boards: "TTGO T-Display",
    fonts: { ...FONT_ROLES, big: "FontNotoSansBold90ptDigits" },
    bigFontBelowBaseline: 18, // BIG_FONT_BELOW_BASELINE
    espNowIconY: 1,
  },
  "320x170": {
    width: 320,
    height: 170,
    name: "320×170",
    boards: "LilyGO T-Display-S3",
    fonts: { ...FONT_ROLES, big: "FontNotoSansBold120ptDigits" },
    bigFontBelowBaseline: 20,
    espNowIconY: 2,
  },
  "320x240": {
    width: 320,
    height: 240,
    name: "320×240",
    boards: "ST7789 of 240×320",
    fonts: { ...FONT_ROLES, big: "FontNotoSansBold120ptDigits" },
    bigFontBelowBaseline: 20,
    espNowIconY: 2,
  },
};
