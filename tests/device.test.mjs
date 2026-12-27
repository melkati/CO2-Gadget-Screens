// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceHost, installURL } from "../src/device.js";

test("addresses of a device", () => {
  const valid = {
    "192.168.1.50": "192.168.1.50",
    " http://192.168.1.50/ ": "192.168.1.50",
    "https://CO2Gadget.local/preferences.html?a=1#b": "co2gadget.local",
    "co2-gadget": "co2-gadget",
    "co2.lan:8080": "co2.lan:8080",
  };
  for (const [text, host] of Object.entries(valid)) assert.equal(deviceHost(text), host, text);
  for (const text of ["", " ", "192.168.1", "300.1.1.1", "1.2.3.4.5", "a b", "user@site.com", "javascript:alert(1)", "ftp://a", "a:99999", "[::1]", "<b>"]) {
    assert.equal(deviceHost(text), null, text);
  }
});

test("page of the device to install a screen", () => {
  assert.equal(installURL("co2gadget.local", "co2-wall"), "http://co2gadget.local/screens.html#install=co2-wall");
});
