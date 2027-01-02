# Differences with the device

Reference: CO2-Gadget `4f2d70f` (branch `development`).

| Displays | Code of the firmware | Library |
|---|---|---|
| TFT | `CO2_Gadget_TFT.h` | TFT_eSPI 2.5.43 |
| E-ink | `CO2_Gadget_ScreenMono.h`, `CO2_Gadget_EINK.h` | Adafruit GFX 1.12 |
| OLED | `CO2_Gadget_ScreenMono.h`, `CO2_Gadget_OLED.h` | U8g2 2.36.18 |

## What has been checked

| Display | Main, climate, particles and summary |
|---|---|
| 320x170 | Built-in screens: every pixel is the same as in the captures of a T-Display-S3 |
| 240x135 | Built-in screens and the files of this repository: the same as in the captures of a TTGO T-Display, also with 100% of humidity and, for the files, without readings. Up to 13 isolated pixels of each capture have another red, which that display loses when it is read |
| 320x240 | Only compared with the code. There are no captures of that display |
| E-ink | Only compared with the code. The drawing has not been compared with a real display yet |
| OLED | Only compared with the code. The drawing has not been compared with a real display, and these screens of the firmware have not been tested on one either |

The captures are in `tests/captures/` and `node --test` repeats the comparison. To compare the built-in screens, the test puts the humidity, and in 240x135 the CO2 of the particles screen, in the place that they have there. The captures of 320x170 are also older than "PM" and "2.5" next to the big value, so that label is only checked in 240x135.

The captures were taken with USB power, Bluetooth, WiFi and MQTT on. The rest was only compared with the code: values of the particles in the files, battery icon and voltage, BTHome and ESP-NOW icons, Fahrenheit, texts, lines, rectangles, and backgrounds other than black.

## Known differences

- **Panel**: brightness, contrast, viewing angle and real colors are not simulated. Neither are the remains of the previous image on e-ink displays.
- **Built-in screens**: the device draws them without a file, so they follow its preferences and use the space of a missing sensor. The previews are the files, which always show the same measurements in the same place, 1 or 2 pixels to the right for the humidity below 100% (up to 6 for the CO2 of the particles screen in 240x135). Without a reading, the files show `--`, and the built-in screens `0.0°C` and `0%`, or nothing for the CO2.
- **Preferences** to hide the battery or the status icons are not in the sample data, except the battery voltage, which is hidden as in the device by default. To hide the others, leave out `battery` or `status`.
- **Status icons**: without the warnings (red or orange borders) and without the captive portal circle. Only the default icon sets: Solid Bold on e-ink displays, and Minimal Line on the others. On OLED displays, the icon of a function with problems is drawn inverted, and the previews do not do it.
- **Changes of a value**: the previews always draw the whole screen. The device only draws again what changes, so a line, rectangle or icon in the place of a value can disappear there.
- **Whole numbers written with decimals**, such as `240.0`: the device rejects them, but they are valid for the gallery and for the schema.
- Not drawn: menu, notifications, calibration notice and start-up logo, which are not screens.
