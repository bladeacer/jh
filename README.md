# jh (计划)

jh makes an AI agent plan before it writes code. An agent that starts editing
at once creates work nobody scoped and files nobody named. jh keeps one
versioned `PLAN.md` per project. Each feature names the files it changes and
lists checkbox items. The agent implements only those items, runs the project
checks, and clears a finished version into a changelog.

> "Plan. Implement. Check. Clear."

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
| OpenCode | `opencode`, then use `/jh` |
| Pi | `pi`, then use `/skill:jh` |

Then ask: `Plan a feature that adds a parser.` jh writes `PLAN.md` and asks
you to approve the version range. After you approve it, run `/jh:impl`. The
agent changes only the listed files. Run `/jh:check`, then `/jh:clear` to write
the changelog.

For other install options, see [Installation](#installation).

## Installation

### GitHub Releases (Recommended)

Download the latest release from the
[releases page](https://github.com/bladeacer/jh/releases). Each release bundles
`dist/index.js`, `dist/index.d.ts`, `SKILL.md`, `LICENSE`, `README.md`, and
`CREDITS.md`. Set the path to `dist/index.js` in your agent config. No install
or build is needed.

### Bare skill

Run `npx skills add bladeacer/jh`, then use `/jh`. Or load a local `SKILL.md`
with one of the harness actions in [Quick start](#quick-start).

### MCP server setup

Build the server before you register it:

```bash
git clone --depth 1 https://github.com/bladeacer/jh
cd jh && pnpm install && pnpm run build
```

Register the built server with your harness. See [Harness setup](#harness-setup)
for the config file and shape for each harness. Set `JH_WORKSPACE` to point the
server at a different project root. Every path-taking tool also accepts `path`
(default `.`).

### Harness setup

Copy `SKILL.md` to the skill directory below. Use `jh` as the skill folder
name. Register the MCP server with the config file for the same harness.
Replace `/absolute/path/to/jh/dist/index.js` with the real path.

| Harness | Skill file | MCP config | Invoke |
| --- | --- | --- | --- |
| DeepSeek Harness | `.dsh/skills/jh/SKILL.md` | Cordis patch YAML | `/jh` |
| Claude Code | `.claude/skills/jh/SKILL.md` | `.mcp.json` | `/jh` |
| Hermes | `.hermes/skills/jh/SKILL.md` | `~/.hermes/config.yaml` | `/jh` |
| OpenCode | `.opencode/skills/jh/SKILL.md` | `opencode.jsonc` | `/jh` |
| Pi | `.pi/skills/jh/SKILL.md` | `.pi/mcp.json` | `/skill:jh` |

#### DeepSeek Harness

Start the harness with `dsh tui`, or run `npx @deepseek-ai/dsh web` and select
the project in the web UI. Add one client plugin entry to a Cordis patch YAML:

```yaml
- insert:
    - id: jh
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: jh
        transport: stdio
        command: node
        args: ["/absolute/path/to/jh/dist/index.js"]
```

#### Claude Code

Run `claude` in the project. The skill folder must hold `SKILL.md`. Approve
the project server once after you add `.mcp.json`:

```json
{
  "mcpServers": {
    "jh": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/jh/dist/index.js"]
    }
  }
}
```

Restart the session after you edit the config. The CLI form is
`claude mcp add --scope project jh -- node /absolute/path/to/jh/dist/index.js`.

#### Hermes

Run `hermes` in the project. Trust the project skills once with
`hermes skills trust`. Add this block to `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  jh:
    command: node
    args: ["/absolute/path/to/jh/dist/index.js"]
```

The CLI form is
`hermes mcp add jh --command node --args /absolute/path/to/jh/dist/index.js`.
Put `--args` last. Check the server with `hermes mcp list`.

#### OpenCode

Run `opencode` in the project. OpenCode v2 reads `opencode.jsonc` at the
project root. Use `mcp.servers` and one command array:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "jh": {
        "type": "local",
        "command": ["node", "/absolute/path/to/jh/dist/index.js"]
      }
    }
  }
}
```

OpenCode v1 puts servers directly under `mcp` and uses `command` with `args`.
Use the form that matches your installed version.

#### Pi

Run `pi` in the project and trust the project. Add this block to
`.pi/mcp.json`:

```json
{
  "mcpServers": {
    "jh": {
      "command": "node",
      "args": ["/absolute/path/to/jh/dist/index.js"]
    }
  }
}
```

The CLI form is
`pi mcp add -l jh -- node /absolute/path/to/jh/dist/index.js`. Load the skill
with `/skill:jh`.

## Commands

| Command | Arguments | What it does |
| --- | --- | --- |
| `/jh:plan` | `versionRange` | Inspect `PLAN.md` or suggest a range. |
| `/jh:impl` | `version`, `feature`, `items`, `complete` | Select work or mark it done. |
| `/jh:check` | `runChecks`, `dryRun` | Audit the plan and run the quality gate. |
| `/jh:clear` | `version`, `dryRun` | Write a changelog and remove a version. |
| `/jh:version` | none | Report the version state. Read-only. |

The MCP tools use the same names without the `/jh:` prefix. Every reply holds
`success`, `step`, `payload`, and `next_action`. An error holds `success:
false` and `payload.error`.

`versionRange` is one version, such as `v0.2.0`, or a span, such as
`v0.2.0..v0.3.0`. `items` holds text fragments. `complete` marks the selected
items done. `runChecks: false` audits the plan only. `dryRun` previews a
command without writing files.

## Worked example

1. You ask: `Plan a parser for v0.2.0.`
2. jh writes `PLAN.md`:

```markdown
# PLAN

## v0.2.0

### Add plan parser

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
holds `###` features. Each feature has a `Files:` block and checkbox items.
An item is done only when its code and check pass. A version is complete when
every item under it is checked. An empty `PLAN.md` is valid. It means the
project holds no pending work, and `/jh:plan` suggests the next version.

A version heading may hold a prerelease suffix, such as `## v0.2.0-beta.1`.
Compact forms such as `-alpha`, `-alpha-2`, `-beta`, `-beta-1`, `-rc`, and
`-rc-3` are also accepted. They sort as `alpha` < `alpha-2` < `beta` <
`beta-1` < `rc` < `rc-3`. A prerelease sorts before its final release, and
its changelog keeps the suffix, such as `docs/changelogs/v0.5.0-rc-3.md`.
Build metadata (`+build`) is not a plan version.

When you name no version range, jh suggests one and asks you to approve it
before it writes `PLAN.md`.

## Configuration

Add an optional `.jh.json` to set the changelog location:

```json
{
  "changelog": {
    "directory": "docs/changelogs",
    "filename": "v{version}.md"
  }
}
```

The defaults are `docs/changelogs` and `v{version}.md`. The directory must
stay inside the project root. The filename must be a Markdown name with one
`{version}` placeholder. A legacy `jh-<version>.md` file is still read, but
`/jh:check` tells you to rename it.

## Troubleshooting

| Problem | Cause | Fix |
| --- | --- | --- |
| No `PLAN.md` | The project has no plan. | Run `/jh:plan` and approve the range. |
| A second `*plan.md` | Two plan files exist. | Merge into `PLAN.md`; delete the other. |
| A failed check | A quality-gate command failed. | Fix the cause and run `/jh:check` again. |

## Development

Read [`AGENTS.md`](AGENTS.md) for build commands, test commands, and the plan
policy. Run `make build`, `make lint`, and `make test` before a change.

`make test_mcp` runs an end-to-end test. A text-in/text-out client sends
JSON-RPC frames to the MCP server and reads the `jh` prompt. No LLM session
runs in the test.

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
