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
- [ ] State the current end goal: small diffs, bounded versions, human control.
- [ ] Record how both repos dogfood jh and lccst during development.

### docs(readme): Document the auditOnly check argument

Files:
- edit `README.md`

- [ ] Add `auditOnly` to the `/jh:check` row in the command table.
- [ ] State that an audit-only check skips lccst `/verify` and the Tooling Ladder.

### docs(protocol): Run bumps and checks at command points

Files:
- edit `SKILL.md`

- [ ] Run `pnpm run bump <version>` when the release version for a plan changes.
- [ ] Name the exact `/jh:<sub-command>` that owns each action in the protocol.
- [ ] Run unit tests, the end-to-end test, and sanity checks when each is due.
- [ ] Invoke the matching `/lccst:<sub-command>` at the same point when lccst is available.
- [ ] Skip the lccst call and use the local command when lccst is absent.
- [ ] Keep the one-hop rule and the `caller` marker on every cross-call.

### feat(plan): Update the plan of an edited sibling project

Files:
- edit `SKILL.md`

- [ ] Detect when the project being edited is not the current workspace.
- [ ] Write the plan item into the edited project's `PLAN.md`, not the current plan.
- [ ] Put the item in the earliest semver with no pushed release, as the plan and tags show.
- [ ] Mark that item done after the change lands in the edited project.
- [ ] Leave the current project's plan unchanged during a sibling edit.

### feat: Cross repo setup

Files:
- edit `AGENTS.md`
- edit `README.md`
- edit `../lccst/AGENTS.md`
- edit `../lccst/README.md`
- edit `../adacovex/AGENTS.md`
- edit `../Ada_CRDT/plan.md`

- [ ] Set up both `../adacovex` and `../Ada_CRDT` to use `../lccst` and `/jh` when available.
- [ ] Point both `AGENTS.md` files at `../jh/SKILL.md` and `../lccst/SKILL.md` for sibling work.
- [ ] Link jh and lccst in both READMEs and describe each skill's use in a short section.
- [ ] State in both READMEs that each skill works alone and both work well together by design.
- [ ] Add a "for more details" link to the other repo in each README.
