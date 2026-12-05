# PLAN

## v0.7.1

### docs(plan): Adopt selected adacovex plan conventions

Files:
- edit `SKILL.md`
- edit `README.md`

- [x] Add a repository context block under 500 characters to the plan format.
- [x] Allow H1 and H2 fix and change groups inside a feature.
- [x] Allow a per-feature check target from the project runner.
- [x] Keep the current version, feature, and checkbox structure.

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

### docs(readme): Document the auditOnly check argument

Files:
- edit `README.md`

- [ ] Add `auditOnly` to the `/jh:check` row in the command table.
- [ ] State that an audit-only check skips lccst `/verify` and the Tooling Ladder.
