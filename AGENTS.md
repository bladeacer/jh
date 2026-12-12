# AGENTS.md

This file gives agents the rules for work in the jh repository. Use it with
`SKILL.md`, the protocol specification, and `README.md`, the user-facing
documentation.

When sources conflict, use `SKILL.md` for protocol mechanics. Use `README.md`
for user-facing claims.

## Project Overview

jh is a planning skill for AI coding agents. It keeps one versioned `PLAN.md`
per project, records the files that each feature changes, and tracks each
change as a checkbox. It implements planned work, checks the code, and clears
a completed version into a changelog.

The main deliverables are one protocol specification (`SKILL.md`) and one MCP
server (`src/index.ts`). The server holds the complete implementation in one
file. `dist/index.js` is the tracked bundle.

The `playground/` folder compares plans that a model writes with and without
jh. It runs four variants over two lccst subprojects and keeps every output
`PLAN.md` for manual comparison. The playground does not score a plan.

Use the canonical command names `/jh:plan`, `/jh:impl`, `/jh:check`,
`/jh:clear`, and `/jh:version`. The MCP tools use the same names without the
`/jh:` prefix. Changelogs use `docs/changelogs/v<version>.md` by default. An
optional `.jh.toml` sets the changelog paths and the component scopes for
commit messages.

## Documentation Style

Write documentation with the vendored `skills/simple-english/SKILL.md` rules.
Use Simplified Technical English and British English.

### Language Rules

- Use short sentences and active voice.
- Use one term for one concept through a document.
- Use `must` for a requirement. Do not use `should` for an optional rule.
- Put a condition before its command.
- Use clear subjects. Replace an unclear `it` or `this` with a named object.
- Use British spellings, such as `behaviour`, `licence`, and `normalised`.
- Keep code, identifiers, commands, paths, and quoted errors unchanged.
- Use ASCII characters in prose, apart from the project name. Do not use
  emojis or em-dashes.
- Limit text lines to 100 characters. Limit code-block lines to 120 characters.

## Canonical Commands

Use Makefile targets and package scripts. Do not compose a raw command when a
project command exists.

```bash
make build          # Bundle src/index.ts -> dist/index.js.
make typecheck      # Check the TypeScript types.
make lint           # Alias for: make typecheck.
make test           # Run unit, benchmark setup, and MCP integration tests.
make test_unit      # Run plan parser, impl, clear, and tooling tests.
make test_mcp       # Build, then run the MCP integration test.
make test_bench_setup # Check the benchmark setup without a model run.
make test_planning_section # Test the shared section sync.
make sync_planning_section # Sync the shared section into AGENTS.md files.
make benchmark-free # Pick a model, then run the full benchmark.
make bench-list     # List the agentic models that the picker offers.
make bench-model    # Check that the harness offers the pinned model.
make benchmark-dryrun # Build MCPs & verify connectivity (no agent session).
make bench-report   # Collect plans & write the report.
make bench-update   # Regenerate the README benchmark table.
make bench-cleanup  # Remove the workspace of a run.
make tag            # Create and push the release tag.
make clean          # Remove dist/.
```

Use `pnpm run bump <major.minor.patch>` to sync the version across
`package.json`, `src/index.ts`, and `SKILL.md`. Build `dist/` after a source
change. CI fails when `dist/` does not match `src/`.

`make test_mcp` runs the end-to-end test. A text-in/text-out client sends
JSON-RPC frames to the MCP server and reads its reply frames. The test also
reads the `jh` prompt text. No LLM session runs in the test.

## Plan Policy

jh uses its own protocol.

- Keep one `PLAN.md` in the project root. Do not create a second `*plan.md`.
- Plan before code. A feature names the files to create, edit, delete, or
  move, and the items that complete it.
- Implement only the planned items. Put a new request in a later version.
- Mark an item done only when its code and check pass.
- When a version is complete, run `/jh:clear`. It writes
  `docs/changelogs/v<version>.md`, updates the index, and removes the version
  from `PLAN.md`.
- Do not keep a completed version in `PLAN.md`. `/jh:clear` also removes the
  context block above the first version heading.

jh reads `changelog.directory` and `changelog.filename` from `.jh.toml`. The
defaults are `docs/changelogs` and `v{version}.md`. The `[commit]` table holds
the component scopes. A legacy `jh-<version>.md` file stays usable, but
`/jh:check` warns to rename it.

A small change can use the commands directly. For a multi-version change,
write the plan first.

## Planning and verification skills

Use `../jh/SKILL.md` for planning, implementation, version suggestions, and
commit message suggestions. Use `../lccst/SKILL.md` for verification and commit
clustering. Read these paths directly when no skill is installed in the host.
A harness-installed skill or MCP server takes priority over the local files.
After a user prompt that changes code, show `### <commit message>` for every
commit. One commit needs one heading. Several commits need one heading each,
with one staging-and-commit line per commit, chained in order. Use the VCS
that the project uses.

## Structural Invariants

- **Single responsibility.** `src/index.ts` holds the whole server, as
  `SKILL.md` states. Do not split it into modules without a demonstrated
  need.
- **Plan file fidelity.** The parser, the skill, and the tests use the same
  format: version headings, feature headings, `Files:` blocks, and checkbox
  items. A feature heading starts with a conventional-commit type and an
  optional scope, because it supplies the commit subject at `/jh:clear`.
- **One reply envelope.** Every MCP tool returns `success`, `step`, `payload`,
  and `next_action`. An error uses `success: false` and `payload.error`.
- **No hidden state.** The plan file is the state. Do not add a state
  directory, a database, or a cache.
- **Strict checks.** A failed command stays a failure. Do not report a skip as
  a pass.

## Deliverables

Must-have items block a merge:

- A unit test for each functional change. `make test` must pass.
- A docstring on each public export. Describe the public behaviour and the
  inputs.
- A changelog entry in `docs/changelogs/` for a user-facing change.

Nice-to-have items:

- API documentation in `docs/`.
- A note in `README.md` for a new argument or command.

## Version Policy

Major version: a breaking change to the plan format or the command protocol.
Minor version: a new feature or an additive change.
Patch version: a bug fix or a correction.

## One Commit At A Time

Make one commit for one isolated change. Use a conventional commit message,
such as `feat: add plan version range suggestion`. Do not mix a refactor with
a behaviour change.
