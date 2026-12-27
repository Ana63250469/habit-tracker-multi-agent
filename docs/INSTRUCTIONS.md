# How to run the multi-agent process

**You** write and approve the spec. The agents do the rest. There are three ways to run them:

| Mode | What happens | What the human checks |
| --- | --- | --- |
| **S4 workflow** (main mode) | One command. The orchestrator runs tester → implementer → verifier and writes `review.md`. | Only the final result: `review.md` with the evidence, then the PR. |
| **Manual mode** | You start the tester, implementer and verifier yourself, one after another. Useful for trying out one agent. | The result of every agent. |
| **Baseline** | One agent implements the whole spec alone. Used only for comparison. | Nothing during the run. It is evaluated afterwards (section 4). |

```
spec.md ──► TESTER ──► IMPLEMENTER ──► VERIFIER ──► review.md ──► (human) ──► PR
              │              ▲              │
              │              └── failure ───┘   up to 2 rework attempts
              └─ spec questions: the workflow pauses for the human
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

`main` holds only the harness and the specs, no feature code. Each variant runs all specs on its own branches.
Each spec builds on the previous one (SPEC-002 on SPEC-001, SPEC-003 on SPEC-002), so its branch starts
from the previous spec's branch of the same variant:

```
main ─┬─ s4/spec-001-goals ─────── s4/spec-002-progress ─────── s4/spec-003-streaks         (S4 workflow)
      └─ baseline/spec-001-goals ── baseline/spec-002-progress ── baseline/spec-003-streaks   (single agent)
```

> Implementer and baseline use their own database (`app/server/prisma/agent-dev.db`). It is emptied
> when a new experiment starts (tester or baseline run). Your own `dev.db` is never used or deleted.

An incomplete `verification.json` is still a failed verification; see `checks.json` and the run transcript.

---

## 2. S4 workflow (main mode)

Start on a new branch from `main`, with a clean working tree:
```bash
git checkout -b s4/spec-001-goals main
git status --short                     # must print nothing
node scripts/orchestrate.mjs --spec specs/001-goals
```
Options: `--budget <usd>` is the limit **per agent** (default 5), `--model <name>` selects the Claude model.
The script refuses to start on `main`, on a `baseline/...` branch or with uncommitted changes.
After each agent, the runner checks that the agent only changed files its role allows. It compares the
files before and after the run, so it is a check, not a sandbox. If an agent broke its role, the run is
recorded as `ROLE_VIOLATION` with its time and cost, and the workflow stops. Manual mode does not do this check.

What happens:
1. The orchestrator reads the spec and starts the tester. The tests are locked.
2. The implementer writes the code until the tests and the build pass. After a failed check or a verifier
   failure it can try again, at most twice.
3. The verifier checks UI1–UI9 in the browser.
4. If everything passes, the workflow stops with `Ready for human review`.

Results: `runs/<spec-id>/workflow-<id>/state.json` and `review.md`. Every agent call has its own folder
next to it, with its report, checks and metrics.

**Automatic publication** is optional. On an `s4/...` branch with GitHub CLI authenticated,
add `--open-pr` to the original command. After all checks pass, the workflow commits the app,
pushes selected evidence and opens a draft PR to main or comments on an existing one.
Review experiment PRs without merging them. See [publication instructions](s4-publication.md). Keep the local run
folders separately for evaluation. Move untracked evidence outside the repo before another run.

**Without `--open-pr` the agents do not commit.** Their changes stay in your working tree. Read `review.md` (checks, UI results,
screenshots, open points), then commit, push and open a PR yourself:
```bash
git add -A app
git commit -m "SPEC-001 via S4 workflow: ready for review"
git push -u origin s4/spec-001-goals
```

**If the workflow pauses** (`Paused: <reason>`), read the reason and the evidence in the workflow folder.
If publication paused, inspect the saved commit and PR first. For earlier failures, save the evidence, clean the working tree with `git stash push -u`, fix the cause and start again.
Test databases are reset automatically, so you do not need to delete them.

The handoff rules are described in [s4-handoffs.md](s4-handoffs.md).

---

## 3. Manual mode: one agent at a time

Use this mode to try out or debug a single agent. For the experiments, use the S4 workflow (section 2).

```bash
git checkout -b s4/spec-001-goals main
```

For SPEC-002, continue from the SPEC-001 branch and add `--spec specs/002-progress` to every command:

```bash
git checkout -b s4/spec-002-progress s4/spec-001-goals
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
git push -u origin s4/spec-001-goals
```
You accept the change based on **evidence**, not by reading all the code:
- the tests are green;
- the locked tests are unchanged;
- the verifier returned ALL_PASS with screenshots;
- the build is OK.

---

## 4. Comparison: single agent (baseline) vs. S4, for the report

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
| `Start with a clean working tree` | Commit your changes or put them aside with `git stash push -u`. |
| `Start from a dedicated feature branch` | `git checkout -b s4/spec-001-goals main` |
| `Paused: ...` | Read the reason and `state.json` in `runs/<spec-id>/workflow-<id>/` (see section 2). |
| `Ports 5173/3000 are in use` | Stop your own `npm run dev`. |
| `EPERM` during `prisma generate` | On Windows, stop all Node processes running the app. |
| The verifier does not open a browser | Install Chrome or run `npx playwright install chrome`. |
| Claude Code runs out of budget | Raise it, e.g. `--budget 15`. |
| `You are on 'main'` | `git checkout -b s4/spec-001-goals main` |
