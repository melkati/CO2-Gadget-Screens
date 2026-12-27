# Format of the screens

The files of `screens/` use format 1 of the firmware. Its reference is `docs/screens.md` in CO2-Gadget, which for now is only in the branch `feat/screen-json` ([issue 335](https://github.com/melkati/CO2-Gadget/issues/335)), not merged yet. This repository follows its commit `b300d8a`.

| File | Source |
|---|---|
| `docs/screen-v1.schema.json` | Exact copy of the schema of the firmware |
| `screens/` `main`, `climate`, `particles`, `summary`, `co2-tile`, `room` | Exact copies of `docs/screens/examples/` |
| `screens/` `co2-only`, `night`, `tiles` | Examples of this repository |

## How the files are checked

`src/format.js` follows the reader of the firmware (`parseScreenFile()` in `CO2_Gadget_ScreenFile.h`): the same limits, the same mistakes in the same order, and the number of the wrong item from 1, as the device says it on the serial port.

The schema does not find these mistakes. `src/format.js` does:

- Items that start or end outside their display, and a `radius` of more than half of the shortest side.
- Limits in bytes, when there are characters of more than one byte: `name`, `author`, `license`, `text` and `label`.
- All the texts and labels together: 256 bytes at most, counting one more for each one.
- Files of more than 4096 bytes, and objects or lists inside a property that the format does not know.

`src/format.js` is stricter than the device in one thing: the numbers of `size` must be numbers, not texts. It is less strict in another: it accepts whole numbers written with decimals (`10.0`), and the device should not.

## When the firmware is merged

1. Compare the schema, the examples and `parseScreenFile()` with the merged ones, and update the commit above.
2. Take the notice out of `index.html`, and the `provisional` mark out of `tools/build-index.mjs`.
