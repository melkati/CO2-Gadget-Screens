// SPDX-License-Identifier: GPL-3.0-or-later
//
// The history of a measurement, for the charts and the statistics, as in CO2_Gadget_History.h.
//
// data.history has a list for each source, with one value per minute, the oldest first, and null
// where there is no data.

export const HISTORY_SOURCES = ["co2", "pm25"];
export const MAX_HOURS = 24;
export const STATS = ["min", "max", "average", "period"];

const SCALES = {
  co2: { bottom: 400, tops: [1200, 1600, 2000, 3000, 5000, 10000] },
  pm25: { bottom: 0, tops: [25, 50, 100, 250, 500, 1000] },
};
const PM25_LIMITS = [15, 37];

const valuesOf = (source, data) => data.history?.[source] ?? [];

// Hours of the chart: 1, 2, 4... up to the maximum, as the history grows
function period(values, maxHours) {
  let hours = 1;
  while (hours < maxHours && hours * 60 < values.length) hours *= 2;
  return Math.min(hours, maxHours);
}

// null without data
export function historyStat(source, stat, maxHours, data) {
  const values = valuesOf(source, data);
  const hours = period(values, maxHours);
  if (stat === "period") return hours;
  const valid = values.slice(-hours * 60).filter((value) => value !== null);
  if (!valid.length) return null;
  if (stat === "average") return Math.floor((valid.reduce((sum, value) => sum + value, 0) + Math.floor(valid.length / 2)) / valid.length);
  return stat === "min" ? Math.min(...valid) : Math.max(...valid);
}

// What to draw in each column of a chart. Rows count from the bottom:
//   { columns: [{ value, first, end }], limits }
// with value null without data, first <= row < end, and limits the rows of the orange and red ones
export function historyChart({ source, hours, width, height, fill }, data) {
  const values = valuesOf(source, data);
  const { bottom, tops } = SCALES[source];
  const highest = historyStat(source, "max", hours, data) ?? 0;
  const top = tops.find((step) => step >= highest) ?? tops.at(-1);
  const points = period(values, hours) * 60;
  const heightOf = (value) => 1 + Math.floor(((Math.max(bottom, Math.min(top, value)) - bottom) * (height - 1)) / (top - bottom));

  let previous = 0;
  const columns = Array.from({ length: width }, (_, column) => {
    // The highest value of its minutes, so that the peaks are always seen
    const start = Math.floor((column * points) / width);
    const end = Math.max(start + 1, Math.floor(((column + 1) * points) / width));
    let value = null;
    for (let index = start; index < end; index++) {
      const minute = values[values.length - points + index] ?? null;
      if (minute !== null && (value === null || minute > value)) value = minute;
    }
    const rows = value === null ? 0 : heightOf(value);
    const drawn = { value, first: 0, end: rows };
    if (!fill && rows > 0) {
      drawn.first = Math.max(0, rows - 2);
      if (previous > 0) Object.assign(drawn, { first: Math.min(drawn.first, previous - 1), end: Math.max(rows, previous) }); // Joined with the one before
    }
    previous = rows;
    return drawn;
  });
  const limits = source === "co2" ? [data.co2OrangeRange, data.co2RedRange] : PM25_LIMITS;
  return { columns, limits: limits.filter((limit) => limit > bottom && limit < top).map((limit) => heightOf(limit) - 1) };
}

// A made-up day that ends with the current value. peak is the highest value
export function sampleHistory(current, lowest, peak, minutes = MAX_HOURS * 60) {
  const day = (hour) => 0.75 * Math.exp(-((hour - 9) ** 2) / 5) + Math.exp(-((hour - 19) ** 2) / 4) + 0.35 * Math.exp(-((hour - 14) ** 2) / 1.5);
  const values = Array.from({ length: MAX_HOURS * 60 }, (_, minute) => {
    const wave = 0.03 * Math.sin(minute / 7) + 0.02 * Math.sin(minute / 2.3);
    return Math.round(lowest + (peak - lowest) * Math.max(0, Math.min(1, day(minute / 60) + wave)));
  });
  // The last hour goes to the current value
  for (let minute = 0; minute < 60; minute++) values[values.length - 60 + minute] = Math.round(values.at(-61) + ((current - values.at(-61)) * (minute + 1)) / 60);
  return values.slice(-minutes);
}
