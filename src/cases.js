// SPDX-License-Identifier: GPL-3.0-or-later
//
// Readings to try each screen with: the usual ones, the longest ones, and without readings or sensors.

import { sampleHistory } from "./history.js";
import { SAMPLE_DATA } from "./measurements.js";

const NO_PARTICLES = { pm1: undefined, pm25: undefined, pm4: undefined, pm10: undefined };
const HIGH_HISTORY = { co2: sampleHistory(9999, 420, 9999), pm25: sampleHistory(1000, 5, 1000) };
const NO_READING = { history: {}, co2: null, temperature: null, humidity: null, pm1: null, pm25: null, pm4: null, pm10: null };

export const CASES = Object.fromEntries(
  Object.entries({
    Normal: {},
    // The device shows "--" for the CO2 from 10000 ppm
    High: { co2: 9999, temperature: 38.5, humidity: 100, pm1: 1000, pm25: 1000, pm4: 1000, pm10: 1000, history: HIGH_HISTORY },
    Cold: { co2: 850, temperature: -19.9, humidity: 7, pm1: 0, pm25: 22, pm4: 25, pm10: 31 },
    "No reading": NO_READING,
    "No particles": NO_PARTICLES,
    "Only CO2": { ...NO_PARTICLES, temperature: undefined, humidity: undefined },
    "No CO2": { co2: undefined },
    Longest: { co2: 9999, temperature: -28.8, humidity: 100, pm1: 1000, pm25: 1000, pm4: 1000, pm10: 1000, history: HIGH_HISTORY },
    Fahrenheit: { temperature: -28.8, fahrenheit: true },
    "First hours": { history: { co2: sampleHistory(642, 430, 1180, 100), pm25: sampleHistory(8, 3, 31, 100) } },
  }).map(([name, data]) => [name, { ...SAMPLE_DATA, ...data }]),
);
