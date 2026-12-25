# habit-tracker-multi-agent

| What | Where |
| --- | --- |
| How to run the agents | [docs/INSTRUCTIONS.md](docs/INSTRUCTIONS.md) |
| Spec of the first feature | [specs/001-goals/spec.md](specs/001-goals/spec.md) |
| Agents (instructions and permissions) | [agents/](agents/) |
| Runner | [scripts/agent.mjs](scripts/agent.mjs) |
| S4 workflow | [scripts/orchestrate.mjs](scripts/orchestrate.mjs), [docs/s4-handoffs.md](docs/s4-handoffs.md) |
| App | [app/](app/) ([app/README.md](app/README.md)) |

In short:

`main` contains only the harness and the specs. Each variant runs the specs on its own branch:
`s4/...` for the S4 workflow, `baseline/...` for the single agent
(see the [run instructions](docs/INSTRUCTIONS.md#experiment-plan-branches)).

```bash
node scripts/agent.mjs explore                        # agent explores the existing app
git checkout -b s4/spec-001-goals main
node scripts/orchestrate.mjs --spec specs/001-goals   # S4: tester → implementer → verifier → review.md
node scripts/agent.mjs metrics                        # time, tokens, cost, results
```

Running one agent at a time (manual mode) and the comparison with the baseline are described in
[docs/INSTRUCTIONS.md](docs/INSTRUCTIONS.md).

Run the app in Docker: `cd app && docker compose up --build -d`
