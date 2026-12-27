# Publishing a verified S4 run

Use Node 20+, Git and authenticated GitHub CLI with access to the origin repository.
Check gh auth status and git remote -v before running. Use a fresh s4/... branch
based on the approved starting commit. The target is main on GitHub.com.
Use a dedicated checkout and keep other processes from editing the project.

    node --test scripts/s4-pr.test.mjs
    node scripts/orchestrate.mjs --spec specs/001-goals --open-pr

The tests use temporary Git repositories and fake agents and gh on macOS/Linux.
Omit --open-pr for local runs. With --open-pr, after READY_FOR_HUMAN_REVIEW the script
commits app/ changes including tests and migrations, pushes the feature branch
without force and opens a draft PR or adds a new verification comment to the existing open PR for
that branch. Existing review text is preserved.
Check that app/ contains no private files before running. Filename guards
for common secrets and databases are not a full secret scanner.

The local workflow directory contains state.json, review.md and pr.md.
Archive it and the referenced run folders for the report. The PR publishes the current review.md, acceptance checksum,
stage metrics, final UI outcomes and referenced screenshots. Use only synthetic test
data. The review includes agent-written text. Use local mode if publication could
expose private information. Raw logs, prompts, model response files, pr.md and
state.json (including the PR URL) stay local. Ignored files can survive branch
switches. Use separate clean checkouts for independent experiments. Keep the starting SHA and the implementationCommit.
Do not merge experimental PRs. Keep main unchanged for paired experiments.

If publication pauses, inspect git status, state.json and GitHub before retrying.
A commit or push may have succeeded. If pushed, open or locate the PR for that
branch using pr.md. Do not rerun the agents blindly. Manual recovery and review
feedback are separate from automatic first publication.
