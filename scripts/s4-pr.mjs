import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function preparePR(root, git, branch) {
  if (!/^s4\/[a-zA-Z0-9._/-]+$/.test(branch)) throw Error("--open-pr requires an s4/... branch.");
  const remote = git("remote", "get-url", "--push", "--all", "origin");
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(remote);
  if (!match) throw Error("Expected a single GitHub.com origin push URL.");

  const gh = (...args) => execFileSync("gh", args, {
    cwd: root, encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_HOST: "github.com" },
  }).trim();

  gh("auth", "status", "--hostname", "github.com");
  const repo = gh("repo", "view", match[1], "--json", "nameWithOwner", "--jq", ".nameWithOwner");
  if (repo.toLowerCase() !== match[1].toLowerCase()) throw Error("Confirm the repository URL before publishing.");
  const find = () => JSON.parse(gh("pr", "list", "--repo", repo, "--base", "main",
    "--head", branch, "--state", "open", "--json", "url,isCrossRepository"))
    .find(pr => pr.isCrossRepository === false)?.url;
  return { repo, gh, find, remote };
}

function metrics(root, stages) {
  const totals = [0, 0, 0];
  for (const stage of stages) {
    let row;
    try {
      row = JSON.parse(fs.readFileSync(path.join(root, stage.runDir, "metrics.json"), "utf8"));
    } catch { return "Usage unavailable"; }
    const values = [row.duration_s, row.total_tokens, row.cost_usd];
    values.forEach((v, i) => {
      totals[i] += v != null && v !== "" && Number.isFinite(+v) ? +v : NaN;
    });
  }
  const [seconds, tokens, cost] = totals;
  return [
    Number.isFinite(seconds) && seconds + " agent seconds",
    Number.isFinite(tokens) && tokens + " tokens including cache",
    Number.isFinite(cost) && "$" + cost.toFixed(4) + " estimated",
  ].filter(Boolean).join(", ") || "Usage unavailable";
}

// Use exact paths from the current run. Never stage the whole runs directory.
function evidenceFiles(root, dir, state, scenarios) {
  const paths = new Set();
  function include(file) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (!relative.startsWith("runs/" + path.basename(state.spec) + "/") ||
        !/^[a-zA-Z0-9_./-]+$/.test(relative) ||
        fs.realpathSync(file) !== path.resolve(file) || !fs.statSync(file).isFile()) {
      throw Error("Unexpected evidence path: " + relative);
    }
    paths.add(relative);
  }
  include(path.join(dir, "review.md"));
  include(path.join(path.dirname(dir), "acceptance.sha256"));
  for (const stage of state.stages) {
    include(path.join(root, stage.runDir, "metrics.json"));
  }
  const verifier = state.stages.findLast(s => s.stage === "verifier");
  const folder = path.resolve(root, verifier.runDir);
  const outcomes = scenarios.map(({id, status, screenshot}) => {
    if (!/^UI\d+$/.test(id) || status !== "PASS" || !/\.png$/i.test(screenshot)) {
      throw Error("Unexpected UI evidence.");
    }
    const file = [folder, path.join(folder, "screenshots")]
      .map(base => path.resolve(base, screenshot)).find(f => f.startsWith(folder + path.sep) && fs.existsSync(f));
    if (!file) throw Error("Missing screenshot for " + id);
    include(file);
    return {id, status, screenshot: path.relative(root, file).split(path.sep).join("/")};
  });
  const report = path.join(dir, "ui-results.json");
  fs.writeFileSync(report, JSON.stringify(outcomes, null, 2) + "\n", {flag:"wx"});
  include(report);
  return [...paths];
}

export function publishPR({ root, git, state, dir, target, scenarios, save, appFingerprint }) {
  const { branch, baseCommit, spec, stages } = state;
  const { repo, gh, find, remote } = target;
  if (git("branch", "--show-current") !== branch || git("rev-parse", "HEAD") !== baseCommit ||
      git("remote", "get-url", "--push", "--all", "origin") !== remote ||
      appFingerprint() !== state.implementationHash || git("diff", "--cached", "--name-only")) {
    throw Error("Repository changed before publication.");
  }
  const existing = find();
  if (existing) {
    state.prUrl = existing;
    save();
  }
  const files = git("ls-files", "-z", "--modified", "--others", "--exclude-standard", "--", "app").split("\0");
  if (files.some(f => /(^|\/)(\.env($|\.)|[^/]*\.(db|sqlite3?|pem|key)($|-))/i.test(f))) {
    throw Error("Review database, key or environment files before publishing.");
  }
  if (appFingerprint() !== state.implementationHash) throw Error("App changed while checking GitHub.");
  const evidence = evidenceFiles(root, dir, state, scenarios);
  git("add", "-A", "--", "app");
  if (!git("diff", "--cached", "--name-only") || git("diff", "--name-only", "--", "app")) {
    throw Error("No matching verified application changes to publish.");
  }
  git("add", "-f", "--", ...evidence);
  const staged = git("diff", "--cached", "--name-only", "-z").split("\0").filter(Boolean);
  if (staged.some(f => !f.startsWith("app/") && !evidence.includes(f))) throw Error("Unexpected files staged.");
  const tree = git("write-tree");
  const title = "S4: " + path.basename(spec);
  git("commit", "-m", title);
  const sha = git("rev-parse", "HEAD");
  state.implementationCommit = sha;
  save();
  if (git("rev-parse", "HEAD^{tree}") !== tree || git("rev-parse", "HEAD^") !== baseCommit ||
      git("status", "--porcelain")) throw Error("Commit changed during publication.");
  const checks = stages.findLast(s => s.stage === "implementer").checks;
  const link = "https://github.com/" + repo;
  const body = [
    "**Experiment run. Review only. Do not merge into main.**",
    fs.readFileSync(path.join(dir, "review.md"), "utf8").trim(),
    "Implements [" + spec + "](" + link + "/blob/" + sha + "/" + spec + "/spec.md).",
    "[Verified changes](" + link + "/commit/" + sha + ") from " + baseCommit,
    "## Verification",
    "Build passed. Protected tests unchanged. Tests passed: " + (checks.tests_passed ?? "see local report") + ".",
    "UI passed: " + scenarios.map(s => s.id).join(", "),
    "## Run summary",
    "Rework attempts: " + state.reworkAttempts,
    stages.map(s => s.stage + " — " + s.result).join(" → "),
    metrics(root, stages),
    "Protected test checksum: " + state.protectedHash,
    "## Evidence",
    ...evidence.map(file => "- [" + file + "](" + link + "/blob/" + sha + "/" + file + ")"),
  ].join("\n\n");
  const bodyFile = path.join(dir, "pr.md");
  fs.writeFileSync(bodyFile, body);
  git("push", remote, sha + ":refs/heads/" + branch);
  state.pushedCommit = sha;
  save();
  if (existing) {
    gh("pr", "comment", existing, "--repo", repo, "--body-file", bodyFile);
    state.prUrl = existing;
  } else {
    try {
      state.prUrl = gh("pr", "create", "--repo", repo, "--base", "main", "--head", branch, "--draft",
        "--title", title, "--body-file", bodyFile);
    } catch (error) {
      state.prUrl = find();
      if (!state.prUrl) throw error;
    }
  }
  if (!state.prUrl?.startsWith(link + "/pull/")) throw Error("Check GitHub for the PR URL.");
}
