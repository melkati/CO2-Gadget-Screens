# Format of the screens

The files of `screens/` use format 1 of the firmware. Its reference is [`docs/screens.md`](https://github.com/melkati/CO2-Gadget/blob/development/docs/screens.md) in the `development` branch of CO2-Gadget, not published in a stable version yet ([issue 335](https://github.com/melkati/CO2-Gadget/issues/335)). This repository follows its commit `58b5ce5` (branch `feat/screens-oled`), which also has the e-ink and OLED displays.

| File | Source |
|---|---|
| `docs/screen-v1.schema.json` | Exact copy of the schema of the firmware |
| `screens/` `main`, `climate`, `particles`, `summary`, `chart`, `co2-tile`, `room` | Exact copies of `docs/screens/examples/`, except the description of `particles` on e-ink and OLED displays |
| `screens/room-co2` | The `room` examples for e-ink and OLED displays. They have another `id` and name because they are not the same design as the one for TFT displays |
| The other folders of `screens/` | Designs of this repository |

## How the files are checked

`src/format.js` follows the reader of the firmware (`parseScreenFile()` in `CO2_Gadget_ScreenFile.h`): the same limits, the same mistakes in the same order, and the number of the wrong item from 1, as the device says it on the serial port.

The schema does not find these mistakes. `src/format.js` does:

- Items that start or end outside their display, and a `radius` of more than half of the shortest side.
- Limits in bytes, when there are characters of more than one byte: `name`, `author`, `license`, `text` and `label`.
- All the texts and labels together: 256 bytes at most, counting one more for each one.
- Files of more than 4096 bytes, and objects or lists inside a property that the format does not know.

`src/format.js` is less strict than the device in one thing: it accepts whole numbers written with decimals (`10.0`), and the device should not.

## Later versions of the format

Each file says its version in `format`, and `index.json` repeats it, so that a device knows if it can use a screen before getting it. To keep the screens working:

- A new firmware must continue to read the old formats, and draw them in the same way.
- An old firmware rejects a `format` that it does not know. It ignores the properties that it does not know, and rejects unknown types, sources, fonts and colors. So whatever an old firmware cannot ignore without spoiling the screen needs a new version.
- A screen uses the lowest format that can draw it, so that it works in more devices. A screen that is already in the gallery does not change to a newer one: it is shared as another screen, with its own `id`.

## When the firmware is published

1. Compare the schema, the examples and `parseScreenFile()` with the published ones, and update the commit above.
2. Check that the page of the device does what [the Install button](install.md) needs.
3. When that firmware is published, take the notice out of `index.html`, and `canInstall` out of `src/gallery.js`.
