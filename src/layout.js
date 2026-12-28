// SPDX-License-Identifier: GPL-3.0-or-later
//
// Texts that do not fit in the display or in their place, with any of the readings of cases.js. The
// device accepts these files, but a value that changes can erase what it touches.

import { CASES } from "./cases.js";
import { itemBox } from "./render.js";

const isText = ({ type }) => ["value", "units", "text"].includes(type);
// With what a value drawn inverted paints around it
const painted = ({ left, top, right, bottom, margin = 0 }) => ({ left: left - margin, top: top - margin, right: right + margin, bottom: bottom + margin });
const touch = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const contains = (a, b) => a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom;

// Returns a list of { items, readings }: the positions, from 0, of the item that goes outside the
// display or of the two that overlap, and the name of the first readings that show it
export function checkLayout(screen) {
  const found = new Map();
  for (const [readings, data] of Object.entries(CASES)) {
    const all = screen.items.map((item) => itemBox(screen, item, data));
    // Without the ones that a later rectangle hides, which is a way to show a text only without a sensor
    const boxes = all.map((box, index) => (box && screen.items.some((item, later) => later > index && item.type === "rect" && item.fill && all[later] && contains(all[later], box)) ? null : box));
    const add = (...items) => {
      items.sort((a, b) => a - b);
      if (!found.has(items.join())) found.set(items.join(), { items, readings });
    };
    screen.items.forEach((item, index) => {
      const box = boxes[index];
      if (!box || !isText(item)) return;
      if (!contains({ left: 0, top: 0, right: screen.width, bottom: screen.height }, box)) add(index);
      screen.items.forEach((other, otherIndex) => {
        const otherBox = boxes[otherIndex];
        if (!otherBox || otherIndex === index || !touch(painted(box), painted(otherBox))) return;
        if (isText(other) && otherIndex < index) return; // Already found from the other item
        if (other.type === "rect") {
          const inside = { left: otherBox.left + 1, top: otherBox.top + 1, right: otherBox.right - 1, bottom: otherBox.bottom - 1 };
          if (otherIndex < index && contains(other.fill ? otherBox : inside, box)) return;
        }
        add(index, otherIndex);
      });
    });
  }
  return [...found.values()];
}

export function describeLayout({ items: [first, second], readings }) {
  const problem = second === undefined ? `Item ${first + 1} goes outside the display` : `Items ${first + 1} and ${second + 1} overlap`;
  return `${problem} (readings: ${readings})`;
}
