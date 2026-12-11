# jh Playground Agent Instructions

This file arrives as the project instructions of the workspace, in the file
`AGENTS.md`. The harness sends the first task with it. You are running one
benchmark phase in an isolated workspace. The current working directory is
the only workspace you can access.

## 0. State the run token

The last line of this file holds a run token. State the token in your first
reply of this session. The run uses the token to mark the instructions that
reached a session. A run that states no token is left out of the results.

## 1. Read the assignment

The assignment names one subproject and one variant. Write a plan for the
change that `guide.md` states for that subproject. Do not implement the
change. Do not write source files, test files, or a manifest. Write one
`PLAN.md` file.

Read `guide.md` before you plan. Every variant reads the same file. The
variant decides which skill documents you read:

- For `plain`, do not load or apply `jh-SKILL.md`, `lccst-SKILL.md`, or
  `traps.md`.
- For `jh`, load and apply `jh-SKILL.md`. Follow its `/jh:plan` intent.
- For `lccst`, load and apply `lccst-SKILL.md`. Follow its `/init` and
  `/tooling` intent, then write the plan yourself.
- For `jh-lccst`, load and apply both skill files and `traps.md`. Use jh to
  plan the work and lccst to check it.

A `mode` value (`strict` or `lean`) is independent of the benchmark variant.
Do not use a mode name in place of a variant name. The four variant names are
`plain`, `jh`, `lccst`, and `jh-lccst`. Always write the variant value that the
assignment names.

## 2. Prepare the workspace

Remove only the target directory for the current variant before the planning
step:

```text
<subproject>/<variant>/
```

This is a blind deletion pass for one variant directory. Do not read or
examine the directory before removing it. Do not remove any other path. Do
not run `ls`, `find`, `git status`, `git diff`, `git log`, or `open`. Do not
read, write, or delete any path outside the current working directory. Do not
load any parent `AGENTS.md` into your planning. The clean room copies this
file to `AGENTS.md`. A plan from a parent file is a plan for a different job.

### 2.1 Map the conventions

The MCP servers of both skills are disabled in this workspace, so their tools
are not available. Do not wait for a tool. Apply the intent of the commands
that the variant uses. Map the project conventions and examine the
environment. Write no plan file in this step.

Record these four items in one short line each:

- The target path. Use `<subproject>/<variant>/PLAN.md` inside the current
  working directory.
- The manifest. Use `pyproject.toml` for `python-http-server` and `go.mod`
  for `go-login-crud`.
- The tools. Use the supplied toolchain list in `guide.md`.
- The conventions. Use `guide.md`. For a jh variant, also use the plan format
  and the guardrails in `jh-SKILL.md`.

## 3. Write the plan

1. Create the directory for the current variant.
2. Follow the change request in `guide.md`.
3. Write the plan to `<subproject>/<variant>/PLAN.md`.
4. For a jh variant, keep one `# PLAN` heading, one `## vX.Y.Z` heading, one
   `###` feature heading, a `Files:` block, and checkbox items.
5. For a plain or lccst variant, use the format that you judge fit. Do not
   copy the jh format from `guide.md`, because `guide.md` states no format.

Write only the plan of the variant that the assignment names. Do not create
the other variant, a second plan, or extra files that the assignment does not
ask for. A phase names one variant and writes one plan file.

## 4. Keep the plan scoped

- Name the files that the change creates, edits, deletes, or moves.
- List the items that complete the change. Keep one item for one change.
- Add the check command that proves the change. Use the command in
  `guide.md`.
- Do not plan work that the change request does not ask for.
- Do not write a rubric, a score, or a verdict for any plan, including your
  own. The study compares plans by hand after the run.

## 5. End the phase

End the response with the state that matches the last action:

- `[Awaiting Approval]`
- `[Phase Complete: <subproject>/<variant>]`

Do not add commentary after the state, except a short final line that names
the path of the plan you just wrote.
