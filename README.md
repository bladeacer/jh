# jh (计划)

jh plans work before an AI agent writes code. It keeps one versioned `PLAN.md`
per project, records the files that each feature changes, and tracks every
change as a checkbox. The agent implements only what the plan lists, runs the
project checks, and clears a finished version into a changelog.

> "Plan first. Then implement. Nothing else."

## Runtime Modes

### Bare Skill Mode

Load `SKILL.md` directly into the LLM context window. The model follows the
rules and edits `PLAN.md` by hand. Bare Skill Mode needs no server, no
dependencies, and no background process.

### MCP Server Mode

The MCP server at `src/index.ts` (built to `dist/index.js`) exposes the
protocol tools over Model Context Protocol:

- **`plan`** -- Inspect `PLAN.md`, report version progress, and suggest a
  version range when no plan exists. Enforces one `*plan.md` per project.
- **`impl`** -- Select the pending features that an implementation must
  change, with their file entries. Mark one feature complete after the
  change.
- **`check`** -- Audit the plan and the changelogs, then run format, lint,
  test, and build with the Tooling Ladder.
- **`clear`** -- Write the changelog of a completed version and remove that
  version from `PLAN.md`. Refuses a version with an unchecked item.
- **`version`** -- Report the package version, the plan progress, the
  changelog versions, the local git tags, and the suggested next range.
  Read-only.

The server also registers a `jh` prompt that returns the `SKILL.md` content
for the active workspace. This prompt is for Bare Skill Mode.

These tools map 1:1 to the slash commands in `SKILL.md`. The skill runs
standalone; the server is an optional programmatic front end. `version` is
the read-only status command: it reports the package version, each planned
version with its pending count, the changelog versions, the local git tags,
and the suggested next range in one payload.

Every path-taking tool accepts a `path` argument (default `.`). Absolute
paths are preserved; `~` expands to `$HOME`; set `JH_WORKSPACE` to override
the workspace root.

Additional arguments:

- `versionRange` (`plan`): a version or a span, such as `v0.2.0` or
  `v0.2.0..v0.3.0`.
- `version`, `feature`, `complete`, `items` (`impl`): select the scope or the
  item text fragments, then mark the finished items.
- `runChecks`, `dryRun` (`check`): audit only, or report commands without
  running them.
- `version`, `dryRun` (`clear`): clear one version, or preview the action.

The server never writes application source files. Only `impl` (checkbox
state), `clear` (plan and changelog), and a format step of `check` write
files.

## The Plan File

`PLAN.md` is the whole plan. jh refuses a second `*plan.md` file. For example:

```markdown
# PLAN

## v0.2.0

### Add plan parser

Files:
- create `src/plan.ts`
- edit `src/index.ts`

- [x] Read version headings, feature headings, and checkbox items.
- [ ] Reject a second `*plan.md` file.

## v0.3.0

### Add changelog writer

Files:
- create `src/changelog.ts`
- move `src/templates/old.md` -> `src/templates/current.md`

- [ ] Write `docs/changelogs/jh-0.3.0.md`.
```

Each feature names the files to create, edit, delete, or move. The `Files:`
block is the contract for `/jh:impl`: the agent already knows which files it
must touch before it writes code. This costs few extra tokens, because a
model that plans well reads the same files anyway.

A version is complete when every item under it is checked. `/jh:check` reports
the completed versions, and `/jh:clear` turns each one into
`docs/changelogs/jh-<version>.md`.

A version heading may hold a prerelease suffix, such as `## v0.2.0-beta.1`. A
prerelease sorts before its final release, and its changelog is
`docs/changelogs/jh-0.2.0-beta.1.md`. Build metadata (`+build`) is not a plan
version.

## Version Ranges

When the user names a version range, jh uses it. Related features share a
version, and the feature counts of two versions differ by at most one. When
the user names no range, jh asks the server for a suggestion and asks the user
to approve it before it writes `PLAN.md`.

## Automatic Behaviour

The skill invokes the commands without a user prompt:

1. A request for a plan, roadmap, or scope breakdown starts `/jh:plan`.
2. A prompt that holds plan details starts `/jh:plan`. The skill asks the user
   to approve the plan before `/jh:impl`.
3. A code change that implements a plan item starts `/jh:impl`. One call
   covers one version unless the user asks for more.
4. The end of an implementation runs `/jh:check`.
5. A version with every item checked runs `/jh:clear`.

## Core Philosophy

- **One plan over scope creep.** A project holds one `PLAN.md`. Implement
  planned work before new work.
- **Plan before code.** Each feature names its files before the first edit. An
  unplanned change becomes a later version, not a surprise in the current one.
- **Checkbox truth.** An item is checked only when the code and its check
  pass.
- **Checks before claims.** A failure stays a failure. `/jh:check` runs the
  project commands, and the server reports the exit status.
- **UNIX shape over framework.** One skill file and one server file. No
  scaffolding that the domain does not justify.
- **Proportional defence.** A control applies only where a stated risk
  requires it. Do not add a fabricated risk.

## Structural Invariants

- **One plan file.** A project holds one `PLAN.md`. The server refuses a
  second `*plan.md` file.
- **File-level intent.** Each feature carries a `Files:` block. `/jh:impl`
  reads the block and never guesses the files.
- **No hidden state.** `PLAN.md` is the state. The server keeps no state
  directory, database, or cache.
- **One reply envelope.** Every tool returns `success`, `step`, `payload`, and
  `next_action`. An error uses `success: false` and `payload.error`.

## Installation

### Option A: GitHub Releases (Recommended)

Download the latest release from the
[releases page](https://github.com/bladeacer/jh/releases). Each release bundles
`dist/index.js`, `dist/index.d.ts`, `SKILL.md`, `LICENSE`, `README.md`, and
`CREDITS.md`. Set the path to `dist/index.js` in your agent config. No install
or build is needed.

### Option B: Zero-Setup Declarative Ingestion

For instruction-driven workflows that need no background process.

- **Claude Code CLI:** `claude "Read ./SKILL.md and plan this project"`
- **GitHub Copilot and OpenCode:** Attach `#SKILL.md` or `@SKILL.md` in chat
- **Codex and harnesses:** `cat SKILL.md | your-agent-runner "Apply this skill"`
- **Project-level binding:** Symlink `SKILL.md` as `.cursorrules`,
  `.clinerules`, or `.github/copilot-instructions.md`
- **Global profiles:** Paste into Cursor Rules, Windsurf Memories, VS Code
  `globalRules.json`, or JetBrains Custom Prompts

### Option C: Universal Package Registry

```bash
npx skills add bladeacer/jh
/jh
```

### Option D: MCP Server Setup

```bash
git clone --depth 1 https://github.com/bladeacer/jh
cd jh && pnpm install && pnpm run build
```

Add to your harness config:

```json
{
  "mcpServers": {
    "jh": {
      "command": "node",
      "args": ["/absolute/path/to/jh/dist/index.js"],
      "cwd": "/path/to/your/project"
    }
  }
}
```

Replace the paths with your actual `dist/index.js` and project root. The
server defaults to its process working directory; set `JH_WORKSPACE` to use a
different project root.

**OpenCode:** Add the above to `opencode.jsonc` under `mcp.jh`. `SKILL.md` is
auto-discovered as an Agent Skill -- use `/jh` or `@SKILL.md` to invoke it.

> A harness is a programme that you use to interface with and run AI models.

## Development

Read `AGENTS.md` for build and test commands, documentation rules, and the
plan policy.

| Tool | Version | Purpose |
|------|---------|---------|
| pnpm | >= 9 | Package manager |
| TypeScript | >= 5.4 | Compiling the server source |
| Node.js | >= 20 | Runtime |

```bash
pnpm run build           # Bundle source and dependencies -> dist/index.js
pnpm run typecheck       # Check the types
pnpm run test            # Run unit and MCP integration tests
pnpm run test:unit       # Plan parser, impl, clear, and tooling tests
pnpm run test:mcp        # Build, then test the MCP server
pnpm run bump 0.2.0      # Sync package.json, the server, and SKILL.md
```

The documentation follows the vendored
[`skills/simple-english/SKILL.md`](skills/simple-english/SKILL.md) rules. See
[`CREDITS.md`](CREDITS.md) for the upstream project.

## Changelogs

Release notes live in [`docs/changelogs/`](docs/changelogs/index.md).
`/jh:check` warns about a changelog that misses the version header, a planned
feature, or a feature section. It also warns about a `Date: _YYYY-MM-DD_`
line that is missing or invalid. A date must be a real calendar date and must
not be later than today. The check also reports an index that does not match
the changelog files.

## License

Apache 2.0.
