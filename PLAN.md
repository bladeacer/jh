# PLAN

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

- [x] Read `changelog.directory` and `changelog.filename` from `.jh.json`.
- [x] Default to `docs/changelogs` and `v{version}.md`.
- [x] Reject a template without one `{version}` or a non-Markdown name.
- [x] Reject a changelog path outside the workspace root.
- [x] Use the configured path in `clear`, `auditPlan`, `suggestVersionRange`, and `versionSummary`.
- [x] Keep a legacy `jh-<version>.md` usable, and warn to rename it.
- [x] Build the index from the configured file names.
- [x] Test the default name, a custom directory, a custom filename, and an invalid config.
- [x] Test a legacy changelog name.
- [x] Rename each `jh-<version>.md` changelog, then update the index links.
- [x] Document the config and the default name in `SKILL.md` and `AGENTS.md`.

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
