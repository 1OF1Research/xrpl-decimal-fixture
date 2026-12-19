// Exact decimal-string arithmetic for XRP amounts, as returned by
// xrpl.js 6.0.0 (dropsToXrp / getXrpBalance now return decimal strings).
//
// Every value is parsed once into an integer count of drops held in a
// BigInt (1 XRP = 1,000,000 drops, so 6 fractional decimal digits).
// No Number / float ever touches a value, so addition, subtraction and
// ordering stay exact at any magnitude a string can carry.
//
// Canonical output form:
//   - no leading zeros in the integer part (except the single digit "0")
//   - no trailing zeros in the fractional part, and no trailing "."
//   - negative zero is canonicalised to "0"
//   - never exponent notation

export const DROPS_PER_XRP = 1_000_000n;
export const XRP_FRACTION_DIGITS = 6;

// Integer part: "0" or a non-zero digit followed by digits.
// Fraction part (optional): "." followed by 1 to 6 digits.
// An optional leading "-" is the only sign accepted.
const XRP_PATTERN = /^-?(0|[1-9]\d*)(?:\.(\d{1,6}))?$/;
const DROPS_PATTERN = /^-?(0|[1-9]\d*)$/;

function assertString(value, name) {
  if (typeof value !== "string") {
    throw new TypeError(`${name} must be a decimal string, got ${typeof value}`);
  }
}

/**
 * Parse an XRP decimal string into an exact BigInt count of drops.
 * @param {string} value e.g. "100.5", "-0.000001", "0"
 * @returns {bigint} drops
 * @throws {TypeError} if value is not a string
 * @throws {RangeError} if value is not a plain decimal string with at
 *   most 6 fractional digits (exponent notation, ".5", "1.", "1e3",
 *   more than 6 fractional digits, empty strings, etc. are rejected
 *   rather than silently rounded)
 */
export function parseXrpToDrops(value) {
  assertString(value, "value");
  const match = XRP_PATTERN.exec(value);
  if (match === null) {
    throw new RangeError(
      `not an XRP decimal string with at most ${XRP_FRACTION_DIGITS} fractional digits: ${JSON.stringify(value)}`,
    );
  }
  const negative = value.startsWith("-");
  const integerPart = BigInt(match[1]);
  const fractionPart = BigInt((match[2] ?? "").padEnd(XRP_FRACTION_DIGITS, "0") || "0");
  const drops = integerPart * DROPS_PER_XRP + fractionPart;
  return negative ? -drops : drops;
}

/**
 * Format an exact BigInt count of drops as a canonical XRP decimal string.
 * @param {bigint} drops
 * @returns {string}
 */
export function formatDropsAsXrp(drops) {
  if (typeof drops !== "bigint") {
    throw new TypeError(`drops must be a BigInt, got ${typeof drops}`);
  }
  if (drops === 0n) return "0";
  const negative = drops < 0n;
  const magnitude = negative ? -drops : drops;
  const integerPart = magnitude / DROPS_PER_XRP;
  const fractionPart = magnitude % DROPS_PER_XRP;
  const sign = negative ? "-" : "";
  if (fractionPart === 0n) return `${sign}${integerPart.toString()}`;
  const fraction = fractionPart
    .toString()
    .padStart(XRP_FRACTION_DIGITS, "0")
    .replace(/0+$/, "");
  return `${sign}${integerPart.toString()}.${fraction}`;
}

/** Canonicalise any accepted XRP decimal string. */
export function canonicalXrp(value) {
  return formatDropsAsXrp(parseXrpToDrops(value));
}

/** Exact addition of two XRP decimal strings. Returns a canonical string. */
export function add(a, b) {
  return formatDropsAsXrp(parseXrpToDrops(a) + parseXrpToDrops(b));
}

/** Exact subtraction: a - b. Returns a canonical string (may be negative). */
export function subtract(a, b) {
  return formatDropsAsXrp(parseXrpToDrops(a) - parseXrpToDrops(b));
}

/** Exact sum of a list of XRP decimal strings. Empty list sums to "0". */
export function sum(values) {
  if (!Array.isArray(values)) {
    throw new TypeError(`values must be an array, got ${typeof values}`);
  }
  let total = 0n;
  for (const value of values) total += parseXrpToDrops(value);
  return formatDropsAsXrp(total);
}

/**
 * Numeric ordering of two XRP decimal strings.
 * @returns {-1 | 0 | 1} -1 if a < b, 0 if equal, 1 if a > b
 */
export function compare(a, b) {
  const left = parseXrpToDrops(a);
  const right = parseXrpToDrops(b);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** True if the two XRP decimal strings are numerically equal. */
export function equals(a, b) {
  return compare(a, b) === 0;
}

/** Return a new array of XRP decimal strings in ascending numeric order. */
export function sortXrp(values) {
  if (!Array.isArray(values)) {
    throw new TypeError(`values must be an array, got ${typeof values}`);
  }
  return [...values].sort(compare);
}

/**
 * Convert a drops integer string to a canonical XRP decimal string.
 * Drops are indivisible, so the input must be an integer string
 * (a BigInt is also accepted). Negative drops are accepted for
 * symmetry with signed balance arithmetic; a real ledger balance
 * is never negative.
 * @param {string | bigint} drops e.g. "1500000"
 * @returns {string} e.g. "1.5"
 */
export function dropsToXrp(drops) {
  if (typeof drops === "bigint") return formatDropsAsXrp(drops);
  assertString(drops, "drops");
  if (!DROPS_PATTERN.test(drops)) {
    throw new RangeError(`not a drops integer string: ${JSON.stringify(drops)}`);
  }
  return formatDropsAsXrp(BigInt(drops));
}

/**
 * Convert an XRP decimal string to a drops integer string.
 * Exact inverse of dropsToXrp at drops precision.
 * @param {string} value e.g. "1.5"
 * @returns {string} e.g. "1500000"
 */
export function xrpToDrops(value) {
  return parseXrpToDrops(value).toString();
}
