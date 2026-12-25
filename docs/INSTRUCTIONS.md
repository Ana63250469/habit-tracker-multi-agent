# How to run the multi-agent process

**You** write the spec. Then you start three agents **by hand**, one after another.
After each step you look at the result and decide whether to continue (level S4).

```
spec.md ──► TESTER ──► (review) ──► IMPLEMENTER ──► (review) ──► VERIFIER ──► (review) ──► PR
              │                          ▲                            │
              └─ questions about the spec └────── failure report ──────┘
```

Every run saves its evidence in `runs/` and appends a metrics row to `runs/metrics.csv`.

---

## 0. One-time setup (≈ 10 min)

1. **Node.js 20+** and **Google Chrome**. Playwright MCP uses Chrome by default.
2. **Claude Code:**
   ```bash
   npm install -g @anthropic-ai/claude-code
   claude          # run once and log in, then quit with /exit
   ```
3. **App:**
   ```bash
   cd app
   npm install
   cp .env.example .env          # only if .env does not exist yet
   cd ..
   ```
   On a fresh install, generate the Prisma Client before running tests:
   `npm --prefix app run db:generate --workspace=server`.
4. **Check.** Everything must be green or say "OK":
   ```bash
   npm --prefix app/server test
   node scripts/agent.mjs explore --dry-run
   ```
   A dry run starts and stops the app, but does not connect to the model or launch a browser.

> **Do not run** your own `npm run dev` while agents are running. For the verifier, the runner
> starts the app itself with a separate test database, then stops it.

---

## 1. Explore the existing app (AS-IS). Recommended, ≈ 5 min

```bash
node scripts/agent.mjs explore
```
A browser opens and the agent clicks through the app by itself. This also checks that Playwright MCP works.
The result is `runs/explore/<run>/report.md` with screenshots. You can use it for the AS-IS part of the report.

---

## Experiment plan: branches

`main` holds only the harness and the specs, no feature code. Each variant runs both specs on its own branches.
SPEC-002 builds on SPEC-001, so its branch starts from the SPEC-001 branch of the same variant:

```
main ─┬─ claude/spec-001-goals ──── claude/spec-002-progress     (S4: three agents)
      └─ baseline/spec-001-goals ── baseline/spec-002-progress   (single agent, for comparison)
```

> Implementer and baseline use their own database (`app/server/prisma/agent-dev.db`). It is emptied
> when a new experiment starts (tester or baseline run). Your own `dev.db` is never used or deleted.

An incomplete `verification.json` is still a failed verification; see `checks.json` and the run transcript.

---

## 2. One cycle (example: SPEC-001 with Claude Code)

```bash
git checkout -b claude/spec-001-goals main
```

For SPEC-002, continue from the SPEC-001 branch and add `--spec specs/002-progress` to every command:

```bash
git checkout -b claude/spec-002-progress claude/spec-001-goals
node scripts/agent.mjs tester --spec specs/002-progress
```

### Step 1: Tester
```bash
node scripts/agent.mjs tester
```
- **`RESULT: SPEC_QUESTIONS`**: the agent found gaps in the spec.
  1. Read `runs/001-goals/<run>/questions.md`.
  2. Fix `specs/001-goals/spec.md` and commit the fix.
  3. Repeat step 1.

  Each such round counts as one *spec iteration*.
- **`RESULT: TESTS_WRITTEN`**: the runner shows how many tests were written. They are all expected to **fail**, because the feature does not exist yet.
  - The tests are now **locked** with a checksum.
  - Skim `report.md` and `app/server/tests/acceptance/001-goals.test.ts`.

### Step 2: Implementer
```bash
node scripts/agent.mjs implementer --budget 10
```
This step takes the longest (10–30 min). Afterwards the runner checks:
- `protected_tests: unchanged`: the agent did not modify the tests. If it did, the runner rejects the run.
- `tests_passed / tests_failed`: all server tests.
- `build: ok`: the TypeScript and Vite build.

If something fails, read `report.md` and repeat step 2. Or fix the spec and start again from step 1.

### Step 3: Verifier
```bash
node scripts/agent.mjs verifier
```
The runner starts the app with test data. The agent runs scenarios UI1–UI9 in the browser.
The result is `runs/001-goals/<run>/report.md`, `verification.json` and `screenshots/`.

- **`RESULT: ALL_PASS`**: continue with step 4.
- **`RESULT: FAILURES n`**: start a new cycle and give the verifier's report to the implementer:
  ```bash
  node scripts/agent.mjs implementer --feedback runs/001-goals/<verifier-run>/report.md
  node scripts/agent.mjs verifier
  ```

### Step 4: Review and PR (human)
```bash
node scripts/agent.mjs metrics          # table of all runs: time, tokens, cost, results
git push -u origin claude/spec-001-goals
```
You accept the change based on **evidence**, not by reading all the code:
- the tests are green;
- the locked tests are unchanged;
- the verifier returned ALL_PASS with screenshots;
- the build is OK.

---

## 3. Comparison: single agent (baseline) vs. S4, for the report

A **single agent** implements the same spec on its own branch, from the same `main` commit as the S4 run:
```bash
git checkout -b baseline/spec-001-goals main
node scripts/agent.mjs baseline --budget 10
node scripts/agent.mjs metrics
```

**Independent evaluation.** After development, both finished versions are checked the same way.
Nothing from this evaluation goes back to the agents.

- **API:** run the same hidden acceptance tests on both branches, tests that neither version saw while it
  was built. For the baseline, `--tests-from <branch>` brings such tests in after the agent has finished.
- **UI:** a fresh verifier run on each branch with `--no-commit`. Before each run, move `runs/` out of the
  repository so the verifier cannot read earlier results, and use neutral branch names (`eval-a`, `eval-b`).
- Decide **before** you start how many evaluation runs each version gets, and report every result.
  Do not re-run only the runs that failed.
- The agents' own tests show how each version worked. They are not part of the score.

---

## What is recorded

`runs/metrics.csv` stays local and is not committed. Each run also commits its own `metrics.json`.
`node scripts/agent.mjs metrics` merges both.

| Column | Meaning |
| --- | --- |
| `agent`, `attempt` | which agent, and which attempt for this spec |
| `runner` | always `claude` (older November runs may show `opencode`) |
| `duration_s`, `turns` | how long the agent ran and how many steps it took |
| `input/output/cache_*_tokens`, `total_tokens`, `cost_usd` | token usage and cost |
| `agent_result` | what the agent reported (e.g. `TESTS_WRITTEN`, `FAILURES 2`) |
| `tests_passed/failed`, `build`, `protected_tests` | checks run by the **runner** (code, not the agent) |
| `ui_pass/ui_fail` | verifier results |

From these columns you get:
- the number of **spec iterations** (tester runs);
- the number of **full cycles** (implementer runs);
- **tokens per agent**;
- the **success rate**.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Ports 5173/3000 are in use` | Stop your own `npm run dev`. |
| `EPERM` during `prisma generate` | On Windows, stop all Node processes running the app. |
| The verifier does not open a browser | Install Chrome or run `npx playwright install chrome`. |
| Claude Code runs out of budget | Raise it, e.g. `--budget 15`. |
| `You are on 'main'` | `git checkout -b claude/spec-001-goals main` |
