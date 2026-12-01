### jh 0.1.0

Date: _2026-12-01_

The first release: one versioned plan file, four commands, and an optional MCP
server. The skill plans before it writes code, implements only planned work,
checks the result, and clears a finished version into a changelog.

## New Features

### Versioned Plan File

`PLAN.md` is the whole plan. One file holds every planned version. A version
heading (`## v0.2.0`) holds feature headings (`### Add parser`), and each
feature holds a `Files:` block and checkbox items. The `Files:` block names
each file to create, edit, delete, or move before the first edit. The server
refuses a second `*plan.md` file.

### Four Commands

- `/jh:plan`: Create or update the plan. The command reads the codebase,
  groups related features, and spreads them across the version range.
- `/jh:impl`: Implement the pending features of one version, one named
  feature, or named items. The reply lists the files and the pending items.
  The command marks a feature or an item complete after the change.
- `/jh:check`: Audit the plan, then run format, lint, test, and build through
  the Tooling Ladder. It reports completed versions without a changelog and a
  package version that is ahead of the plan.
- `/jh:clear`: Write the changelog of a completed version and remove the
  version from `PLAN.md`. The command refuses a version with an unchecked
  item.

### Version Range Suggestion

When the user names a version range, jh uses it. When the user names no range,
the `plan` tool returns a `suggested_range` and sets
`requires_confirmation`. The skill asks the user to approve the range before
it writes `PLAN.md`.

### Automatic Invocation

The skill starts `/jh:plan` when the user asks for a plan. It starts
`/jh:impl` when an edit implements a plan item. It runs `/jh:check` when the
implementation ends. It runs `/jh:clear` when every item of a version is
checked.

### MCP Server

`src/index.ts` (built to `dist/index.js`) exposes the `plan`, `impl`, `check`,
and `clear` tools over Model Context Protocol. Every reply uses one envelope
with `success`, `step`, `payload`, and `next_action`. The server also
registers the `jh` prompt, which returns `SKILL.md` for Bare Skill Mode. Set
`JH_WORKSPACE` to override the workspace root.

### Changelog Clearing

`/jh:clear` writes `docs/changelogs/jh-<version>.md` from the checked
features, updates `docs/changelogs/index.md`, and removes the version section
from `PLAN.md`. An existing changelog is kept unchanged.

## Consistency

### Vendored Simple English Skill

`skills/simple-english/` is a vendored copy of the Simple English agent skill
from [AminBlg/SimpleEnglish](https://github.com/AminBlg/SimpleEnglish). The
jh documentation follows its rules. `CREDITS.md` records the upstream project
and licence.

### lccst-Derived Project Layout

The project adopts the layout, MCP reply envelope, Tooling Ladder, Makefile,
release workflow, and versioned changelog structure of
[bladeacer/lccst](https://github.com/bladeacer/lccst). jh vendors no lccst code
beyond the shared structural patterns.

### Tests and Release Tooling

`scripts/test-plan.ts` covers the parser, feature selection, checkbox
marking, clear gating, audit, version range, and command resolution.
`scripts/test-connection.ts` performs a real MCP handshake, checks the tool
and prompt list, and calls the tools. The CI workflow checks the types, builds
the bundle, runs both test files, and verifies that `dist/` matches `src/`.
The release workflow publishes the bundle on a version tag.

## Version

This release is version 0.1.0.

## Version Policy

This is the first release. It sets the plan format and the command protocol.
A later breaking change to either increments the major version.
