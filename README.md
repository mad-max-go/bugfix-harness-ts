# bugfix-harness-ts

A small, readable TypeScript starter for a bug-fix agent: a plain tool loop, a
sandbox, JSONL traces, and a tiny eval that compares a one-shot “bare model”
baseline against the full harness.

No agent frameworks. Node 20+, `tsx` to run TypeScript, Vitest for the
harness's own tests, and Node's built-in `node:test` runner inside the
sandbox. HTTP uses the built-in `fetch`.

A Python reference implementation lives at `/workspace/bugfix-harness`. This
TypeScript tree is the one intended for day-to-day use.

## How it works

The agent is a `for` loop, not a framework. It starts a conversation with a
short system prompt plus the bug report. Each step, it sends that conversation
to a model. If the model replies with *tool calls* (list files, read a file,
search, edit a file, create a file, run tests, or finish), the harness runs
those tools in a copied sandbox, appends the results to the conversation, and
repeats. The loop stops when the model calls `finish`, or when it hits a
max-step limit.

The eval runner also has two *one-shot* baselines. **Bare** shows the model the
issue and every source file that fits under a character cap, and asks for
full-file replacements. **Grep** gives it the same one-shot format but only the
file tree plus the files an issue-keyword search selected, so it has to work
from what it could find rather than from everything. Comparing both against the
tool-using harness is how you tell whether the loop is actually helping, and
against each other, how much of the win is just prompt budget.

## Setup

```bash
cd /workspace/bugfix-harness-ts
npm install
```

## How to run

Project tests (Vitest; these test the harness, not the buggy eval fixtures):

```bash
npm test
```

Plumbing-only eval (scripted fake model, **not** real model quality):

```bash
npx tsx evals/runner.ts --scripted                 # toy suite (default)
npx tsx evals/runner.ts --suite hard --scripted    # hard suite
# or: npm run eval -- --scripted
```

This writes a markdown comparison table to `eval_results/<suite>-plumbing.md`
(plus a `.json` with every run) and a JSONL trace per run under
`eval_results/traces/<suite>/`. Pretty-print a trace with:

```bash
npx tsx src/show-trace.ts eval_results/traces/toy/01_sum_to_n_harness_p1.jsonl
```

Check that every hard-suite case really fails before its reference fix and passes after
(the toy cases are checked by their scripted playbooks instead):

```bash
npx tsx evals/verify-references.ts
```

Run the agent on a local repo and an issue file (needs a live key):

```bash
npx tsx src/cli.ts --repo path/to/repo --issue path/to/issue.md
```

`--issue` also accepts a public GitHub issue URL, which is fetched from the
GitHub API (`https://github.com/owner/repo/issues/123`).

## Plug in a key (OpenCode Go)

The default client talks to OpenCode Go’s OpenAI-compatible chat-completions
API, with tool calling (`tool_choice` defaults to `auto`).

```bash
export OPENCODE_API_KEY=sk-...
# optional overrides:
# export MODEL_API_KEY=...          # used if OPENCODE_API_KEY is unset
# export MODEL_BASE_URL=https://opencode.ai/inference/go/openai/v1
# export MODEL_NAME=deepseek-v4.1-flash
# export MODEL_TIMEOUT=120          # seconds
# export OPENCODE_SESSION=my-run-id # else a UUID is generated per client
```

Default model is `deepseek-v4.1-flash`. Other OpenCode Go ids include
`deepseek-v4-pro`, `glm-5.x`, and `kimi-k*`.

Some responses include a `reasoning_content` field. The agent loop ignores it
when building the next message (only `content` and `tool_calls` are sent back)
but records it in the JSONL trace.

Then run a **live** eval (this calls the API and spends credits; results are
written to `<out>/<suite>-live.md` and `.json`):

```bash
npx tsx evals/runner.ts --live                                 # toy suite, 1 pass
npx tsx evals/runner.ts --suite hard --live --passes 3         # hard suite, 3 passes
npx tsx evals/runner.ts --suite large --live --passes 3        # past the context cap
npx tsx evals/runner.ts --suite hard --live --passes 3 --token-budget 1000000
```

Each case now runs in three arms, so the table has a `bare`, a `grep`, and a
`harness` column.

Passes run in "pass-major" order (every case once, then every case again...).
With `--token-budget N` the runner stops before starting a pass whose estimated
cost (the average cost of the passes so far) would push the total over N, so a
budget gives you fewer, complete passes rather than a half-finished one.
Other flags: `--only CASE`, `--out DIR`, `--max-steps N`,
`--bare-context-cap CHARS`, `--test-timeout SEC`, `--no-docker`.

## The three eval suites

| Suite | Folder | What it is | Harness step limit | One-shot context cap |
|---|---|---|---|---|
| `toy` (default) | `evals/cases/` | 6 tiny bugs; one needs a new file | 15 | 60,000 chars |
| `hard` | `evals/cases-hard/` | 5 multi-file bugs, 4 vague reports, 3 real-library bugs | 25 | 60,000 chars |
| `large` | `evals/cases-large/` | repos too big to paste into one prompt | 25 | 12,000 chars |

Every case is a small project with `issue.md` and `node:test` tests that fail
before the fix.

Every `toy`/`hard` case fits under the 60,000-character cap, so the bare arm
sees the whole repo including the tests. That makes bare very hard to beat —
correctly, because on a small repo one long prompt *is* the right strategy.

The `large` suite exists to test the other regime. Its fixture is about 27k
characters and the suite sets a 12,000-character cap, which is equivalent to
running a ~135k-character repo at the default cap: paste-all has to drop more
than half the repo, while the grep arm can still choose, and the harness can
read whatever it wants. `bareContextCap` lives on the suite definition in
`evals/suites.ts` and `--bare-context-cap` still overrides it.

**Reference fixes live outside the case folders**, in `evals/references/<suite>/<case>/`.
They mirror the repo's paths and hold the fixed file contents. The sandbox
copies only the case folder, so a model never sees them. `verify-references.ts`
(also run by `npm test`) proves each case fails without the fix and passes with
it, for every suite that has references.

Hard suite cases:

- `mf1_cart_totals` ... `mf5_router_params` (multi-file): the symptom shows in
  one file, the root cause is in another, and for `mf2`, `mf4` and `mf5` the
  fix needs two coordinated edits (fixing only one leaves tests failing).
- `v1_export_drops_row` ... `v4_duplicate_emails` (vague): `issue.md` is a
  user-style report with symptoms only, no file or function names, and in some
  cases a misleading guess about the cause.
- `r1_ms_negative_decimals`, `r2_ms_infinity`, `r3_ms_malformed_minus` (real):
  snapshots of the MIT-licensed [vercel/ms](https://github.com/vercel/ms) taken
  just before three real upstream fixes, using the upstream tests. Commit SHAs,
  PR links, and exactly what was changed to run them offline are in
  `evals/PROVENANCE.md`.

The large-suite case, `lg1_stable_paging`, is a ~27k-character storefront. The
symptom is a best-seller list that reorders between requests; the root cause is
a comparator with no tie-break in `src/util/sort.ts`, three directories away
from the file that builds the page. 6 of its 9 tests fail before the fix.

The other four large cases are each a ~25-30k-character repo for a different
kind of bug. In every one the root cause sits in a file the 12,000-character
bare arm drops, and the issue describes only symptoms:

- `lg2_midnight_windows` (usage metering): an event stamped exactly at local
  midnight is counted in two days (and two months). One file: a time-window
  check treats the end of the window as inside it.
- `lg3_cache_key_leak` (multi-tenant API): a filtered screen, and a CSV
  export, can be served from another company's cache entry. Two files: the
  shared cache-key helper leaves the company out of filtered keys, and the
  export builds its own key without the company.
- `lg5_flag_merge` (settings overrides): overrides that switch something off
  or clear it (`false`, `0`, `""`, `null`) are ignored. One file: the layered
  settings merge skips every "falsy" override value.
- `lg6_idempotency_double_charge` (payments): two identical payments in flight
  at the same moment are both charged. One file: the payment service checks
  "have I seen this key?" before the first one has been recorded.

### How the bare arm builds its context

The bare model gets one prompt and one answer, so it cannot explore. To keep
it fair it is shown the issue plus the repo's files, limited by a character cap
(`--bare-context-cap`, default **60,000 characters**, roughly 15k tokens, or the
suite's own `bareContextCap`):

1. Candidate files = every text file in the case except `issue.md`,
   `node_modules`, lock files and similar.
2. Order: test files first, then source files, then everything else
   (alphabetical inside each group).
3. Files are added **whole or not at all** (the model answers with whole-file
   replacements, so half a file would be useless). If a file does not fit it is
   skipped and a later, smaller file may still fit.
4. Skipped files are listed in the prompt by path and size so the model knows
   they exist. The run's trace records what was included and omitted.

Every `toy`/`hard` case fits under the default cap, so in practice the bare
model sees every file there. The cap only bites on the `large` suite.

### How the grep arm builds its context

Same one-shot answer format as bare, but it is not given the repo:

1. Keywords are pulled out of `issue.md`: backticked/quoted spans first, then
   identifiers, minus a stop-word list (`src/retrieval.ts`).
2. Each file is scored: 5 points for a keyword in its path, 1 per occurrence in
   its contents (capped at 20 per keyword).
3. The prompt gets the full file tree (path + size), then the highest-scoring
   files that fit under the same cap, whole files only.
4. Everything else is listed by path so the model knows it exists but cannot
   read it.

This is the "grep the report, read what comes back" workflow, made
deterministic. It is not a good retriever — that is the point: it is a fair
baseline, not a strawman.

### Trace safety

Traces are passed through `redactSecrets()` before they are written: the API
key value (from `OPENCODE_API_KEY`/`MODEL_API_KEY`) and any `Bearer ...` token
are replaced with `[REDACTED]`. The key is never put in a trace in the first
place; this is a second line of defence.

## Project layout

```
src/                agent loop, tools, sandbox, models, tracing, CLI
  agent.ts          messages → model → tool calls → results → repeat
  create-file.ts    create_file (new file only; refuses escapes and overwrites)
  tools.ts          list_files, read_file, search, edit_file, create_file, run_tests, finish
  sandbox.ts        temp copy of the repo; docker or subprocess runner
  models.ts         OpenAI-compatible client + ScriptedModel
  tracing.ts        JSONL event log
  show-trace.ts     npx tsx src/show-trace.ts <file>
  bare.ts           one-shot full-file-replacement baselines (bare + grep)
  retrieval.ts      issue keywords → tree + matching files for the grep arm
  issue.ts          load issue.md or a GitHub issue URL
  cli.ts            npx tsx src/cli.ts
  test-runner.ts    how tests are started inside the sandbox
evals/
  cases/            toy suite: tiny buggy TypeScript repos (issue.md + tests)
  cases-hard/       hard suite: 12 multi-file / vague / real-library cases
  cases-large/      large suite: repos too big for the one-shot context cap
  references/hard/  reference fixes for the hard suite (never given to a model)
  references/large/ reference fixes for the large suite
  PROVENANCE.md     upstream repo, SHAs, license and PRs for the real cases
  suites.ts         suite definitions (folders, step limits)
  playbooks.ts      known-good scripted fixes for the toy suite (plumbing only)
  reference.ts      applies / replays reference fixes
  verify-references.ts  fails-before / passes-after check for every case
  runner.ts         bare/grep/harness comparison table (--suite, --passes, ...)
sandbox-image/      optional Dockerfile (Node 22, no extra packages)
tests/              Vitest unit tests for the harness itself
```

## Sandbox isolation (be honest)

The agent never gets a general shell. The only command tool is `run_tests`
(`node --test`), plus file list/read/search/edit/create, all constrained to a
copied tree.

Eval cases have no npm dependencies of their own. Their tests use Node’s
built-in test runner, so the sandbox does not need to download packages.
The cases are TypeScript written in “erasable” syntax (types only, no enums).
On Node 22.6+ the harness starts `node --test` and lets Node strip the types.
On Node 20 it loads `tsx` from *this* project’s already-installed
`node_modules` (works offline). Docker mode uses a Node 22 image and type
stripping, and does not mount the host’s `node_modules`.

**subprocess fallback (default if Docker is missing or the image is not
built).** The repo is copied into a temp directory (skipping `node_modules`
and `.git`). Commands run with a timeout, a scrubbed environment (API keys
and most host env vars are not passed through), and path checks that reject
`..` and absolute paths outside that temp dir. This is **not** a security
boundary. A determined process can still reach the rest of the machine (for
example via known host paths or the network). Use this mode for local
development, not for untrusted tenants.

**Docker (optional, stronger).** If the Docker daemon is up *and* the image
`bugfix-harness-ts-sandbox:latest` is already built, tests run in a container
with `--network none`, memory/CPU/pids limits, and the temp dir mounted at
`/work`. This is better isolation, but it still depends on your Docker setup
and is not a hardened multi-tenant jail.

```bash
docker build -t bugfix-harness-ts-sandbox:latest sandbox-image
```

Pass `--no-docker` to force the subprocess fallback.

## Next steps

- Point `MODEL_BASE_URL` / `MODEL_NAME` at whichever OpenAI-compatible
  provider you want and run `npx tsx evals/runner.ts --live`.
- Add more eval cases under `evals/cases/` (issue.md + a failing `*.test.ts`).
- Tighten the sandbox (seccomp, read-only mounts, dropping capabilities).
- Stream tokens, cap cost per run, or retry on malformed tool arguments.
- Teach `edit_file` a patch mode if exact replace gets clumsy.

## License

Starter code; use and modify freely.
