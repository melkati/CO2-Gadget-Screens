// SPDX-License-Identifier: GPL-3.0-or-later
//
// Address of the user's device. The gallery sends nothing to it: it only opens its page, which gets
// the screen from here and asks before installing it (docs/install.md).

// What the user writes, such as "192.168.1.50" or "http://co2gadget.local/", as host or host:port.
// Returns null if it cannot be the address of a device
export function deviceHost(text) {
  const written = text.trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, "");
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(written)) return null;
  // Browsers complete numbers: 192.168.1 would be 192.168.0.1
  if (/^[\d.]+(:|$)/.test(written) && !/^\d+(\.\d+){3}(:|$)/.test(written)) return null;
  try {
    return new URL(`http://${written}`).host;
  } catch {
    return null;
  }
}

export const installURL = (host, id) => `http://${host}/screens.html#install=${encodeURIComponent(id)}`;

const KEY = "device";

// Without permission to store it, the address is asked again in each visit
let current = null;
try {
  current = deviceHost(localStorage.getItem(KEY) ?? "");
} catch {}

export const savedHost = () => current;

export function saveHost(host) {
  current = host;
  try {
    localStorage.setItem(KEY, host);
  } catch {}
}
