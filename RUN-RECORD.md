# Run record

- Date: 2026-12-19T15:00:00Z (run performed 2026-12-19, America/Chicago morning)
- Runtime: Node v24.22.1
- Command: `node --test` from the fixture root
- Exit code: 0
- Result: 16 tests, 16 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo
- Dependencies installed: none (there are none to install)

## Full output

```text
✔ 1a. naive + on balance strings concatenates; add() adds (9.104799ms)
✔ 1b. naive Number() addition loses precision on large balances; add() is exact (0.297576ms)
✔ 1c. addition at full drops precision, past float integer range (0.354963ms)
✔ 1d. sum() adds a list exactly; empty list is zero (3.221066ms)
✔ 2a. lexicographic comparison orders '9' after '10'; compare() does not (4.297602ms)
✔ 2b. lexicographic comparison orders '100.5' before '99.9'; compare() does not (0.29972ms)
✔ 2c. equality is numeric, not textual (2.795467ms)
✔ 3a. drops -> XRP -> drops is exact just under the supply cap (0.471758ms)
✔ 3b. XRP -> drops -> XRP is exact at the supply cap itself (2.529167ms)
✔ 3c. the smallest unit round-trips, and Number() cannot hold these drops (0.378639ms)
✔ 4a. subtract() is exact, including across zero (0.215574ms)
✔ 4b. negatives add and order numerically (0.219209ms)
✔ 4c. zero canonicalises: no negative zero, no padded forms (0.289655ms)
✔ 5a. more than 6 fractional digits is refused, never rounded (0.743727ms)
✔ 5b. non-plain-decimal shapes are refused (3.139744ms)
✔ 5c. non-string inputs are refused: numbers are exactly what we are migrating away from (2.025761ms)
ℹ tests 16
ℹ suites 0
ℹ pass 16
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1216.844995
```

(Timings inside the output are from this run and vary per run; the counts
and the exit code are the load-bearing parts.)

## Failures

None in the final run. One fault was caught and fixed during the build,
before the recorded run: an early draft of test 4c expected leading-zero
input (`"007.500000"`) to canonicalise to `"7.5"`, while the library —
by its stated input discipline — refuses leading-zero forms. The test was
wrong, not the library: the draft expectation was removed, and leading-zero
forms (`"007.5"`, `"00"`) are now pinned as refused inputs in test 5b.
Recorded here because a run record that only ever shows a clean pass hides
where the package is sensitive.

## Sensitivity — where this fixture breaks, stated plainly

- **More than 6 fractional digits:** refused by design (`RangeError`).
  An amount finer than one drop cannot be represented exactly in drops;
  a caller holding such a string must decide its own rounding before
  calling this library. Sensitivity point: the exact input `"0.0000001"`.
- **Non-plain-decimal shapes:** exponent notation, `".5"`, `"1."`, `"+"`
  signs, thousands separators, and leading zeros are refused, not
  normalised. If a real xrpl.js build ever emits one of these shapes,
  this fixture will refuse it loudly rather than misread it — and the
  refusal is the signal to re-check the documented semantics.
- **Naive-behaviour pins:** tests 1a, 1b, 2a, 2b, and 3c assert the
  *broken* pre-migration behaviour of plain JS (`+` concatenation,
  `Number()` rounding, lexicographic sort) so the fixture keeps measuring
  the failure shapes. Those pins rest on standard ECMAScript semantics
  and IEEE 754 double behaviour on Node v24.22.1; on a hypothetical
  runtime where they changed, those specific tests would fail first,
  which is the intended early warning.
- **No xrpl.js import:** the fixture models the documented 6.0.0 string
  semantics; it does not verify any installed xrpl.js build. That check
  is separate and still owed at migration time (see README, "Honest bound").
- **No supply-cap or ledger-validity enforcement:** amounts above
  100 billion XRP, and negative amounts, are valid arithmetic inputs
  here. Callers needing ledger rules must apply them separately.
