# Differences with the device

Reference: `CO2_Gadget_TFT.h` in CO2-Gadget `55c6316` and TFT_eSPI 2.5.43.

## What has been checked

| Display | Main, climate, particles and summary |
|---|---|
| 320x170 | Every pixel is the same as in the captures of a T-Display-S3 |
| 240x135 | Every pixel has the right shape, compared with captures of a TTGO T-Display. The colors were only checked roughly: that display loses their low bits when it is read |
| 320x240 | Only compared with the code. There are no captures of that display |

The captures are in `tests/captures/` and `node --test` repeats the comparison. They were taken with USB power, Bluetooth, WiFi and MQTT on. The battery icon, the battery voltage, the BTHome and ESP-NOW icons, the cyan and orange WiFi icons and Fahrenheit were only compared with the code.

## Known differences

- **Panel**: brightness, contrast, viewing angle and real colors are not simulated.
- **Values chosen by the user**: on the device, the main screen shows the main and secondary values set in the preferences. Its file always shows CO2, temperature, PM2.5 and humidity, the automatic choice with a particle sensor.
- **Missing sensors**: the value is not drawn, but the others stay in place. The device moves the values of the main screen and the rows of the summary to fill the gap. If a climate value is missing, the device can also show 0 where the preview shows nothing.
- **Preferences** to hide the battery or the status icons are not in the sample data, except the battery voltage, which is hidden as in the device by default. To hide the others, leave out `battery` or `status`.
- **Status icons**: without the warnings (red or orange borders) and without the captive portal circle. Only the default icon set (Minimal Line).
- **Backgrounds other than black**: the firmware does not have them yet. Here, the pure black pixels of the temperature and humidity icons take the background color, and their almost black edges remain.
- **Text, lines and rectangles** are not in the firmware yet, so there is nothing to compare them with. The same goes for `label`, `icon`, `align` and fixed colors in the small values.
- Not drawn: menu, notifications, calibration notice and start-up logo, which are not screens.
