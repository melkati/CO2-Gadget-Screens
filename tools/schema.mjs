// SPDX-License-Identifier: GPL-3.0-or-later
//
// Checks a value with a JSON schema. Only the keywords of docs/screen-v1.schema.json: any other one
// is an error, so that none is ignored by mistake.

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b); // Enough for constants without objects
const TYPES = {
  object: isObject,
  array: Array.isArray,
  string: (value) => typeof value === "string",
  integer: Number.isInteger,
  boolean: (value) => typeof value === "boolean",
};
const NOTES = ["$schema", "$id", "title", "description", "default", "definitions", "then", "else"];

// Returns the list of mistakes, empty if the value is valid
export function checkSchema(schema, value, root = schema, path = "") {
  const check = (inner, innerValue = value, innerPath = path) => checkSchema(inner, innerValue, root, innerPath);
  const isValid = (inner) => check(inner).length === 0;
  const length = typeof value === "string" ? [...value].length : NaN;
  const KEYWORDS = {
    type: (type) => TYPES[type](value),
    const: (constant) => isSame(constant, value),
    enum: (list) => list.some((constant) => isSame(constant, value)),
    minimum: (limit) => typeof value !== "number" || value >= limit,
    maximum: (limit) => typeof value !== "number" || value <= limit,
    minLength: (limit) => !(length < limit),
    maxLength: (limit) => !(length > limit),
    pattern: (pattern) => typeof value !== "string" || new RegExp(pattern, "u").test(value),
    minItems: (limit) => !Array.isArray(value) || value.length >= limit,
    maxItems: (limit) => !Array.isArray(value) || value.length <= limit,
    required: (names) => !isObject(value) || names.every((name) => Object.hasOwn(value, name)),
    anyOf: (list) => list.some(isValid),
    not: (inner) => !isValid(inner),
    // These give the mistakes of the schemas inside them
    $ref: (reference) => check(reference.replace("#/", "").split("/").reduce((inner, name) => inner[name], root)),
    allOf: (list) => list.flatMap((inner) => check(inner)),
    if: (condition) => check((isValid(condition) ? schema.then : schema.else) ?? {}),
    items: (inner) => (Array.isArray(value) ? value.flatMap((item, index) => check(inner, item, `${path}/${index}`)) : []),
    properties: (list) =>
      isObject(value) ? Object.keys(list).filter((name) => Object.hasOwn(value, name)).flatMap((name) => check(list[name], value[name], `${path}/${name}`)) : [],
  };
  return Object.entries(schema).flatMap(([keyword, argument]) => {
    if (NOTES.includes(keyword)) return [];
    if (!Object.hasOwn(KEYWORDS, keyword)) throw new Error(`Unknown keyword in the schema: ${keyword}`);
    const result = KEYWORDS[keyword](argument);
    if (Array.isArray(result)) return result;
    return result ? [] : [`${path || "/"}: ${keyword} ${JSON.stringify(argument)}`];
  });
}
