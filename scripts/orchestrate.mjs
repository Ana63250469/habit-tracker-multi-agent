#!/usr/bin/env node
import { preparePR, publishPR } from "./s4-pr.mjs";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const runner = path.join(root, "scripts", "agent.mjs");

function git(...args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr.trim());
  return result.stdout.trim();
}

function appFingerprint() {
  const hash = createHash("sha256").update(git("diff", "--binary", "HEAD", "--", "app"));
  const files = git("ls-files", "--others", "--exclude-standard", "-z", "--", "app").split("\0").filter(Boolean);
  for (const file of files) {
    hash.update(JSON.stringify([file, createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex")]));
  }
  return hash.digest("hex");
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function excerpt(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").slice(-8000) : "";
}

function main() {
  const { values } = parseArgs({
    options: { spec: { type: "string" }, model: { type: "string" }, budget: { type: "string" },
      "open-pr": { type: "boolean" }, help: { type: "boolean" } },
  });
  if (values.help) {
    console.log("Usage: node scripts/orchestrate.mjs --spec specs/<id> [--open-pr] [--model <name>] [--budget <usd-per-agent>]");
    return;
  }
  const spec = values.spec?.replaceAll("\\", "/").replace(/\/$/, "");
  if (!/^specs\/[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(spec ?? "")) {
    throw new Error("Provide an approved spec with --spec specs/<id>.");
  }
  if (values.budget !== undefined && !(Number.isFinite(Number(values.budget)) && Number(values.budget) > 0)) {
    throw new Error("--budget must be a positive number.");
  }
  const specFile = path.join(root, spec, "spec.md");
  const specHash = () => createHash("sha256").update(fs.readFileSync(specFile)).digest("hex");
  const branch = git("branch", "--show-current");
  if (!branch || branch === "main" || branch.startsWith("baseline/")) {
    throw new Error("Start from a dedicated feature branch.");
  }
  if (git("status", "--porcelain")) throw new Error("Start with a clean working tree.");
  const target = values["open-pr"] ? preparePR(root, git, branch) : null;
  const state = {
    spec, specHash: specHash(), branch, baseCommit: git("rev-parse", "HEAD"),
    status: "running", reworkAttempts: 0, stages: [],
  };
  const id = path.basename(spec);
  const dir = path.join(root, "runs", id, `workflow-${randomUUID()}`);
  fs.mkdirSync(dir, { recursive: true });

  const save = () => fs.writeFileSync(path.join(dir, "state.json"), JSON.stringify(state, null, 2) + "\n");
  function pause(reason) {
    state.status = "paused";
    state.reason = reason;
    save();
    console.log(`Paused: ${reason}\nEvidence: ${path.relative(root, dir)}`);
    process.exitCode = 1;
  }

  function run(stage, feedback) {
    const resultFile = path.join(dir, `stage-${state.stages.length + 1}.json`);
    const readOnly = stage === "verifier" || stage === "orchestrator";
    const appBefore = readOnly ? appFingerprint() : undefined;
    state.currentStage = stage;
    save();
    const args = [runner, stage, "--spec", spec, "--no-commit", "--result-file", resultFile];
    if (values.model) args.push("--model", values.model);
    if (values.budget) args.push("--budget", values.budget);
    if (feedback) args.push("--feedback", feedback);
    const child = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
    if (child.status !== 0 || !fs.existsSync(resultFile)) {
      throw new Error(`${stage} did not return a result. Review its output and working tree.`);
    }
    const result = readJson(resultFile);
    state.stages.push({ stage, ...result });
    save();
    if (result.violations?.length) {
      throw new Error(`${stage} changed files outside its role: ${result.violations.join(", ")}.`);
    }
    if (git("branch", "--show-current") !== branch || git("rev-parse", "HEAD") !== state.baseCommit || specHash() !== state.specHash) {
      throw new Error("The branch, base commit or approved spec changed during the workflow.");
    }
    if (readOnly && appFingerprint() !== appBefore) {
      throw new Error(`${stage} changed the application during review.`);
    }
    return result;
  }

  function decide(nextAction, context) {
    const input = path.join(dir, `decision-${state.stages.length + 1}.md`);
    const allowed = [nextAction, "PAUSE"];
    fs.writeFileSync(input, [
      `Allowed actions: ${allowed.join(", ")}`,
      `Rework attempts used: ${state.reworkAttempts} of 2`,
      "## Approved specification",
      fs.readFileSync(specFile, "utf8"),
      "## Current handoff",
      context,
    ].join("\n\n"));
    const decision = run("orchestrator", input);
    if (state.protectedHash) checkLock(decision);
    if (decision.checks.agent_execution !== "ok" || !allowed.includes(decision.result)) {
      throw new Error(`The Orchestrator returned an invalid decision. See ${decision.runDir}.`);
    }
    const answer = readJson(path.join(root, decision.runDir, "claude-result.json")).result;
    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error(`The Orchestrator did not explain its decision. See ${decision.runDir}.`);
    }
    const rationale = answer.replace(/(?:^|\n)RESULT: [A-Z_]+\s*$/, "").trim();
    if (!rationale) throw new Error(`The Orchestrator did not explain its decision. See ${decision.runDir}.`);
    if (decision.result === "PAUSE") throw new Error(`Orchestrator requested human review. See ${decision.runDir}. ${rationale}`);
    const feedback = path.join(dir, `handoff-${state.stages.length}.md`);
    fs.writeFileSync(feedback, [rationale, context].join("\n\n"));
    return { feedback, rationale };
  }

  function stageEvidence(result, details = "") {
    return [
      `Completed run: ${result.runDir}`,
      `Specialist result: ${result.result}`,
      JSON.stringify(result.checks, null, 2),
      details,
    ].filter(Boolean).join("\n\n");
  }

  let previousFailure;
  function requestRework(failed, details, failureKey) {
    const failure = JSON.stringify([appFingerprint(), failureKey]);
    if (failure === previousFailure) {
      throw new Error(`The same failure recurred without changes to the app. See ${failed.runDir}.`);
    }
    previousFailure = failure;
    if (state.reworkAttempts >= 2) throw new Error("Both implementation rework attempts have been used.");
    const { feedback } = decide("RETRY_IMPLEMENTER", stageEvidence(failed, details));
    state.reworkAttempts++;
    save();
    return feedback;
  }

  function checkLock(result) {
    const currentLock = fs.readFileSync(path.join(root, "runs", id, "acceptance.sha256"), "utf8").trim();
    if (currentLock !== state.protectedHash || result.protectedHash !== state.protectedHash) {
      throw new Error("The protected tests or test lock changed after the Tester ran.");
    }
  }

  try {
    const kickoff = decide("START_TESTER", "The human approved this spec and started the workflow.");
    const tester = run("tester", kickoff.feedback);
    const checks = tester.checks;
    if (tester.result === "SPEC_QUESTIONS") {
      throw new Error(`Tester needs clarification about the spec. See ${tester.runDir}.`);
    }
    if (
      tester.result !== "TESTS_WRITTEN" || checks.agent_execution !== "ok" ||
      checks.test_execution !== "ok" || checks.tests_skipped !== 0 || !/^locked \([1-9]\d* files\)$/.test(checks.protected_tests)
    ) {
      throw new Error(`Tester did not produce checked, locked tests. See ${tester.runDir}.`);
    }

    state.protectedHash = tester.protectedHash;
    checkLock(tester);
    let { feedback } = decide("START_IMPLEMENTER", stageEvidence(tester));

    while (true) {
      const implementation = run("implementer", feedback);
      checkLock(implementation);
      const built = implementation.checks;
      if (
        implementation.result !== "IMPLEMENTED" || built.agent_execution !== "ok" ||
        built.test_execution !== "ok" || built.tests_skipped !== 0 || built.protected_tests !== "unchanged"
      ) {
        throw new Error(`Implementation is blocked or its checks are incomplete. See ${implementation.runDir}.`);
      }
      if (built.tests !== "ok" || built.build !== "ok") {
        const runDir = path.join(root, implementation.runDir);
        const tests = readJson(path.join(runDir, "tests.json"));
        const failures = tests.testResults.flatMap(suite => suite.assertionResults)
          .filter(test => test.status === "failed");
        const testDetails = failures.map(test => [test.fullName, ...(test.failureMessages ?? [])].join("\n"))
          .join("\n\n").slice(0, 8000);
        const buildLog = excerpt(path.join(runDir, "build.log"));
        feedback = requestRework(
          implementation,
          [testDetails, buildLog].join("\n\n"),
          ["implementation", built.build, failures.map(test => test.fullName).sort()]
        );
        continue;
      }

      const verification = decide("START_VERIFIER", stageEvidence(implementation));
      const verifier = run("verifier", verification.feedback);
      checkLock(verifier);
      const verified = verifier.checks;
      if (verified.agent_execution === "ok" && verified.verification === "ok") {
        const scenarios = readJson(path.join(root, verifier.runDir, "verification.json"));
        const review = decide("READY_FOR_HUMAN_REVIEW", [
          stageEvidence(implementation),
          stageEvidence(verifier, JSON.stringify(scenarios, null, 2)),
        ].join("\n\n"));
        state.implementationHash = appFingerprint();
        const body = [
          `# Review for ${spec}`, "", `Approved spec SHA-256: ${state.specHash}`,
          `Verified application changes SHA-256: ${state.implementationHash}`,
          "Acceptance tests, build and UI verification passed.", "",
          "## Orchestrator handoff", "", review.rationale, "",
          "## Run evidence", "",
          ...state.stages.map(record => `- ${record.stage}: \`${record.runDir}\` (${record.result})`),
        ];
        fs.writeFileSync(path.join(dir, "review.md"), body.join("\n") + "\n");
        state.status = "ready_for_review";
        save();
        if (target) {
          state.status = "publishing";
          state.currentStage = "publish";
          save();
          publishPR({ root, git, state, dir, target, scenarios, save, appFingerprint });
          state.status = "awaiting_human_review";
          state.currentStage = "human_review";
          save();
          console.log("PR ready for human review:", state.prUrl);
        }
        console.log(`Ready for human review: ${path.relative(root, path.join(dir, "review.md"))}`);
        return;
      }

      if (verified.agent_execution !== "ok" || verified.verification_evidence !== "complete" ||
          verified.ui_fail < 1 || verifier.result !== `FAILURES ${verified.ui_fail}`) {
        throw new Error(`Verifier results are incomplete. See ${verifier.runDir}.`);
      }
      const scenarios = readJson(path.join(root, verifier.runDir, "verification.json"));
      const failures = scenarios.filter(scenario => scenario.status === "FAIL");
      if (failures.some(scenario => !scenario.expected?.trim() || !scenario.observed?.trim())) {
        throw new Error(`Verifier feedback is missing expected or observed behavior. See ${verifier.runDir}.`);
      }
      const failureKey = failures.map(scenario => JSON.stringify([scenario.id, scenario.observed.trim()])).sort();
      feedback = requestRework(verifier, JSON.stringify(failures, null, 2), ["ui", failureKey]);
    }
  } catch (error) {
    pause(error.message);
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
