# Syncing the planning section

The shared text lives in
[`planning-and-verification-skills.md`](planning-and-verification-skills.md).
The sync script copies only that section into the `AGENTS.md` of selected
projects. It never edits another section or another file.

## Run the sync

Run these commands from the jh repository root:

```bash
make sync_planning_section
python3 scripts/sync-planning-section.py --check
```

The first command writes the section. `--check` only reports drift and writes
nothing. A write run prints `updated`, `unchanged`, or `skipped`. A check run
prints `drift`, `unchanged`, or `skipped`.

The default projects are jh, `../lccst`, `../adacovex`, and `../Ada_CRDT`.
Each project must sit beside jh on disk. A project whose `AGENTS.md` has no
`## Planning and verification skills` heading is skipped.

## Choose other projects

Use `--projects` with paths relative to the jh repository root:

```bash
python3 scripts/sync-planning-section.py --projects . ../my-project
python3 scripts/sync-planning-section.py --projects . ../my-project --check
```

Add a project to `DEFAULT_PROJECTS` at the top of
`scripts/sync-planning-section.py` when it should be part of every run. Pass
`--projects` when the list should change for one run only.

## Change the shared text

Edit `docs/planning-and-verification-skills.md` and keep the level-two heading
and the text below it. Then run `--check` to see which projects will change,
and run the sync to write them. Do not edit the section in each `AGENTS.md` by
hand; the script overwrites that section from the canonical file.

## What the script changes

The script finds the named level-two heading and replaces its text up to the
next level-two heading. It leaves earlier content, later sections, other
files, and line endings untouched. `scripts/test-planning-section.py` checks
this behaviour with temporary projects, so no repository file is changed by
the tests. Run `make test_planning_section` to check the script.
