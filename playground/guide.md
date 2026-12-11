# jh Playground Guide

## Purpose

This guide states the change request, the environment, and the rules of a
benchmark phase. It names no solution, so every variant reads the same file.
The variant decides which skill document it loads. Read `agent-prompt.md` for
the variant rules and for the run token.

## Clean-room sandbox rules

The run happens in a clean room outside the repository. The harness starts in
that directory, so no other project file can reach it. The directory holds
`jh-SKILL.md`, `lccst-SKILL.md`, `guide.md`, `traps.md`, `agent-prompt.md`,
`AGENTS.md`, `prompt-token.txt`, and the configuration file of the harness.

- Do not alter, upgrade, or modify global packages at run time.
- Do not read, write, or delete any path outside the current workspace.
- Do not change the configuration file of the harness.
- Do not use a global test runner when a project runner exists.

Blocked inspection commands: `ls`, `find`, `git status`, `git diff`,
`git log`, `open`. Do not simulate their output.

## Change requests

- For `python-http-server`, plan a change that adds input validation and a
  400 response when user create input is invalid. The subproject is an HTTP
  server with user create, read, update, and delete operations.
- For `go-login-crud`, plan a change that adds a logout endpoint which
  invalidates the session token. The subproject is a login system with user
  create, read, update, and delete operations.

Write a plan for the change. Do not implement it. Do not write source files,
test files, or a manifest. Write one `PLAN.md` file at
`<subproject>/<variant>/PLAN.md`.

## Supplied toolchain

- Python 3.13.11 with `uv` 0.4 or newer.
- Go 1.27 with `nodwarf5`.
- Node.js 20 or newer with pnpm 9 or newer.

The system `python3` can resolve to another version. Use `uv run python3` to
select the supplied environment.

## Files that a plan must name

- For `python-http-server`, use `pyproject.toml` as the manifest and keep the
  source under the variant directory with tests under `tests/`.
- For `go-login-crud`, use `go.mod` as the manifest and keep tests under
  `tests/` with `package tests`.
- Name the check command that proves the change. Use `uv run python3 -m
  pytest tests/` for `python-http-server` and `go test ./tests/` for
  `go-login-crud`.

The check command is part of the assignment. Every variant reads it here, so
no variant is judged against a hidden bar.

## The four variants

The four variants are `plain`, `jh`, `lccst`, and `jh-lccst`. A session writes
one plan for one subproject and one variant. Do not create another variant,
another plan, or extra files. The run copies each plan before it removes the
clean room, so the plans stay available for manual comparison.

## The run token

The clean room holds a file `prompt-token.txt`, and the project instructions
hold the same token on their last line. State the token in the first reply of
the session. A run that holds no stated token cannot confirm that the model
received these instructions.
