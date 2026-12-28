// SPDX-License-Identifier: GPL-3.0-or-later
//
// What does not depend on the type of display: which items are drawn, and their texts.

import { historyStat } from "./history.js";
import { measurementText, unitsText } from "./measurements.js";

// Without the sensor of its source, nothing of the item is drawn
export const isHidden = ({ source }, data) => source !== null && data[source] === undefined;

// getItemText()
export function itemText(item, data) {
  if (item.type === "text") return item.text;
  if (item.type === "units") return unitsText(item.source, data);
  const value = item.stat ? String(historyStat(item.source, item.stat, item.hours, data) ?? "") : measurementText(item.source, data);
  const units = item.stat === "period" ? " h" : unitsText(item.source, data);
  return item.label + (value || "--") + (item.units ? units : "");
}

// Part of width that is on the left of x
export const beforeX = ({ align }, width) => (align === "right" ? width : align === "center" ? Math.floor(width / 2) : 0);
