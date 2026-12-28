# CO2 Gadget screens

Gallery of screens for the display of the [CO2 Gadget](https://github.com/melkati/CO2-Gadget), with a preview of each one drawn in the browser. It is part of [issue 335](https://github.com/melkati/CO2-Gadget/issues/335).

**<https://co2gadget-screens.emariete.com/>**

**Draft.** The files use [format 1](docs/format.md) of the firmware, but the version that reads them is not published yet, so they cannot be installed on a device.

## Use

The page is static, without a build step or dependencies. It needs a web server, because browsers do not load JavaScript modules from `file://`. This one opens it at <http://localhost:8765/>:

```bash
node tools/serve.mjs
```

The [editor](docs/editor.md) is in `editor.html`: it makes a screen, or changes one of the gallery, and saves its file.

`?size=240x135`, `?size=320x170` and `?size=320x240` open it with the screens of that display.

## Contents

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `src/gallery.js`, `src/theme.js` | The page |
| `editor.html`, `editor.css`, `src/editor.js` | The page of the [editor](docs/editor.md) |
| `src/document.js` | What the editor does with a file: open, change, save, undo |
| `src/item-types.js` | Types of items and their properties, for the editor |
| `src/device.js` | Address of the user's device, for the [Install button](docs/install.md) |
| `src/format.js` | Reads the JSON files. The only module that decides what is valid |
| `src/render.js` | Draws a screen. `renderScreen()` returns the pixels and `paintScreen()` draws them on a canvas |
| `src/smooth-font.js`, `src/surface.js`, `src/colors.js` | The functions of TFT_eSPI that the firmware uses |
| `src/measurements.js`, `src/displays.js` | Texts, colors and thresholds of the measurements, sample data, and the supported displays |
| `src/cases.js`, `src/layout.js` | Readings to try a screen with, and the texts that overlap or do not fit with them |
| `docs/screen-v1.schema.json`, `tools/schema.mjs` | Schema of the firmware, and a small validator for the tests |
| `src/generated/` | Fonts and icons of the firmware. Do not edit |
| `screens/<id>/<size>.json` | The screens. `screens/index.json` lists them |
| `tools/check-screens.mjs` | Checks the files of `screens/`. `.github/workflows/check-screens.yml` runs it in each pull request |
| `tools/preview.mjs` | Saves images of the screens with normal and extreme readings |
| `docs/` | [Format](docs/format.md), [Install button](docs/install.md), [editor](docs/editor.md) and [differences with the device](docs/differences.md) |

To draw a screen from other code:

```js
import { parseScreen } from "./src/format.js";
import { paintScreen } from "./src/render.js";
import { SAMPLE_DATA } from "./src/measurements.js";

paintScreen(canvas, parseScreen(json), { data: { ...SAMPLE_DATA, co2: 1200 }, scale: 3 });
```

## Share a screen

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Maintenance

It needs Node.js 22.2 or later.

```bash
node --test                    # checks every screen, and compares the built-in ones with captures of real devices
node tools/check-screens.mjs   # only the files of screens/, with warnings about their layout
node tools/build-index.mjs     # after adding or changing files in screens/
node tools/convert-assets.mjs --firmware ../CO2-Gadget --ref origin/development   # after a change of fonts or icons in the firmware
```

## Licenses

- Code and icons: [GPL-3.0-or-later](LICENSE), as the firmware. The icons come from its `icons.h`.
- Fonts (`src/generated/fonts.js`): glyphs of Noto Sans Bold, Copyright 2022 The Noto Project Authors, under the [SIL Open Font License 1.1](licenses/OFL-1.1.txt).
- `src/smooth-font.js` and `src/surface.js` follow the algorithms of [TFT_eSPI](https://github.com/Bodmer/TFT_eSPI) by Bodmer, whose original parts are under the MIT, BSD and FreeBSD licenses.
- Each screen says its own license in its file.
