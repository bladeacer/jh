# PLAN

## v0.7.0

### feat(config): Replace JSON config with TOML

Files:
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- edit `SKILL.md`
- edit `README.md`
- edit `AGENTS.md`
- create `.jh.toml`

- [ ] Read changelog settings from `.jh.toml` and drop `.jh.json` support.
- [ ] Define language-agnostic default scope names in `.jh.toml`.
- [ ] Add a TOML parser dependency and update the lockfile.
- [ ] Convert the config tests and add a malformed-file test.
- [ ] Update the protocol, README, and AGENTS.md examples.
- [ ] Add a sample `.jh.toml` in the project root.

### feat(tooling): Add a fallback for unknown languages

Files:
- edit `SKILL.md`
- edit `src/index.ts`
- edit `scripts/test-plan.ts`

- [ ] Describe a manifest and lockfile fallback for unknown languages.
- [ ] Resolve a command from a lockfile when no runner or manifest matches.
- [ ] Test the fallback with a manifest outside the known list.

### docs(protocol): Make version and tag checks VCS neutral

Files:
- edit `SKILL.md`
- edit `README.md`

- [ ] Replace Git-only wording with VCS-neutral wording.
- [ ] Name jj, Mercurial, Subversion, and Fossil as supported systems.

### feat(check): Delegate the quality gate to lccst

Files:
- edit `SKILL.md`
- edit `src/index.ts`
- edit `scripts/test-plan.ts`

- [ ] Keep normal `/jh:check` as the plan audit plus lccst `/verify`.
- [ ] Add `auditOnly: true` for a plan-only check with no Tooling Ladder.
- [ ] Never re-invoke `/verify` from an audit-only check.
- [ ] Run the built-in gate when lccst is absent.
- [ ] Test delegated, audit-only, and local gate paths.

### docs(integration): Map cross-command calls to lccst

Files:
- edit `SKILL.md`
- edit `README.md`

- [ ] Let `/jh:plan` ask lccst for `/init` and `/tooling` context.
- [ ] Let `/jh:impl` ask lccst for `/tooling` commands.
- [ ] Keep `/jh:check` delegated to lccst `/verify`.
- [ ] Let `/jh:clear` ask lccst `/compliance` and `/audit`.
- [ ] Report both tool versions in `/jh:version` without a cross-call.
- [ ] Fall back to reading Makefile, justfile, and package.json when lccst is absent.
- [ ] Pass a caller marker or call-depth flag in MCP mode.
- [ ] Use one-hop calls and never call a command that calls back.

## v0.7.1

### docs(plan): Adopt selected adacovex plan conventions

Files:
- edit `SKILL.md`
- edit `README.md`

- [ ] Add a repository context block under 500 characters to the plan format.
- [ ] Allow H1 and H2 fix and change groups inside a feature.
- [ ] Allow a per-feature check target from the project runner.
- [ ] Keep the current version, feature, and checkbox structure.

### docs(protocol): Suggest commit messages at clear

Files:
- edit `SKILL.md`
- edit `README.md`

- [ ] Suggest commit messages when `/jh:clear` runs for a feature.
- [ ] Use the feature heading as the suggested commit subject.
- [ ] Use only component scopes listed in `.jh.toml`.
- [ ] Keep the subject under 72 characters, in British English, with a verb.
- [ ] Defer atomic commit grouping and stage order to lccst.
- [ ] Skip lccst compliance and audit calls when lccst is absent.
- [ ] Name the plan version and any MAJOR impact in the suggestion.

### docs(commit): Define the jh and lccst commit handoff

Files:
- edit `SKILL.md`
- edit `README.md`

- [ ] Keep the feature heading as the commit theme and prefix.
- [ ] Treat checked items as optional commit body context.
- [ ] Leave clustering, ordering, and splitting to lccst.
- [ ] Let lccst adapt the scope to each directory cluster.
- [ ] Order clusters as config, implementation, tests, then docs.
- [ ] Keep the message in PLAN.md when lccst is absent.

### refactor(vcs): Add VCS adapters for tags and status

Files:
- edit `src/index.ts`
- edit `Makefile`
- edit `scripts/test-plan.ts`

- [ ] Detect jj, hg, svn, and fossil in the workspace.
- [ ] Read tags and status from the detected system.
- [ ] Make the tag target use the detected VCS.
- [ ] Add a unit test for each adapter.

### docs(synergy): Document cross-skill boundaries and invocations

Files:
- edit `README.md`

- [ ] State that jh plans, implements, and suggests version and commit messages.
- [ ] State that lccst verifies and clusters atomic commits.
- [ ] Explain that jh check invokes lccst when both skills are available.
- [ ] Explain that lccst swarm can invoke jh plan, check, and clear.
- [ ] Keep each skill useful on its own, with soft fallbacks.
- [ ] Briefly compare with heavier frameworks in the synergy section.
- [ ] State that PLAN.md and Git history stay human-readable and editable.
- [ ] State that plain-text conventions give graceful degradation and no lock-in.
- [ ] State the day-100 goal: small diffs, bounded versions, human control.
- [ ] Record how both repos dogfood jh and lccst during development.
