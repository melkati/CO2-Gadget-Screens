# Install button

The gallery sends nothing to the device. The button opens the page of the device in another tab, and that page gets the screen from the gallery:

```text
http://<device>/screens.html#install=<id>
```

A page with HTTPS can open a page of the local network, but in most browsers it cannot send requests to it. A page of the device can read the gallery, because GitHub Pages answers with `Access-Control-Allow-Origin: *`. The firmware does not need to accept requests from other sites.

The address of the device is written by the user, and stays in the storage of the browser. The gallery never takes it from its own URL, because a link could then lead to another site.

**The page of the device does not do this yet**, so the button is hidden. Add `?install` to the address of the gallery to show it. This is what the page of the device needs.

## What the page of the device has to do

1. Read `#install=<id>` when it opens, and also in the `hashchange` event. Ignore an `id` that does not match `^[a-z0-9-]{1,16}$`. Then take it out of the address with `history.replaceState()`, so that reloading the page does not ask again.
2. Read `screens/index.json` of the gallery. Its address, `https://co2gadget-screens.emariete.com/`, is fixed in the firmware, and never comes from the link: if not, any site could offer its own files.
3. Find the screen with that `id`. `files` has the path of the file for each size, inside `screens/`. The size is the one of `/api/screens`. If it is not there, say that the screen is not available for that display.
4. Compare its `format` with the ones that the firmware reads. If it is newer, say that the firmware must be updated first, without getting the file.
5. Read the file, and continue as with a file chosen by the user: show its name and author, let the user choose the screen that it replaces, and **wait for the user to press Install**. Any page can open this link, so it must never install anything by itself.
6. If the gallery does not answer, offer to download the file from it and choose it by hand.

```json
{
  "version": 1,
  "screens": [
    { "id": "co2-wall", "format": 1, "name": "CO2 wall", "files": { "240x135": "co2-wall/240x135.json" } }
  ]
}
```

These parts of `index.json`, the paths and `?size=` cannot change after a firmware that uses them is published.

The page of the device can also have a link to the gallery with its size: `?size=240x135`.
