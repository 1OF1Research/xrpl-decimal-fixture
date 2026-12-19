// Migration fixture for the xrpl.js 6.0.0 decimal-string change.
//
// Each group first pins the naive pre-migration behaviour (the failure
// shape), then pins the exact behaviour this library provides. Pinning
// the naive behaviour matters: if a future Node version changed one of
// those observations, the fixture would say so instead of silently
// stopping measuring the thing it was built to measure.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  add,
  subtract,
  sum,
  compare,
  equals,
  sortXrp,
  canonicalXrp,
  dropsToXrp,
  xrpToDrops,
} from "../src/xrp-decimal.js";

// ------------------------------------------------------------------
// 1. Addition: string concatenation, and float precision loss
// ------------------------------------------------------------------

test("1a. naive + on balance strings concatenates; add() adds", () => {
  // Failure shape, pinned: the operator that used to add numbers now joins text.
  assert.equal("1.5" + "2.25", "1.52.25");
  assert.equal(add("1.5", "2.25"), "3.75");
});

test("1b. naive Number() addition loses precision on large balances; add() is exact", () => {
  // 2^53 + 1 is not representable as a JS number.
  assert.equal(Number("9007199254740993"), 9007199254740992);
  assert.equal(Number("9007199254740993") + Number("1"), 9007199254740992);
  assert.equal(add("9007199254740993", "1"), "9007199254740994");
});

test("1c. addition at full drops precision, past float integer range", () => {
  // The last drop matters: Number() rounds this sum to a whole number
  // with the final micro-unit gone.
  assert.equal(add("99999999999999999.999999", "0.000001"), "100000000000000000");
  assert.equal(add("0.000001", "0.000001"), "0.000002");
  assert.equal(add("0.1", "0.2"), "0.3"); // the classic float trap, exact here
});

test("1d. sum() adds a list exactly; empty list is zero", () => {
  assert.equal(sum(["10.5", "0.25", "0.000001", "100"]), "110.750001");
  assert.equal(sum([]), "0");
});

// ------------------------------------------------------------------
// 2. Ordering: lexicographic string order is not numeric order
// ------------------------------------------------------------------

test("2a. lexicographic comparison orders '9' after '10'; compare() does not", () => {
  // Failure shape, pinned: default string ordering is by code unit.
  assert.equal("9" > "10", true);
  assert.deepEqual(["9", "10", "2"].sort(), ["10", "2", "9"]);
  assert.equal(compare("9", "10"), -1);
  assert.equal(compare("10", "9"), 1);
  assert.deepEqual(sortXrp(["9", "10", "2"]), ["2", "9", "10"]);
});

test("2b. lexicographic comparison orders '100.5' before '99.9'; compare() does not", () => {
  assert.equal("100.5" < "99.9", true); // "1..." sorts before "9..."
  assert.equal(compare("100.5", "99.9"), 1);
  assert.equal(compare("99.9", "100.5"), -1);
  assert.deepEqual(
    sortXrp(["100.5", "99.9", "100.45", "0.000001", "100"]),
    ["0.000001", "99.9", "100", "100.45", "100.5"],
  );
});

test("2c. equality is numeric, not textual", () => {
  assert.equal("1.5" === "1.500000", false); // same value, different strings
  assert.equal(equals("1.5", "1.500000"), true);
  assert.equal(compare("1.5", "1.500000"), 0);
  assert.equal(equals("0", "-0.000000"), true);
});

// ------------------------------------------------------------------
// 3. Large-value round trip near the 100 billion XRP supply cap
// ------------------------------------------------------------------

test("3a. drops -> XRP -> drops is exact just under the supply cap", () => {
  // 100,000,000,000 XRP cap = 100,000,000,000,000,000 drops (1e17),
  // far beyond Number.MAX_SAFE_INTEGER (9,007,199,254,740,991).
  const drops = "99999999999999999"; // 99,999,999,999.999999 XRP
  assert.equal(dropsToXrp(drops), "99999999999.999999");
  assert.equal(xrpToDrops(dropsToXrp(drops)), drops);
});

test("3b. XRP -> drops -> XRP is exact at the supply cap itself", () => {
  const xrp = "100000000000";
  assert.equal(xrpToDrops(xrp), "100000000000000000");
  assert.equal(dropsToXrp(xrpToDrops(xrp)), xrp);
});

test("3c. the smallest unit round-trips, and Number() cannot hold these drops", () => {
  assert.equal(xrpToDrops("0.000001"), "1");
  assert.equal(dropsToXrp("1"), "0.000001");
  assert.equal(dropsToXrp("0"), "0");
  // Why the round trip must not pass through Number():
  assert.equal(Number.isSafeInteger(Number("99999999999999999")), false);
});

// ------------------------------------------------------------------
// 4. Subtraction, negative and zero edge cases
// ------------------------------------------------------------------

test("4a. subtract() is exact, including across zero", () => {
  assert.equal(subtract("3.75", "1.5"), "2.25");
  assert.equal(subtract("1.5", "3.75"), "-2.25");
  assert.equal(subtract("0", "0.000001"), "-0.000001");
  assert.equal(subtract("100000000000", "0.000001"), "99999999999.999999");
});

test("4b. negatives add and order numerically", () => {
  assert.equal(add("-1.5", "1.5"), "0");
  assert.equal(add("-1.5", "-1.5"), "-3");
  assert.equal(compare("-2", "-1"), -1);
  assert.equal(compare("-0.000001", "0"), -1);
  assert.deepEqual(sortXrp(["0", "-1.5", "1", "-0.000001"]), [
    "-1.5",
    "-0.000001",
    "0",
    "1",
  ]);
});

test("4c. zero canonicalises: no negative zero, no padded forms", () => {
  assert.equal(canonicalXrp("-0"), "0");
  assert.equal(canonicalXrp("-0.000000"), "0");
  assert.equal(canonicalXrp("0.000000"), "0");
  assert.equal(canonicalXrp("1.500000"), "1.5");
  assert.equal(dropsToXrp("-1500000"), "-1.5");
  assert.equal(xrpToDrops("-1.5"), "-1500000");
});

// ------------------------------------------------------------------
// 5. Input discipline: what this fixture refuses, and why
// ------------------------------------------------------------------

test("5a. more than 6 fractional digits is refused, never rounded", () => {
  assert.throws(() => add("0.0000001", "0"), RangeError);
  assert.throws(() => xrpToDrops("1.1234567"), RangeError);
});

test("5b. non-plain-decimal shapes are refused", () => {
  for (const bad of ["", " ", "1e3", "1E3", ".5", "1.", "+1", "1,000", "1.5.2", "abc", "NaN", "Infinity", "--1", "007.5", "00"]) {
    assert.throws(() => canonicalXrp(bad), RangeError, JSON.stringify(bad));
  }
  for (const bad of ["", "1.5", "1e6", "+1", "abc"]) {
    assert.throws(() => dropsToXrp(bad), RangeError, JSON.stringify(bad));
  }
});

test("5c. non-string inputs are refused: numbers are exactly what we are migrating away from", () => {
  assert.throws(() => add(1.5, "2.25"), TypeError);
  assert.throws(() => compare("1", 2), TypeError);
  assert.throws(() => dropsToXrp(1500000), TypeError);
});
