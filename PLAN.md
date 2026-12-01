# PLAN

## v0.4.0

### Tighten the protocol defaults

Files:
- edit `SKILL.md`
- edit `README.md`
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- edit `scripts/test-connection.ts`

- [ ] State that a prompt with plan details plans first and asks before `/jh:impl`.
- [ ] Limit one `/jh:impl` call to one version unless the user asks for more.
- [ ] Make the `plan` tool `next_action` ask the user to approve `/jh:impl`.
- [ ] Test that a no-argument selection uses one version only.
- [ ] Assert the approval guidance in the MCP integration test.

### Check changelog dates

Files:
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- edit `SKILL.md`
- edit `README.md`

- [ ] Read `Date: _YYYY-MM-DD_` from each changelog of a completed version.
- [ ] Warn when the date is missing, malformed, impossible, or later than today.
- [ ] Add an optional `today` argument to `changelogWarnings`.
- [ ] Test a valid date and each warning case.
- [ ] Document the date check in `/jh:check` and the README.

### Report release tags in the version summary

Files:
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- edit `SKILL.md`
- edit `README.md`

- [ ] Read local git tags, and return no tags outside a git repository.
- [ ] Add `git_tags`, `package_tag`, and `latest_tag` to `VersionSummary`.
- [ ] Match a tag to a version with or without the `v` prefix.
- [ ] Test a tagged repository, an untagged repository, and a non-repository directory.
- [ ] Document the tag fields in `/jh:version` and the README.

### Release 0.4.0

Files:
- edit `package.json`
- edit `src/index.ts`
- edit `SKILL.md`
- edit `dist/index.js`
- edit `dist/index.d.ts`

- [ ] Set version 0.4.0 in the manifest, the server, and the skill.
- [ ] Rebuild the bundle and the declaration file.
- [ ] Run `make test` with the complete version.

## v0.5.0

### Configure changelog naming and location

Files:
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- edit `scripts/test-connection.ts`
- edit `SKILL.md`
- edit `AGENTS.md`
- move `docs/changelogs/jh-0.1.0.md` -> `docs/changelogs/v0.1.0.md`
- move `docs/changelogs/jh-0.2.0.md` -> `docs/changelogs/v0.2.0.md`
- move `docs/changelogs/jh-0.2.1.md` -> `docs/changelogs/v0.2.1.md`
- move `docs/changelogs/jh-0.3.0.md` -> `docs/changelogs/v0.3.0.md`
- move `docs/changelogs/jh-0.4.0.md` -> `docs/changelogs/v0.4.0.md`
- edit `docs/changelogs/index.md`

- [ ] Read `changelog.directory` and `changelog.filename` from `.jh.json`.
- [ ] Default to `docs/changelogs` and `v{version}.md`.
- [ ] Reject a template without one `{version}` or a non-Markdown name.
- [ ] Reject a changelog path outside the workspace root.
- [ ] Use the configured path in `clear`, `auditPlan`, `suggestVersionRange`, and `versionSummary`.
- [ ] Keep a legacy `jh-<version>.md` usable, and warn to rename it.
- [ ] Build the index from the configured file names.
- [ ] Test the default name, a custom directory, a custom filename, and an invalid config.
- [ ] Test a legacy changelog name.
- [ ] Rename each `jh-<version>.md` changelog, then update the index links.
- [ ] Document the config and the default name in `SKILL.md` and `AGENTS.md`.

### Accept compact prerelease suffixes

Files:
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- edit `scripts/test-connection.ts`
- edit `SKILL.md`
- edit `README.md`

- [ ] Accept `-beta`, `-alpha`, `-rc`, `-beta-1`, `-alpha-2`, and `-rc-3`.
- [ ] Order the forms as `alpha` < `alpha-2` < `beta` < `beta-1` < `rc` < `rc-3`.
- [ ] Use the suffix unchanged in a file name such as `v0.5.0-rc-3.md`.
- [ ] Test parsing, ordering, range bounds, clear paths, and the summary.
- [ ] Document the accepted forms in `SKILL.md` and `README.md`.

### Rewrite the README for end users

Files:
- edit `README.md`
- edit `SKILL.md`
- edit `AGENTS.md`

- [ ] Lead with what jh does and the problem that it solves.
- [ ] Add a five-minute quick start for five common harnesses.
- [ ] Show a worked example from a feature request to a cleared changelog.
- [ ] Add a command reference table with each command argument.
- [ ] Document `.jh.json` and the default `docs/changelogs/v<version>.md`.
- [ ] Add troubleshooting for a missing plan, a second plan file, and a failed check.
- [ ] Keep the development section short and link to `AGENTS.md`.
- [ ] Update the changelog path and command names in `AGENTS.md` and `SKILL.md`.

### Release 0.5.0

Files:
- edit `package.json`
- edit `src/index.ts`
- edit `SKILL.md`
- edit `dist/index.js`
- edit `dist/index.d.ts`

- [ ] Set version 0.5.0 in the manifest, the server, and the skill.
- [ ] Rebuild the bundle and the declaration file.
- [ ] Run `make test` with the complete version.
