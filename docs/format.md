# Format used for now

It follows the draft of [issue 335](https://github.com/melkati/CO2-Gadget/issues/335) (`"format": 1`). `src/format.js` checks it and turns it into the object that the rest of the code uses.

## Items

| `type` | Fields | In the draft |
|---|---|---|
| `value`, `"font": "big"` | `source`, `x`, `y` (right end and bottom of the digits), `color` | Yes |
| `value`, `"font": "small"` | `source`, `x`, `y` (top), `color`, `align`, `label`, `icon` | Yes, except `label` and `icon` |
| `icons` | `x`, `y` | Yes |
| `units` | `source`, `x`, `y`, `color` | No. Units next to the big value |
| `battery`, `batteryVoltage` | `x`, `y` | No |
| `text` | `text`, `x`, `y`, `color`, `align` | Only mentioned |
| `line` | `x`, `y`, `x2`, `y2`, `color` | Only mentioned |
| `rect` | `x`, `y`, `width`, `height`, `radius`, `fill`, `color` | Only mentioned |

- `source`: `co2`, `temperature`, `humidity`, `pm1`, `pm25`, `pm4`, `pm10`. The draft does not list them.
- `color`: `auto` (thresholds of the measurement), a name of TFT_eSPI in lowercase, or `#rrggbb`.
- `align`: `left` (default in the small font), `center` or `right`. The big font only supports `right`.
- `description` is another addition, at the top level.
- Items of an unknown type are skipped with a warning. Any other mistake rejects the file.

## To do when the format is final

1. Adapt `src/format.js`, the files of `screens/` and this page. Nothing else should depend on the names.
2. Check each addition of the table above: whether it exists in the firmware and with what name.
3. Main screen: decide how a file says "the main value chosen by the user" and "the secondary ones", or whether that is only for the built-in screens.
4. Confirm that `y` is the bottom in the big font and the top in the small one.
5. Missing sensors: confirm that the value is left out and the rest does not move.
6. `mini` font: the draft names it, but it only has the letters "m" and "p", so here it is only used for "ppm" through `units`. The firmware has to reject it for anything else or not offer it.
7. Limits: size of the file, number of items and length of the texts. Here there is only a limit of 200 characters per text.
8. Characters that the small font does not have, such as "₂": the device draws a box. Decide whether to reject them.
9. Compare new item types with captures of a device, and add them to `tests/captures/`.
10. Remove the `provisional` mark from `tools/build-index.mjs` and the notice from `index.html`.
