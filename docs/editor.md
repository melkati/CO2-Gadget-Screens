# Editor

<https://co2gadget-screens.emariete.com/editor.html> makes a screen without writing its JSON. It has the same drawing (`src/render.js`) and the same checks (`src/format.js`) as the gallery.

- **Start** with an empty screen, a copy of one of the gallery, or a file, which can also be dropped on the page. `editor.html?screen=<id>&size=<size>` opens one of the gallery.
- **Items**: add them, drag them, and change their properties. With several selected, they are moved, aligned, copied, reordered or deleted together. One item is aligned with the display, and several with each other.
- **Readings**: choose the longest values, or without sensors, to see how the screen changes.
- **Check** says if the device accepts the file, with its messages, and the size and other limits. The warnings are texts that overlap or go outside the display with some readings.
- **Download** saves the file. To use it, choose it in the Screens page of the device. The editor cannot install it: that page only accepts links to the screens of the gallery ([why](install.md)).

A file can be downloaded with errors, to continue later. What the editor does not know in a file is kept.

The work is stored in the browser after each change, so it is still there after reloading or closing the page. It is not sent anywhere.

## Keyboard

| Key | In the display |
|---|---|
| Arrows, with Shift 10 pixels | Move the selected items |
| Delete | Delete them |
| Ctrl+D, Ctrl+A, Escape | Duplicate, select all, select none |
| Ctrl+Z, Ctrl+Y | Undo and redo, in the whole page |

Select the items in their list, with Ctrl or Shift for several. On a phone, use the "Select several" button.

## Another type of item

1. `src/format.js`: its properties in `readItem()`, as the firmware reads them, and its name in `TYPES`. Update the schema in `docs/`.
2. `src/render.js`: its drawing in `DRAW`, and its place in `itemBox()`. The same in `src/render-mono.js`, for the displays of one color.
3. `src/item-types.js`: its name, the fields to show and how it starts. The editor needs nothing else.

`tests/editor.test.mjs` checks that every type can be added in every size, and that the choices, limits and default values of the editor are those of the format.

For another display, add it to `src/displays.js`.

When the size changes to a display of another type, the colors go back to the automatic ones, because e-ink and OLED displays only have black and white. The positions do not change.
