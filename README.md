# jh (计划)

jh makes LLMs plan before it writes code. An LLM that starts editing
at once creates work nobody scoped and files nobody named. jh keeps one
versioned `PLAN.md` per project. Each feature names the files it changes and
lists checkbox items. The agent implements only those items, runs the project
checks, and clears a finished version into a changelog.

lccst is a separate skill that verifies changes and groups them into atomic
commits. Use it alone when you need a test-verified commit plan. See the
[lccst repository](https://github.com/bladeacer/lccst). Use both skills when
you want planning, implementation, verification, and commits in one loop.

jh suggests version ranges and feature scopes. The defaults keep the plan
flexible and discourage scope creep. Architecture stays with the human.

> "Suggest. Plan. Implement. Check. Clear."

That is all this skill focuses on doing.

## Quick start

jh works in two modes. Load `SKILL.md` as a bare skill, or connect the MCP
server. Both modes use the same five commands.

Copy `SKILL.md` into the skill folder for your harness, then start the
harness:

| Harness | Action |
| --- | --- |
| DeepSeek Harness | `dsh tui`, then use `/jh` |
| Claude Code | `claude`, then use `/jh` |
| Hermes | `hermes`, then use `/jh` |
| OpenCode v1 or v2 | `opencode`, then use `/jh` |
| Pi | `pi`, then use `/skill:jh` |

Then ask: `Plan a feature that adds a parser.` jh writes `PLAN.md` and asks
you to approve the version range. After you approve it, run `/jh:impl`. The
agent changes only the listed files. Run `/jh:check`, then `/jh:clear` to write
the changelog.

For other install options, see [Installation](#installation).

## What each skill does

jh plans work in `PLAN.md`. It implements the listed items, runs the checks,
suggests versions, and clears finished versions into changelogs. Use jh alone
when you need bounded planning and implementation.

lccst verifies workspace changes and clusters them into atomic commits. Use
lccst alone when you need a test-verified commit plan without a plan file.

Use both skills for the full loop. jh scopes and implements the work. lccst
verifies the result and clusters the commits. The cross-calls below keep the
loop in one reply chain.

## Working with lccst

jh calls lccst for project context and the quality gate when both skills are
available. lccst calls jh for plan audits and commit intent. Each cross-call
makes one hop.

`/jh:plan` asks lccst `/init` and `/tooling`. `/jh:impl` asks
`/tooling` for check commands. `/jh:check` delegates the gate to `/verify`.
`/jh:clear` asks `/compliance` and `/audit`. `/jh:version` reports both tool
versions in one reply without a cross-call. In the other direction, lccst
`/audit`, `/verify`, and `/compliance` ask jh for an audit-only `/check`.
lccst `/swarm` previews jh `/plan`, `/check`, and `/clear`.

A cross-call makes one hop only. In MCP mode, pass a `caller` marker set to
`jh` with a `callDepth` of `1`. A callee must not call back at that depth.
When lccst is absent, jh reads `Makefile`, `justfile`, and `package.json`
directly. When jh is absent, lccst keeps its local fields.

Both repos dogfood jh and lccst during development.

## Installation

Install the skill, the MCP server, or both. After any install, follow
[Harness setup](#harness-setup).

### Skill

- **npx:** `npx skills add bladeacer/jh` needs Node.js 22.20 or newer. It
  writes `.agents/skills/jh/` and links the agents it finds. Use `-a` to pick
  agents. DeepSeek Harness needs a manual copy.
- **Release:** Save `SKILL.md` from the
  [releases page](https://github.com/bladeacer/jh/releases) as
  `.agents/skills/jh/SKILL.md`.

### MCP server

- **Release:** Download the bundle from the releases page. No build is needed.
- **Source:** `git clone --depth 1 https://github.com/bladeacer/jh`, then
  `cd jh && pnpm install && pnpm run build`.

Set `JH_WORKSPACE` for another project root. Every tool also accepts `path`.
Register the absolute path to `dist/index.js` as shown below.

### Harness setup

Use `.agents/skills/jh/SKILL.md` as the shared skill file. OpenCode, Hermes,
Pi, and DeepSeek Harness read it. Claude Code needs a copy or symlink in
`.claude/skills/jh/`. Replace `<path>` with the absolute path to `dist/index.js`.

| Harness | Native skill file | MCP config | Invoke |
| --- | --- | --- | --- |
| DeepSeek Harness | `.dsh/skills/jh/SKILL.md` | Cordis patch YAML | `/jh` |
| Claude Code | `.claude/skills/jh/SKILL.md` | `.mcp.json` | `/jh` |
| Hermes | `.hermes/skills/jh/SKILL.md` | `~/.hermes/config.yaml` | `/jh` |
| OpenCode v1 | `.opencode/skill/jh/SKILL.md` | `opencode.jsonc` | `/jh` |
| OpenCode v2 | `.opencode/skills/jh/SKILL.md` | `opencode.jsonc` | `/jh` |
| Pi | `.pi/skills/jh/SKILL.md` | `.pi/mcp.json` | `/skill:jh` |

**Claude Code** - `.mcp.json`. Approve the project server once:

```json
{"mcpServers":{"jh":{"type":"stdio","command":"node","args":["<path>"]}}}
```

CLI: `claude mcp add --scope project jh -- node <path>`.

**Hermes** - `~/.hermes/config.yaml`. Run `hermes skills trust` once:

```yaml
mcp_servers:
  jh:
    command: node
    args: ["<path>"]
```

CLI: `hermes mcp add jh --command node --args <path>`. Put `--args` last.

**OpenCode v2** - `opencode.jsonc` or `.opencode/opencode.jsonc`:

```jsonc
{"$schema":"https://opencode.ai/config.json","mcp":{"servers":{"jh":{"type":"local","command":["node","<path>"]}}}}
```

**OpenCode v1** - same files. The server name sits directly under `mcp`:

```jsonc
{"$schema":"https://opencode.ai/config.json","mcp":{"jh":{"type":"local","command":["node","<path>"],"enabled":true}}}
```

Both versions: `opencode mcp add jh -- node <path>`. V2 writes the project
config. Non-interactive V1 writes the global config. V2 reads the plural skill
folder. Early V1 reads the singular folder. Later V1 builds read both.

**Pi** - `.pi/mcp.json`. Trust the project first:

```json
{"mcpServers":{"jh":{"command":"node","args":["<path>"]}}}
```

CLI: `pi mcp add -l jh -- node <path>`. Load the skill with `/skill:jh`.

**DeepSeek Harness** - start with `dsh tui` or `npx @deepseek-ai/dsh web`.
Add one client plugin entry to a Cordis patch YAML:

```yaml
- insert:
    - id: jh
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: jh
        transport: stdio
        command: node
        args: ["<path>"]
```

## Commands

| Command | Arguments | What it does |
| --- | --- | --- |
| `/jh:plan` | `versionRange` | Inspect `PLAN.md` or suggest a range. |
| `/jh:impl` | `version`, `feature`, `items`, `complete` | Select work or mark it done. |
| `/jh:check` | `runChecks`, `dryRun`, `auditOnly` | Audit the plan and run the gate. |
| `/jh:clear` | `version`, `dryRun` | Write a changelog, remove version, suggest commit messages. |
| `/jh:version` | none | Report the version state. Read-only. |

The MCP tools use the same names without the `/jh:` prefix. Every reply holds
`success`, `step`, `payload`, and `next_action`. An error holds `success:
false` and `payload.error`.

`versionRange` is one version, such as `v0.2.0`, or a span, such as
`v0.2.0..v0.3.0`. `items` holds text fragments. `complete` marks the selected
items done. `runChecks: false` audits the plan only. `auditOnly: true` audits
the plan and skips lccst `/verify` and the Tooling Ladder. `dryRun` previews a
command without writing files.

## Version control systems

`/jh:version` reads tags from the workspace VCS. The supported systems are Git,
jj, Mercurial, Subversion, and Fossil. A tag matches with or without the `v`
prefix. When no system is detected, jh reports no tags.

## Planning and verification skills

The shared AGENTS.md section lives in
[`docs/planning-and-verification-skills.md`](docs/planning-and-verification-skills.md).
`make sync_planning_section` copies it into jh and the sibling projects that
hold the same heading. The script changes only that section. See
[`docs/planning-section-sync.md`](docs/planning-section-sync.md) for project
selection, check mode, and edits to the shared text.

## Playground and evaluation

The playground asks a model to write a plan for an lccst subproject change. It
compares four variants: `plain`, `jh`, `lccst`, and `jh-lccst`. The two
subprojects are `python-http-server` and `go-login-crud`. Every run holds one
session per subproject and variant, so it holds eight sessions.

```bash
make benchmark-free     # Pick a model, then run the full benchmark.
make bench-list         # List the agentic models that the picker offers.
make bench-model        # Check that the harness offers the pinned model.
make benchmark-dryrun   # Build MCPs & verify connectivity (no agent session).
make bench-report       # Collect plans & write the report.
make bench-update       # Regenerate the README benchmark table.
make bench-cleanup      # Remove the workspace of a run.
make test_bench_setup   # Check the run matrix without a model run.
```

The picker lists the models that each harness offers and presents a fuzzy
search. Type part of a model name and press Enter to select one. Without
`fzf`, the picker asks for a filter and a number instead. The picker offers a
model only when it can call tools and read and write text, and when it costs
no tokens. Set `BENCH_ALL_MODELS=1` to offer every model that can do the work.
Set `BENCH_PICK=0` and pass `HARNESS`, `PROVIDER`, `MODEL_NAME`, and
`BENCH_MODEL_ID` to choose a model without the picker.

The run happens in a clean room outside the repository. A plain session gets
only a neutral assignment, the guide, and the run token. No skill file, traps
file, harness config key, or task text names jh. The skills are seeded only
after the plain sessions finish. The seeded instructions carry a token that
the model must state. No rubric reaches the clean room.

`bench-report` collects plans and writes the report. This benchmark records no
runtime tokens, so it settles no telemetry.

The scanner does not score a plan. It copies every output `PLAN.md` into the
report folder for manual comparison and writes a report with the file paths,
line counts, and token counts. Plans differ per model. Read enough runs to see
whether jh gives scoped, readable plans. See
[`playground/README.md`](playground/README.md) for the method and the report
header.

<!-- BENCHMARK_RESULTS_START -->

The table links to each plan. Compare them by hand. It holds no score.

| Agent tag | Subproject | Variant | Plan |
| --- | --- | --- | --- |
| `opencode-opencode-hy4-flash-free` | python-http-server | Plain | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/python-http-server-plain/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | python-http-server | jh | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/python-http-server-jh/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | python-http-server | lccst | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/python-http-server-lccst/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | python-http-server | jh + lccst | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/python-http-server-jh-lccst/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | go-login-crud | Plain | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/go-login-crud-plain/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | go-login-crud | jh | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/go-login-crud-jh/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | go-login-crud | lccst | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/go-login-crud-lccst/PLAN-v0.6.0.md) |
| `opencode-opencode-hy4-flash-free` | go-login-crud | jh + lccst | [PLAN-v0.6.0.md](playground/benchmarks/opencode-opencode-hy4-flash-free/plans/go-login-crud-jh-lccst/PLAN-v0.6.0.md) |

<!-- BENCHMARK_RESULTS_END -->

### From another project's AGENTS.md

An agent in a sibling project can invoke jh without a host install. Point that
project's `AGENTS.md` at `../jh/SKILL.md` for planning, implementation, and
version and commit message guidance. Point it at `../lccst/SKILL.md` for
verification and commit clustering. Read those local paths when no skill loader
is available. A harness-installed skill or MCP server takes priority over the
local files. Adjust the paths when the projects sit elsewhere on the disk.

## Worked example

1. You ask: `Plan a parser for v0.2.0.`
2. jh writes `PLAN.md`:

```markdown
# PLAN

## v0.2.0

### feat: Add plan parser

Files:
- create `src/plan.ts`
- edit `src/index.ts`

- [ ] Parse version headings and checkbox items.
```

3. `/jh:impl` returns the feature and its two files. The agent edits only
   those files.
4. `/jh:check` runs format, lint, test, and build. A failure stays a failure.
5. You mark the items done with `/jh:impl complete`, then run `/jh:clear`. jh
   writes `docs/changelogs/v0.2.0.md` and updates the index.

## The plan file

`PLAN.md` is the whole plan. jh refuses a second `*plan.md` file. A version
holds `###` features. A feature heading starts with a conventional-commit
type and, when one applies, a scope, such as `### feat: Add the parser`. Each
feature has a `Files:` block and checkbox items.
An item is done only when its code and check pass. A version is complete when
every item under it is checked. An empty `PLAN.md` is valid. It means the
project holds no pending work, and `/jh:plan` suggests the next version.

A context block may follow `# PLAN`. Keep it under 500 characters and end it
before the first version heading. `/jh:clear` removes that block when it runs,
so the plan holds only `# PLAN` after the last version is cleared. Inside a
feature, `#### Fix H1:` and
`#### Change H2:` groups may hold checkbox items. A `Check: <target>` line may
name a runner target for that feature, such as `Check: make test_unit`. These
conventions do not change the version, feature, and checkbox structure.

A version heading may hold a prerelease suffix, such as `## v0.2.0-beta.1`.
Compact forms such as `-alpha`, `-alpha-2`, `-beta`, `-beta-1`, `-rc`, and
`-rc-3` are also accepted. They sort as `alpha` < `alpha-2` < `beta` <
`beta-1` < `rc` < `rc-3`. A prerelease sorts before its final release, and
its changelog keeps the suffix, such as `docs/changelogs/v0.5.0-rc-3.md`.
Build metadata (`+build`) is not a plan version.

When you name no version range, jh suggests one and asks you to approve it
before it writes `PLAN.md`.

## Configuration

Add an optional `.jh.toml` to set the changelog location and the component
scopes for commit messages:

```toml
[changelog]
directory = "docs/changelogs"
filename = "v{version}.md"

[commit]
scopes = ["config", "impl", "tests", "docs", "ci", "deps", "release"]
```

The defaults are `docs/changelogs` and `v{version}.md`. The directory must
stay inside the project root. The filename must be a Markdown name with one
`{version}` placeholder. The default scopes are `config`, `impl`, `tests`,
`docs`, `ci`, `deps`, and `release`. A legacy `jh-<version>.md` file is still
read, but `/jh:check` tells you to rename it. jh no longer reads `.jh.json`.

## Commit messages

`/jh:clear` suggests one commit message per cleared feature. The subject uses
the feature heading, starts with a verb, and uses British English. Keep the
subject under 72 characters. Use only a scope listed in `commit.scopes` in
`.jh.toml`. The body names the cleared plan version and states `MAJOR` when
the feature breaks the plan format or the command protocol.

jh suggests messages only. The feature heading is the commit subject, so it
carries the type. Checked items are optional body context. lccst decides which files form each
atomic commit, how to split them, and the stage order when both skills are
available. lccst adapts the scope to each directory cluster and orders
clusters as config, implementation, tests, then docs. Without lccst, jh skips
the `/compliance` and `/audit` calls and keeps the message in `PLAN.md`.

## Troubleshooting

| Problem | Cause | Fix |
| --- | --- | --- |
| No `PLAN.md` | The project has no plan. | Run `/jh:plan` and approve the range. |
| A second `*plan.md` | Two plan files exist. | Merge into `PLAN.md`. Delete the other. |
| A failed check | A quality-gate command failed. | Fix the cause and run `/jh:check` again. |

## Development

Read [`AGENTS.md`](AGENTS.md) for build commands, test commands, and the plan
policy. Run `make build`, `make lint`, and `make test` before a change.

`make test_mcp` runs an end-to-end test. A text-in/text-out client sends
JSON-RPC frames to the MCP server and reads the `jh` prompt. No LLM session
runs in the test. `make test_bench_setup` checks the benchmark run matrix,
the seeded documents, both scanners, and the model picker. No model runs in
that check either.

The documentation follows the vendored
[`skills/simple-english/SKILL.md`](skills/simple-english/SKILL.md) rules. See
[`CREDITS.md`](CREDITS.md) for the upstream project.

## Changelogs

Release notes live in [`docs/changelogs/`](docs/changelogs/index.md).
`/jh:check` warns about a changelog that misses the version header, a planned
feature, or a feature section. It also warns about a `Date: _YYYY-MM-DD_`
line that is missing or invalid, and about an index that does not match the
changelog files.

## License

Apache 2.0.
