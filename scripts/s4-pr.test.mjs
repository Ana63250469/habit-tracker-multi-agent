import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

for (const mode of ["local", "blocked", "create", "existing", "offline", "key", "pause", "invalidBranch", "noAuth"]) {
  test("S4 publication: " + mode, { skip: process.platform === "win32" }, t => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "s4-test-"));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const env = { ...process.env, MODE: mode, PATH: cwd + ":" + process.env.PATH,
      GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    const git = (...args) => execFileSync("git", args, {cwd, env, encoding:"utf8"}).trim();
    const write = (name, text) => fs.writeFileSync(path.join(cwd,name), text, {mode:0o755});
    for (const d of ["scripts","app","specs/001-goals"]) fs.mkdirSync(path.join(cwd,d), {recursive:true});
    for (const f of ["orchestrate.mjs","s4-pr.mjs"]) fs.copyFileSync(new URL(f,import.meta.url), path.join(cwd,"scripts",f));
    write("specs/001-goals/spec.md","Goals");
    write("gh", `#!/bin/sh
echo "$1 $2" >> runs/calls
case "$2" in
 status) if [ "$MODE" = noAuth ]; then exit 1; fi ;;
 view) echo demo/test ;;
 list) if [ "$MODE" = existing ]; then echo '[{"isCrossRepository":false,"url":"https://github.com/demo/test/pull/1"}]'; else echo '[]'; fi ;;
 create) if [ "$MODE" = offline ]; then exit 1; fi; echo https://github.com/demo/test/pull/2 ;;
esac`);
    write("scripts/agent.mjs", `import fs from "node:fs";
const args = process.argv, stage = args[2], arg = k => args[args.indexOf(k)+1];
const runDir = "runs/001-goals/now_"+stage+"-"+(await import("node:crypto")).randomUUID();
fs.mkdirSync(runDir);
fs.writeFileSync(runDir+"/prompt.md","private");
fs.writeFileSync(runDir+"/metrics.json",JSON.stringify({duration_s:3,total_tokens:100,cost_usd:"0.12"}));
const checks = {agent_execution:"ok", test_execution:"ok", tests_skipped:0, tests:"ok", build:"ok",
  protected_tests:stage==="tester"?"locked (1 files)":"unchanged", verification:"ok"};
let result = "ALL_PASS";
if(stage==="orchestrator"){
  result=fs.readFileSync(arg("--feedback"),"utf8").match(/Allowed actions: (\\w+)/)[1];
  if(result==="READY_FOR_HUMAN_REVIEW" && process.env.MODE==="pause") result="PAUSE";
  fs.writeFileSync(runDir+"/claude-result.json", JSON.stringify({result:"Approved"}));
} else if(stage==="tester"){
  result="TESTS_WRITTEN";
  fs.writeFileSync("runs/001-goals/acceptance.sha256","abc");
  fs.writeFileSync("app/test.js","test");
} else if(stage==="implementer"){
  result=process.env.MODE==="blocked"?"BLOCKED":"IMPLEMENTED";
  if(process.env.MODE==="key") fs.writeFileSync("app/private.key","test");
  fs.writeFileSync("app/goals.js","goals");
} else {
  fs.writeFileSync(runDir+"/UI1.png","mock");
  fs.writeFileSync(runDir+"/verification.json",'[{"id":"UI1","status":"PASS","screenshot":"UI1.png"}]');
}
fs.writeFileSync(arg("--result-file"),JSON.stringify({runDir,checks,result,protectedHash:"abc"}));`);
    fs.mkdirSync(path.join(cwd,"runs"));
    git("init","-q","-b","s4/trial");
    git("config","user.name","Trial");
    git("config","user.email","trial@example.org");
    git("remote","add","origin","https://github.com/demo/test.git");
    git("init","--bare","-q","runs/mock.git");
    // Keep origin's public URL for preflight, redirect pushes only in a local git wrapper.
    const binary = execFileSync("which",["git"],{encoding:"utf8"}).trim();
    write("git", '#!/bin/sh\nif [ "$1" = push ]; then exec "'+binary+'" push runs/mock.git "$3"; fi\nexec "'+binary+'" "$@"');
    write(".gitignore",fs.readFileSync(new URL("../.gitignore",import.meta.url),"utf8")+"\n/runs/calls\n/runs/mock.git/\n");
    git("add",".");
    git("commit","-qm","start");
    if (mode==="invalidBranch") git("switch","-q","-c","feature/trial");
    const run = spawnSync(process.execPath,["scripts/orchestrate.mjs","--spec","specs/001-goals",...(mode==="local"?[]:["--open-pr"])],{cwd,env,encoding:"utf8"});
    if (mode==="invalidBranch") {
      assert.equal(run.status,1);
      assert.match(run.stderr,/requires an s4/);
      assert.ok(!fs.existsSync(path.join(cwd,"runs/calls")));
      return;
    }
    if (mode==="noAuth") {
      assert.equal(run.status,1);
      assert.equal(fs.readFileSync(path.join(cwd,"runs/calls"),"utf8").trim(),"auth status");
      assert.equal(fs.existsSync(path.join(cwd,"runs/001-goals")),false);
      return;
    }
    const dir = path.join(cwd,"runs/001-goals");
    const state = JSON.parse(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(f=>f.startsWith("workflow-")),"state.json")));
    assert.equal(state.status, mode==="local"?"ready_for_review":["blocked","offline","key","pause"].includes(mode)?"paused":"awaiting_human_review",run.stdout+run.stderr);
    const calls = mode==="local"?"":fs.readFileSync(path.join(cwd,"runs/calls"),"utf8");
    if (["blocked","local","key","pause"].includes(mode)) {
      assert.equal(git("rev-list","--count","HEAD"),"1");
      assert.doesNotMatch(calls,/pr create|pr comment/);
      return;
    }
    assert.equal(git("--git-dir=runs/mock.git","rev-parse","refs/heads/s4/trial"),state.pushedCommit);
    const files = git("diff","--name-only","HEAD^","HEAD").split("\n");
    assert.deepEqual(files.filter(f=>f.startsWith("app/")),["app/goals.js","app/test.js"]);
    assert.equal(files.filter(f=>f.endsWith("/metrics.json")).length,7);
    for (const name of ["UI1.png","review.md","ui-results.json","acceptance.sha256"]) {
      assert.ok(files.some(f=>f.endsWith("/"+name)));
    }
    assert.equal(files.length,13);
    assert.equal(git("status","--porcelain"),"");
    if (mode==="offline") return assert.equal(state.prUrl,undefined);
    const body = fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(f=>f.startsWith("workflow-")),"pr.md"),"utf8");
    assert.ok(body.includes("Do not merge into main") && body.includes("Approved spec SHA-256"));
    assert.ok(body.includes("700 tokens including cache, $0.8400 estimated"));
    assert.equal(state.prUrl,"https://github.com/demo/test/pull/"+(mode==="existing"?1:2));
    assert.equal(calls.trim().split("\n").at(-1),mode==="existing"?"pr comment":"pr create");
  });
}
