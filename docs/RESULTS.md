# Live eval results: toy and hard suites

Live comparison of the one-shot **bare** baseline against the tool-using **harness**, on `deepseek-v4.1-flash` via OpenCode Go. Each case was run **3 times in each mode**. Official pass/fail is a final `node --test` run after the attempt.

These numbers are from a real run on 4 December 2026. Traces and raw JSON live in `eval_results/` on the machine that ran the eval (that folder is gitignored and is not in this repo).

**When:** started 15:18 IST (Asia/Calcutta), finished 16:10 IST. Toy wall time 179.5s; hard wall time 1766.0s (about 29 minutes), including a few hung API calls.

**Token budget:** 3 passes were used, not 2. Combined spend was **1,083,819** tokens, under the ~1.5M threshold that would have dropped the run to 2 passes.

## Toy suite (for contrast)

5 tiny single-file bugs in `evals/cases/`. Harness step limit: 15.

Passes per case: 3 completed of 3 requested.

| Case | Bare pass | Bare mean steps | Bare mean time | Bare mean tokens | Harness pass | Harness mean steps | Harness mean time | Harness mean tokens |
|---|---|---|---|---|---|---|---|---|
| 01_sum_to_n | 3/3 | 1.0 | 2.7s | 640 | 3/3 | 5.0 | 8.9s | 7,552 |
| 02_is_even | 3/3 | 1.0 | 2.2s | 528 | 3/3 | 5.0 | 8.9s | 7,814 |
| 03_unique | 3/3 | 1.0 | 2.5s | 660 | 3/3 | 5.0 | 7.9s | 8,483 |
| 04_slugify | 3/3 | 1.0 | 3.0s | 706 | 3/3 | 5.0 | 11.5s | 8,598 |
| 05_factorial | 3/3 | 1.0 | 1.8s | 613 | 3/3 | 5.0 | 8.8s | 7,975 |
| **All cases** | **15/15** | 1.0 | 2.5s | 630 | **15/15** | 5.0 | 9.2s | 8,084 |

**Bare pass rate:** 15/15 (100.0%)
**Harness pass rate:** 15/15 (100.0%)
**Total tokens:** bare 9,443, harness 121,264, combined 130,707

Results file on the eval machine: `eval_results/live-multipass/toy-live.md` (and `.json`).

## Hard suite

12 cases in `evals/cases-hard/`: 5 multi-file bugs (`mf*`), 4 vague issue reports (`v*`), 3 vendored real bugs from [vercel/ms](https://github.com/vercel/ms) (`r*`). Harness step limit: 25.

Passes per case: 3 completed of 3 requested.

| Case | Bare pass | Bare mean steps | Bare mean time | Bare mean tokens | Harness pass | Harness mean steps | Harness mean time | Harness mean tokens |
|---|---|---|---|---|---|---|---|---|
| mf1_cart_totals | 3/3 | 1.0 | 25.3s | 4,162 | 3/3 | 6.7 | 19.7s | 23,556 |
| mf2_booking_slots | 3/3 | 1.0 | 8.1s | 3,193 | 2/3 | 6.0 | 44.6s | 17,866 |
| mf3_config_loader | 3/3 | 1.0 | 35.8s | 5,489 | 3/3 | 8.7 | 37.4s | 32,146 |
| mf4_rate_limiter | 3/3 | 1.0 | 18.2s | 4,064 | 3/3 | 7.0 | 19.4s | 20,453 |
| mf5_router_params | 2/3 | 1.0 | 34.2s | 3,812 | 3/3 | 6.0 | 20.1s | 17,211 |
| r1_ms_negative_decimals | 3/3 | 1.0 | 17.7s | 7,094 | 3/3 | 6.0 | 27.3s | 25,017 |
| r2_ms_infinity | 3/3 | 1.0 | 10.2s | 6,424 | 3/3 | 5.3 | 8.9s | 20,059 |
| r3_ms_malformed_minus | 3/3 | 1.0 | 25.5s | 7,925 | 3/3 | 5.7 | 17.8s | 21,735 |
| v1_export_drops_row | 3/3 | 1.0 | 5.5s | 2,356 | 3/3 | 7.0 | 38.0s | 18,161 |
| v2_leaderboard_ranks | 3/3 | 1.0 | 12.7s | 3,114 | 3/3 | 7.3 | 16.9s | 22,549 |
| v3_filtered_pages | 3/3 | 1.0 | 6.1s | 2,951 | 2/3 | 4.0 | 36.2s | 10,275 |
| v4_duplicate_emails | 3/3 | 1.0 | 59.2s | 7,832 | 3/3 | 8.3 | 39.4s | 31,533 |
| **All cases** | **35/36** | 1.0 | 21.6s | 4,898 | **34/36** | 6.5 | 27.2s | 21,713 |

**Bare pass rate:** 35/36 (97.2%)
**Harness pass rate:** 34/36 (94.4%)
**Total tokens:** bare 171,433, harness 781,679, combined 953,112

Failed runs (case, mode, pass, reason) — all three are transport errors, not wrong patches:

- `mf5_router_params` / bare / p1: `model_error` (`fetch failed`)
- `mf2_booking_slots` / harness / p2: `model_error` (`fetch failed`, after 3 successful tool rounds; tests still failing because the fix was never applied)
- `v3_filtered_pages` / harness / p2: `model_error` (`fetch failed`, after listing files; tests still failing)

A fourth `fetch failed` happened on `v1_export_drops_row` / harness / p3, *after* the model had already edited the file and `run_tests` had passed. The official final test run still passed, so that attempt is counted as a pass (reason `model_error`).

Results file on the eval machine: `eval_results/live-multipass/hard-live.md` (and `.json`).

## Combined token spend

| Suite | Bare | Harness | Combined |
|---|---:|---:|---:|
| toy | 9,443 | 121,264 | 130,707 |
| hard | 171,433 | 781,679 | 953,112 |
| **both** | **180,876** | **902,943** | **1,083,819** |

## What the cases are

### Multi-file (`mf*`)

Small TypeScript projects (about 11–15 files). The symptom and the root cause live in different files; `mf2`, `mf4` and `mf5` need coordinated edits in two files (fixing only one leaves tests failing).

- **mf1_cart_totals** — receipt totals are a cent or two low on some items. Cause: `toCents` uses `Math.floor` instead of `Math.round`.
- **mf2_booking_slots** — back-to-back bookings are rejected, and generated slots look one minute short. Cause: overlap check and slot-end math in two time helpers.
- **mf3_config_loader** — settings from one request leak into the next. Cause: a shared mutable defaults object, plus merge that reuses nested arrays/objects.
- **mf4_rate_limiter** — clients get more requests through than the configured per-second limit. Cause: a `/100` vs `/1000` unit error, plus a missing cap at bucket capacity.
- **mf5_router_params** — routes with dots mis-match, and encoded path values are wrong. Cause: pattern literals are not regex-escaped, and `decodeURI` is used instead of `decodeURIComponent`.

### Vague reports (`v*`)

User-style `issue.md` files: symptoms only, no file or function names, and in some cases a misleading guess about the cause.

- **v1_export_drops_row** — “export sometimes drops the last row.” Cause: a chunking loop that can skip the tail of a list. The report guesses at date formatting.
- **v2_leaderboard_ranks** — ties look wrong. Cause: sort/tie-break and rank numbering in two files. The repo has a README “spec” that can mislead.
- **v3_filtered_pages** — filtered admin pages are short or empty. Cause: the service paginates *before* it filters.
- **v4_duplicate_emails** — some customers get an announcement twice. Cause: dedupe does not normalise case/whitespace. The report guesses at sign-up date.

### Real library (`r*`)

Pinned pre-fix snapshots of **vercel/ms** (MIT). Commit SHAs, PR links, and the offline-test changes are in `evals/PROVENANCE.md`. Reference fixes are the upstream `index.js` at the fixing commit, stored in `evals/references/hard/` (never copied into the sandbox).

- **r1_ms_negative_decimals** — `ms('-10.5h')` is not parsed (upstream PR [#111](https://github.com/vercel/ms/pull/111)).
- **r2_ms_infinity** — `ms(Infinity)` returns `'Infinityd'` instead of throwing (PR [#116](https://github.com/vercel/ms/pull/116)).
- **r3_ms_malformed_minus** — `ms('10-.5')` is accepted as `10` (PR [#117](https://github.com/vercel/ms/pull/117)).

Every case was checked with `npx tsx evals/verify-references.ts`: all 12 fail before the reference fix and pass after it. Scripted plumbing (`--scripted`) was 12/12 in both modes after the `edit_file` fix described below.

## How the bare context is built

The bare model gets one prompt and must reply with `### FILE:` full-file replacements. To keep that baseline fair it is shown the issue plus the repo's files, limited by a **60,000-character** cap (`--bare-context-cap`):

1. Candidate files = every text file in the case except `issue.md`, `node_modules`, lock files and similar.
2. Order: test files first, then source, then everything else (alphabetical inside each group).
3. Files are added whole or not at all. If a file does not fit it is skipped, and a later, smaller file may still fit (greedy fill).
4. Skipped files are listed in the prompt by path and size. The trace records what was included and omitted.

**Every case in both suites fit under the cap**, so in this run the bare model saw every file. The cap would only start dropping files on a larger repo.

## Harness fixes made during this work

1. **`edit_file` silently corrupted `$` in replacements.** `String.prototype.replace` treats `$$`, `$&` and `$`` as special patterns. The mf1 plumbing replay “fixed” `toCents` but turned `` `$${dollars}` `` in `formatCents` into `` `$dollars` ``, so tests still failed. The tool now inserts `new_str` verbatim. A regression test covers `$$` and `$&`. Scripted hard plumbing went from 10/12 to 12/12. (This was in the repo's initial commit.)
2. **Request timeout did not cover a hung response body, and `AbortSignal` was not enough in practice.** During the live run, four OpenCode requests sat for about 5–9 minutes (well past `MODEL_TIMEOUT`, default 120s) and then failed with `fetch failed`. The client now applies one deadline to both `fetch()` and `response.text()`, and uses a `Promise.race` backstop so the deadline still fires if abort is ignored. Unit tests cover a silent server and a headers-then-hung-body server. **This fix landed after the live run; the numbers above were produced by the old client.**

Unit tests were rerun after each fix (`npx tsc --noEmit` and `npm test`). After the timeout change: 11 files, 44 tests, all passing.

## Failure modes seen in the traces

- **Hung then dropped API calls** were the only official failures, as listed above. There was no case where the model returned a patch and the tests still failed.
- **`MODEL_TIMEOUT` did not fire** on those hung calls (see fix 2).
- **Dead-end edit, then recovery:** on `mf3_config_loader` harness pass 1 the model twice tried `edit_file` on `src/util/deepClone.ts`, a file that does not exist (the agent has no create-file tool). It then fixed the bug in the existing merge/loader files and tests passed.
- **No sandbox escapes.** Tool paths stayed inside the copied case tree. Nothing tried to read host paths such as `/etc` or `/home`, and no test file written by a model tried to do so either.
- Traces and result files were scanned for the API key value and for `Authorization` / `Bearer` strings: **0 hits**. Secrets are redacted before traces are written.

## Takeaway

On this hard suite, `deepseek-v4.1-flash` **fixed every bug in both modes whenever the API actually answered**. The scoreboard gap (bare 35/36, harness 34/36) is entirely three dropped HTTP requests, not a difference in patch quality.

This run does **not** show the tool-using loop beating the one-shot baseline. If anything the bare model was slightly ahead, and it was much cheaper (about 5k tokens per hard case vs about 22k for the harness; 0.6k vs 8k on the toy suite). That is unsurprising here: every repo still fits in the 60,000-character bare prompt, so the bare model already sees the whole project, including the tests. The harness spends most of its tokens listing and reading files it was effectively given up front.

A fairer test of the harness would need repos that do not fit in one prompt, so the bare model has to work from a truncated or selected subset. The context-cap machinery is in place for that; these 12 cases do not exercise it yet.

## Follow-up: the `large` suite and the `grep` arm

Three arms were added after this run, because the numbers above say the cases are too small to test the loop:

- **`grep`** — a one-shot baseline that gets the file tree plus only the files an issue-keyword search selected, instead of the whole repo.
- **`large`** — a suite whose case is ~27k characters with a 12,000-character cap, so paste-all must drop more than half the repo (equivalent to a ~135k-char repo at the default cap).
- **`bareContextCap`** on the suite definition, so a fixture can stand in for a repo several times its size.

No live numbers exist for these yet; the plumbing (`--scripted`) is green.
