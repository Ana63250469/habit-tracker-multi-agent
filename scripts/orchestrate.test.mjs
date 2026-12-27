// Tests the S4 handoffs with fake agents: no Claude, no app, no GitHub, no cost.
// Each case runs the real orchestrate.mjs in a temporary Git repository. A fake agent.mjs
// returns the results we choose, and we check how the workflow reacts.
//
//   node --test scripts/orchestrate.test.mjs
//
// Complements scripts/s4-pr.test.mjs (success, blocked implementer, pause, publication).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const fakeAgent = String.raw`import fs from "node:fs";
import { randomUUID } from "node:crypto";
const args = process.argv, stage = args[2], arg = k => args[args.indexOf(k) + 1];
const mode = process.env.MODE;
const countFile = "runs/count-" + stage;
const n = (fs.existsSync(countFile) ? Number(fs.readFileSync(countFile, "utf8")) : 0) + 1;
fs.writeFileSync(countFile, String(n));
const runDir = "runs/001-goals/now_" + stage + "-" + randomUUID();
fs.mkdirSync(runDir, { recursive: true });
fs.writeFileSync(runDir + "/metrics.json", JSON.stringify({ duration_s: 1, total_tokens: 10, cost_usd: "0.01" }));
const checks = { agent_execution: "ok", test_execution: "ok", tests_skipped: 0, tests: "ok", build: "ok",
  protected_tests: stage === "tester" ? "locked (1 files)" : "unchanged",
  verification: "ok", verification_evidence: "complete", ui_fail: 0 };
let result = "ALL_PASS", protectedHash = "abc", violations;
const uiFails = (mode === "retry-ui" && n === 1) || mode === "exhausted" || mode === "no-progress";

if (stage === "orchestrator") {
  result = fs.readFileSync(arg("--feedback"), "utf8").match(/Allowed actions: (\w+)/)[1];
  fs.writeFileSync(runDir + "/claude-result.json", JSON.stringify({ result: "Evidence looks fine." }));
} else if (stage === "tester") {
  result = mode === "spec-questions" ? "SPEC_QUESTIONS" : "TESTS_WRITTEN";
  fs.writeFileSync("runs/001-goals/acceptance.sha256", "abc");
} else if (stage === "implementer") {
  result = "IMPLEMENTED";
  // Every attempt changes the app, except in "no-progress" where the retry changes nothing.
  fs.writeFileSync("app/goals.js", mode === "no-progress" ? "v1" : "v" + n);
  if (mode === "retry-tests" && n === 1) {
    checks.tests = "FAILED";
    fs.writeFileSync(runDir + "/tests.json", JSON.stringify({ testResults: [{ assertionResults: [
      { status: "failed", fullName: "AC1: creates a weekly goal", failureMessages: ["expected 201, got 500"] }] }] }));
    fs.writeFileSync(runDir + "/build.log", "build ok");
  }
  if (mode === "violation") violations = ["specs/001-goals/spec.md"];
  if (mode === "lock-changed") protectedHash = "changed";
} else if (stage === "verifier") {
  fs.writeFileSync(runDir + "/UI1.png", "png");
  if (mode === "verifier-edits-app") fs.writeFileSync("app/goals.js", "changed during review");
  if (uiFails) {
    result = "FAILURES 1";
    Object.assign(checks, { verification: "FAILED", ui_fail: 1 });
    fs.writeFileSync(runDir + "/verification.json", JSON.stringify([{ id: "UI1", status: "FAIL",
      screenshot: "UI1.png", expected: "Goal is saved", observed: "Error message is shown" }]));
  } else {
    fs.writeFileSync(runDir + "/verification.json", JSON.stringify([{ id: "UI1", status: "PASS", screenshot: "UI1.png" }]));
  }
}
fs.writeFileSync(arg("--result-file"), JSON.stringify({ runDir, checks, result, protectedHash, violations }));
`;

const cases = [
  { mode: "retry-ui", name: "verifier failure goes back to the implementer, second attempt passes",
    status: "ready_for_review", rework: 1, implementer: 2, verifier: 2 },
  { mode: "retry-tests", name: "failing tests go back to the implementer, second attempt passes",
    status: "ready_for_review", rework: 1, implementer: 2, verifier: 1 },
  { mode: "exhausted", name: "workflow stops after two rework attempts",
    status: "paused", reason: /Both implementation rework attempts have been used/, implementer: 3, verifier: 3 },
  { mode: "no-progress", name: "workflow stops early when the same failure repeats without app changes",
    status: "paused", reason: /same failure recurred without changes/, implementer: 2, verifier: 2 },
  { mode: "spec-questions", name: "tester questions about the spec stop the workflow",
    status: "paused", reason: /Tester needs clarification/, implementer: 0, verifier: 0 },
  { mode: "violation", name: "an agent changing files outside its role stops the workflow",
    status: "paused", reason: /changed files outside its role: specs\/001-goals\/spec\.md/, implementer: 1, verifier: 0 },
  { mode: "lock-changed", name: "a changed test lock stops the workflow",
    status: "paused", reason: /protected tests or test lock changed/, implementer: 1, verifier: 0 },
  { mode: "verifier-edits-app", name: "a verifier that changes the app stops the workflow",
    status: "paused", reason: /changed the application during review/, implementer: 1, verifier: 1 },
];

for (const c of cases) {
  test("S4 handoff: " + c.name, { skip: process.platform === "win32" }, (t) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "s4-handoff-"));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const env = { ...process.env, MODE: c.mode, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    const git = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
    for (const d of ["scripts", "app", "specs/001-goals", "runs"]) fs.mkdirSync(path.join(cwd, d), { recursive: true });
    for (const f of ["orchestrate.mjs", "s4-pr.mjs"]) fs.copyFileSync(new URL(f, import.meta.url), path.join(cwd, "scripts", f));
    fs.writeFileSync(path.join(cwd, "scripts/agent.mjs"), fakeAgent);
    fs.writeFileSync(path.join(cwd, "specs/001-goals/spec.md"), "Goals");
    fs.writeFileSync(path.join(cwd, "app/goals.js"), "v0");
    fs.writeFileSync(path.join(cwd, ".gitignore"), "/runs/\n");
    git("init", "-q", "-b", "s4/trial");
    git("config", "user.name", "Trial");
    git("config", "user.email", "trial@example.org");
    git("add", ".");
    git("commit", "-qm", "start");

    const run = spawnSync(process.execPath, ["scripts/orchestrate.mjs", "--spec", "specs/001-goals"], { cwd, env, encoding: "utf8" });
    const output = run.stdout + run.stderr;
    const dir = path.join(cwd, "runs/001-goals");
    const workflow = fs.readdirSync(dir).find((f) => f.startsWith("workflow-"));
    const state = JSON.parse(fs.readFileSync(path.join(dir, workflow, "state.json"), "utf8"));
    const count = (stage) => {
      const file = path.join(cwd, "runs/count-" + stage);
      return fs.existsSync(file) ? Number(fs.readFileSync(file, "utf8")) : 0;
    };

    assert.equal(state.status, c.status, output);
    if (c.reason) assert.match(state.reason, c.reason, output);
    if (c.rework !== undefined) assert.equal(state.reworkAttempts, c.rework, output);
    assert.equal(count("implementer"), c.implementer, "implementer runs\n" + output);
    assert.equal(count("verifier"), c.verifier, "verifier runs\n" + output);
    assert.equal(run.status, c.status === "paused" ? 1 : 0, output);
    assert.equal(git("rev-list", "--count", "HEAD"), "1", "the workflow must not commit without --open-pr");
  });
}
