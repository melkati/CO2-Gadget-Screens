// SPDX-License-Identifier: GPL-3.0-or-later
//
// Texts and colors of each measurement, as in CO2_Gadget_Measurements.h and CO2_Gadget_TFT.h.
//
// In the data, null means that there is no valid reading and undefined that there is no sensor.

import { COLORS } from "./colors.js";

export const SAMPLE_DATA = {
  co2: 642,
  temperature: 23.4, // Celsius
  humidity: 45,
  pm1: 5,
  pm25: 8,
  pm4: 9,
  pm10: 11,
  fahrenheit: false,
  co2OrangeRange: 700,
  co2RedRange: 1000,
  battery: { level: 85, voltage: 4.0, externalPower: false, showVoltage: false },
  status: { ble: true, bthome: false, wifiRSSI: -55, mqtt: true, espNow: false },
};

export const PARTICLE_NAMES = { pm1: "PM1", pm25: "PM2.5", pm4: "PM4", pm10: "PM10" };
export const SOURCES = ["co2", "temperature", "humidity", ...Object.keys(PARTICLE_NAMES)];

export const isParticles = (source) => Object.hasOwn(PARTICLE_NAMES, source);

// String(float, decimals) of Arduino: at least decimals + 2 characters
const fixed = (value, decimals) => {
  const factor = 10 ** decimals;
  const rounded = (Math.sign(value) * Math.floor(Math.abs(value) * factor + 0.5)) / factor;
  return rounded.toFixed(decimals).padStart(decimals + 2);
};

const shownTemperature = (data) => (data.fahrenheit ? data.temperature * 1.8 + 32 : data.temperature);
export const temperatureUnit = (data) => (data.fahrenheit ? "°F" : "°C");

// Without units, for the big font. Empty when there is no reading
export function mainText(source, data) {
  const value = data[source];
  if (value == null) return "";
  if (source === "co2") return value === 0 || value > 9999 ? "" : String(value);
  if (source === "temperature") {
    const shown = shownTemperature(data);
    return Math.abs(shown) < 99.95 ? fixed(shown, 1) : fixed(shown, 0).trim();
  }
  return String(Math.round(value));
}

// With units, for the small font
export function secondaryText(source, data) {
  if (source === "co2") {
    const text = mainText(source, data);
    return text && `${text}ppm`;
  }
  if (isParticles(source)) return mainText(source, data) || "--";
  if (data[source] == null) return "";
  if (source === "temperature") return fixed(shownTemperature(data), 1) + temperatureUnit(data);
  return `${fixed(data[source], 0)}%`;
}

export function measurementColor(source, data) {
  const value = data[source];
  switch (source) {
    case "co2":
      return value < data.co2OrangeRange ? COLORS.green : value < data.co2RedRange ? COLORS.orange : COLORS.red;
    case "temperature":
      return value >= 30 ? COLORS.orange : value >= 10 ? COLORS.lightgrey : COLORS.skyblue;
    case "humidity":
      if (value <= 25) return COLORS.red;
      if (value < 40) return COLORS.orange;
      if (value <= 60) return COLORS.lightgrey;
      return value < 75 ? COLORS.skyblue : COLORS.blue;
    case "pm25":
      if (value == null) return COLORS.white;
      return value <= 15 ? COLORS.green : value <= 37 ? COLORS.orange : COLORS.red;
    default:
      return COLORS.white; // The limits are only for PM2.5
  }
}

export function batteryVoltageColor({ voltage, externalPower }) {
  if (voltage <= 3.6) return COLORS.red;
  if (voltage <= 3.8) return COLORS.orange;
  return externalPower ? COLORS.skyblue : COLORS.green;
}
