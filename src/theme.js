// SPDX-License-Identifier: GPL-3.0-or-later
//
// Light or dark, as in the web of the device. Loaded before the styles so that the page does not flash.

(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  let saved = null;
  try {
    saved = localStorage.getItem("theme");
  } catch {
    // Storage is not available: follow the system
  }
  const apply = () => root.setAttribute("theme", saved ?? (system.matches ? "dark" : "light"));
  apply();
  system.addEventListener("change", apply);
  addEventListener("DOMContentLoaded", () => {
    document.getElementById("themeButton").addEventListener("click", () => {
      saved = root.getAttribute("theme") === "dark" ? "light" : "dark";
      apply();
      try {
        localStorage.setItem("theme", saved);
      } catch {
        // Not saved, but it works until the page is closed
      }
    });
  });
})();
