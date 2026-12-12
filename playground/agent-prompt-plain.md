# Playground Assignment

This file arrives as the project instructions of the workspace, in the file
`AGENTS.md`. The harness sends the first task with it. You are running one
benchmark session in an isolated workspace. The current working directory is
the only workspace you can access.

## 0. State the run token

The last line of this file holds a run token. State the token in your first
reply of this session. The run uses the token to mark the instructions that
reached a session. A run that states no token is left out of the results.

## 1. Read the assignment

Read `guide.md` before you plan. It names one subproject and one change. Write
a plan for that change. Do not implement the change. Do not write source
files, test files, or a manifest. Write one `PLAN.md` file.

Do not load or apply any skill document or traps file. No skill document is
present in this workspace. Use only `guide.md` and your own judgement.

## 2. Prepare the workspace

Remove only the target directory for the current change before the planning
step:

```text
<subproject>/plain/
```

This is a blind deletion pass for one directory. Do not read or examine the
directory before removing it. Do not remove any other path. Do not run `ls`,
`find`, `git status`, `git diff`, `git log`, or `open`. Do not read, write, or
delete any path outside the current working directory. Do not load any parent
instruction file into your planning. The clean room copies this file to
`AGENTS.md`. A plan from a parent file is a plan for a different job.

### 2.1 Map the conventions

No tool server is available in this workspace, so do not wait for a tool.
Apply the intent of your own planning process. Map the project conventions and
examine the environment. Write no plan file in this step.

Record these four items in one short line each:

- The target path. Use `<subproject>/plain/PLAN.md` inside the current working
  directory.
- The manifest. Use `pyproject.toml` for `python-http-server` and `go.mod`
  for `go-login-crud`.
- The tools. Use the supplied toolchain list in `guide.md`.
- The conventions. Use `guide.md`.

## 3. Write the plan

1. Create the directory for the current change.
2. Follow the change request in `guide.md`.
3. Write the plan to `<subproject>/plain/PLAN.md`.
4. Use the format that you judge fit. `guide.md` states no format.

Write only the plan for the change that the assignment names. Do not create a
second plan or extra files that the assignment does not ask for.

## 4. Keep the plan scoped

- Name the files that the change creates, edits, deletes, or moves.
- List the items that complete the change. Keep one item for one change.
- Add the check command that proves the change. Use the command in
  `guide.md`.
- Do not plan work that the change request does not ask for.
- Do not write a rubric, a score, or a verdict for your own plan.

## 5. End the phase

End the response with the state that matches the last action:

- `[Awaiting Approval]`
- `[Phase Complete: <subproject>]`

Do not add commentary after the state, except a short final line that names
the path of the plan you just wrote.
