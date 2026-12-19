# xrpl-decimal-fixture

An offline migration fixture for the **xrpl.js 6.0.0** decimal-string change:
exact arithmetic on XRP amounts held as decimal strings, with no float
ever touching a value.

## What changed in xrpl.js 6.0.0

In xrpl.js 6.0.0 (XRPLF/xrpl.js, `packages/xrpl/HISTORY.md`), `dropsToXrp()`
and `getXrpBalance()` changed their return type: they now return **decimal
strings** instead of JavaScript numbers.

That is the right direction for correctness — a JS number cannot hold every
XRP amount exactly — but it breaks code written against the old return type
in three quiet ways. Code that used to receive a number and now receives a
string does not throw; it just starts giving wrong answers.

## The three failure shapes

### 1. `+` concatenates instead of adding

```js
// before (numbers)
1.5 + 2.25            // 3.75

// after (strings, unmigrated code)
"1.5" + "2.25"        // "1.52.25"  -- not an error, just wrong

// migrated
add("1.5", "2.25")    // "3.75"
```

The obvious patch, converting with `Number()` first, trades this failure
for the next one.

### 2. `Number()` loses precision on large values

```js
Number("9007199254740993") + Number("1")   // 9007199254740992 -- the +1 vanished
Number("99999999999999999")               // not a safe integer (cap-scale drops)

add("9007199254740993", "1")              // "9007199254740994"
add("99999999999999999.999999", "0.000001") // "100000000000000000"
```

2^53 is about 9.007 × 10^15. The XRP supply cap is 100,000,000,000 XRP,
which is 1 × 10^17 drops — two orders of magnitude past the point where
floats stop counting one by one.

### 3. String ordering is lexicographic, not numeric

```js
"9" > "10"          // true  -- "9" sorts after "1..."
"100.5" < "99.9"    // true  -- "1..." sorts before "9..."
["9", "10", "2"].sort()  // ["10", "2", "9"]

compare("9", "10")       // -1
compare("100.5", "99.9") // 1
sortXrp(["9", "10", "2"]) // ["2", "9", "10"]
```

Any `sort()`, `<`, `>`, or "largest balance" scan over raw balance strings
inherits this ordering unless it goes through a numeric comparison.

## What this fixture provides

`src/xrp-decimal.js` — a small, dependency-free library. Every XRP string
is parsed once into an integer count of drops held in a `BigInt`
(1 XRP = 1,000,000 drops), all arithmetic happens on that integer, and
results are formatted back to a canonical decimal string.

| Function | Meaning |
| --- | --- |
| `add(a, b)` / `subtract(a, b)` / `sum(list)` | exact arithmetic on XRP decimal strings |
| `compare(a, b)` | numeric ordering: `-1`, `0`, or `1` |
| `equals(a, b)` | numeric equality (`"1.5"` equals `"1.500000"`) |
| `sortXrp(list)` | a new array in ascending numeric order |
| `dropsToXrp(drops)` | drops integer string (or BigInt) → canonical XRP string |
| `xrpToDrops(xrp)` | XRP decimal string → drops integer string |
| `canonicalXrp(value)` | canonical form of an accepted XRP string |
| `parseXrpToDrops(value)` / `formatDropsAsXrp(drops)` | the BigInt core the above are built on |

Canonical form: no leading zeros, no trailing fractional zeros, no
exponent notation, and negative zero canonicalises to `"0"`.

Input discipline, stated plainly:

- At most **6 fractional digits**. A seventh digit would be finer than one
  drop; it is refused with a `RangeError`, never rounded.
- Only plain decimal strings are accepted. Exponent notation, `".5"`,
  `"1."`, `"+"` signs, thousands separators, and leading zeros are refused.
- Numbers are refused with a `TypeError`. Accepting a number would let the
  exact failure this fixture exists to catch back in through the side door.
- Negative amounts are supported as arithmetic values (a delta or a
  subtraction result can be negative), and negative drops convert
  symmetrically. A real ledger balance is never negative; the fixture
  models the arithmetic, not ledger validity, and does not enforce the
  100 billion XRP supply cap either — amounts above it still add, subtract,
  compare, and round-trip exactly.

## The test suite

`test/xrp-decimal.test.js`, run with the built-in `node:test` runner.
Each group pins the naive pre-migration behaviour first (so the fixture
keeps measuring the failure shape, not just the fix), then the exact
behaviour:

1. **Addition** — concatenation on `+`, precision loss through `Number()`,
   exact addition at full drops precision.
2. **Ordering** — `"9"` vs `"10"` and `"100.5"` vs `"99.9"`, where
   lexicographic order gives the wrong answer; numeric equality across
   different spellings of the same value.
3. **Large-value round trip** — a balance just under the 100 billion XRP
   supply cap, and the cap itself, round-tripping drops → XRP → drops
   exactly, plus the one-drop minimum.
4. **Negative and zero edge cases** — subtraction across zero, negative
   ordering, and zero canonicalisation.
5. **Input discipline** — the refused shapes from the list above.

## How to run

```sh
node --test
```

That is all. No install step: there are no dependencies, and `node:test`
and `BigInt` are part of Node itself (Node 18 or later).

## Language note

The house default for new builds is Rust. This fixture is plain JavaScript
on purpose, and the exception is the point: the code it protects is
JavaScript consuming xrpl.js, so the migration fixture has to run in the
same runtime, against the same string and number behaviour, as the code
being migrated. A Rust model would prove the arithmetic; only a JS fixture
proves the JS failure shapes.

## Honest bound

This fixture **models the documented string semantics** of the xrpl.js
6.0.0 change — decimal-string amounts at drops precision — from the
library's published history. It does **not** import xrpl.js, does not talk
to any network or ledger, and does not verify xrpl.js itself. It proves
that, given amounts in that documented shape, the arithmetic here is exact
and the three failure shapes above are real and are avoided. Checking a
specific installed xrpl.js build's output against these semantics is a
separate step, owed by whoever runs the migration.

## Licence

MIT — see `LICENSE`.
