# Share a screen

1. Choose an `id` that no other folder of `screens/` has: 1 to 16 lowercase letters, digits and hyphens.
2. Create `screens/<id>/<size>.json`. The size is `240x135`, `320x170` or `320x240`. One is enough, and all three are better. `name`, `author`, `license` and `description` must be the same in all of them.
3. Write it with [format 1](docs/format.md). The easiest way is the [editor](https://co2gadget-screens.emariete.com/editor.html), empty or with a copy of another screen, if its license allows it.
4. Look at it with long values, and without readings or sensors:

   ```bash
   node tools/preview.mjs <id>     # saves preview/<id>.png
   node tools/serve.mjs            # the gallery, at http://localhost:8765/
   ```

5. Update the list and check everything. The same check runs in each pull request:

   ```bash
   node tools/build-index.mjs
   node tools/check-screens.mjs
   ```

6. Open a pull request with the files of `screens/`.

Node.js 22.2 or later is needed, and nothing else has to be installed.

## Rules

- **Your own work**, or a work whose license allows it. Say who made it in `author`: a nickname is fine. Do not write an email address, because the file is public.
- **License**: `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT` or `GPL-3.0-or-later`.
- One screen in each pull request.

## Errors and warnings

An **error** must be corrected: the device would not accept the file, or it does not follow the rules of the gallery.

A **warning** says that a text goes outside the display or overlaps another item with some readings. Correct it if you can: on the device, a value that changes can erase what it touches.

## Advice

- Leave space for `9999` ppm, `-19.9` °C, `100` % and `1000` ug/m3. From 10000 ppm the device shows `--`.
- Write `source` also in the titles and boxes of a measurement, so that they disappear without its sensor.
- To say that a sensor is missing, write a text and then a filled rectangle on it with the `source` of that sensor: the text is only seen without it.
- The automatic color of a high humidity is a dark blue, difficult to read on black. Use it in a band or a box and not in the text.
