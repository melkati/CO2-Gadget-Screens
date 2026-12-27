# Differences with the device

Reference: `CO2_Gadget_TFT.h` in CO2-Gadget `b300d8a` (branch `feat/screen-json`, not merged yet) and TFT_eSPI 2.5.43.

## What has been checked

| Display | Main, climate, particles and summary |
|---|---|
| 320x170 | Every pixel is the same as in the captures of a T-Display-S3, except the label of the particles screen |
| 240x135 | Every pixel has the right shape, compared with captures of a TTGO T-Display, with the same exception. The colors were only checked roughly: that display loses their low bits when it is read |
| 320x240 | Only compared with the code. There are no captures of that display |

**Label of the particles screen**: the captures are of the firmware before "PM" and "2.5" were next to the big value. It only had "PM", in the place of "2.5". The test puts the old label back to compare every pixel, and checks that the new one only changes its own place. The new label has not been compared with a device.

The captures are in `tests/captures/` and `node --test` repeats the comparison. They show the built-in screens, not screens read from files, and were taken with USB power, Bluetooth, WiFi and MQTT on. The rest was only compared with the code: battery icon and voltage, BTHome and ESP-NOW icons, cyan and orange WiFi icons, Fahrenheit, texts, lines, rectangles, and backgrounds other than black.

## Known differences

- **Panel**: brightness, contrast, viewing angle and real colors are not simulated.
- **Built-in screens**: the device draws them without a file, so they follow its preferences and use the space of a missing sensor. The previews are the files, which always show the same measurements in the same place. Without a reading, the files show `--`, and the built-in screens `0.0°C` and `0%`, or nothing for the CO2.
- **`icons`, `battery` and `batteryVoltage` with a `source`**: without that sensor they are not drawn here, as the reference of the format says. The firmware `b300d8a` draws them.
- **Preferences** to hide the battery or the status icons are not in the sample data, except the battery voltage, which is hidden as in the device by default. To hide the others, leave out `battery` or `status`.
- **Status icons**: without the warnings (red or orange borders) and without the captive portal circle. Only the default icon set (Minimal Line).
- **Changes of a value**: the previews always draw the whole screen. The device only draws again what changes, so a line, rectangle or icon in the place of a value can disappear there.
- Not drawn: menu, notifications, calibration notice and start-up logo, which are not screens.
