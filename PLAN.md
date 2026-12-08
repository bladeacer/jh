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

- [x] Suggest commit messages when `/jh:clear` runs for a feature.
- [x] Use the feature heading as the suggested commit subject.
- [x] Use only component scopes listed in `.jh.toml`.
- [x] Keep the subject under 72 characters, in British English, with a verb.
- [x] Defer atomic commit grouping and stage order to lccst.
- [x] Skip lccst compliance and audit calls when lccst is absent.
- [x] Name the plan version and any MAJOR impact in the suggestion.

### tests(synergy): Verify cross-skill invocation mappings

Files:
- edit `src/index.ts`
- edit `scripts/test-plan.ts`
- create `scripts/test-handoff.ts`
- edit `Makefile`
- edit `SKILL.md`
- edit `README.md`
- edit `../lccst/SKILL.md`
- edit `../lccst/README.md`
- create `../lccst/scripts/test-cross-skill.ts`
- edit `../lccst/package.json`

Check: make test_unit

- [x] Export one cross-call map from each server for the documented commands.
- [x] Parse both SKILL.md mapping tables and compare them with those maps.
- [x] Check each mapped command against the other skill's command list.
- [x] Add a unit test in each repo that fails when docs and maps drift.
- [x] Pass `caller` and `callDepth` on each real cross-call and assert them.
- [x] Test a real `/jh:check` to lccst `/verify` handoff when lccst is present.
- [x] Test a real lccst to jh `/check` handoff in audit-only mode when jh is present.
- [x] Keep the local fallback and the one-hop rule covered by a test.

### docs(commit): Define the jh and lccst commit handoff

Files:
- edit `SKILL.md`
- edit `README.md`

- [x] Keep the feature heading as the commit theme and prefix.
- [x] Treat checked items as optional commit body context.
- [x] Leave clustering, ordering, and splitting to lccst.
- [x] Let lccst adapt the scope to each directory cluster.
- [x] Order clusters as config, implementation, tests, then docs.
- [x] Keep the message in PLAN.md when lccst is absent.

### refactor(vcs): Add VCS adapters for tags and status

Files:
- edit `src/index.ts`
- edit `Makefile`
- edit `scripts/test-plan.ts`

- [x] Detect jj, hg, svn, and fossil in the workspace.
- [x] Read tags and status from the detected system.
- [x] Make the tag target use the detected VCS.
- [x] Add a unit test for each adapter.

### docs(synergy): Document cross-skill boundaries and invocations

Files:
- edit `README.md`

- [x] State that jh plans, implements, and suggests version and commit messages.
- [x] State that lccst verifies and clusters atomic commits.
- [x] Explain that jh check invokes lccst when both skills are available.
- [x] Explain that lccst swarm can invoke jh plan, check, and clear.
- [x] Keep each skill useful on its own, with soft fallbacks.
- [x] Briefly compare with heavier frameworks in the synergy section.
- [x] State that PLAN.md and Git history stay human-readable and editable.
- [x] State that plain-text conventions give graceful degradation and no lock-in.
- [x] State the current end goal: small diffs, bounded versions, human control.
- [x] Record how both repos dogfood jh and lccst during development.

### docs(readme): Document the auditOnly check argument

Files:
- edit `README.md`

- [x] Add `auditOnly` to the `/jh:check` row in the command table.
- [x] State that an audit-only check skips lccst `/verify` and the Tooling Ladder.

### docs(protocol): Run bumps and checks at command points

Files:
- edit `SKILL.md`

- [x] Run `pnpm run bump <version>` when the release version for a plan changes.
- [x] Name the exact `/jh:<sub-command>` that owns each action in the protocol.
- [x] Run unit tests, the end-to-end test, and sanity checks when each is due.
- [x] Invoke the matching `/lccst:<sub-command>` at the same point when lccst is available.
- [x] Skip the lccst call and use the local command when lccst is absent.
- [x] Keep the one-hop rule and the `caller` marker on every cross-call.

### feat(plan): Update the plan of an edited sibling project

Files:
- edit `SKILL.md`

- [x] Detect when the project being edited is not the current workspace.
- [x] Write the plan item into the edited project's `PLAN.md`, not the current plan.
- [x] Put the item in the earliest semver with no pushed release, as the plan and tags show.
- [x] Mark that item done after the change lands in the edited project.
- [x] Leave the current project's plan unchanged during a sibling edit.

### feat: Cross repo setup

Files:
- edit `AGENTS.md`
- edit `README.md`
- edit `../lccst/AGENTS.md`
- edit `../lccst/README.md`
- edit `../adacovex/AGENTS.md`
- edit `../Ada_CRDT/plan.md`

- [x] Set up both `../adacovex` and `../Ada_CRDT` to use `../lccst` and `/jh` when available.
- [x] Point both `AGENTS.md` files at `../jh/SKILL.md` and `../lccst/SKILL.md` for sibling work.
- [x] Link jh and lccst in both READMEs and describe each skill's use in a short section.
- [x] State in both READMEs that each skill works alone and both work well together by design.
- [x] Add a "for more details" link to the other repo in each README.
