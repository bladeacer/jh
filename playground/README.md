# jh Playground

Clean-room evaluation harness for jh. It asks a model to write a plan for an
lccst subproject change, with and without jh. The run keeps every output
`PLAN.md` for manual comparison. It does not score a plan.

## Vocabulary

- A **workspace** is a directory named `<provider>-<harness>-<model>`.
- A **subproject** is `python-http-server` or `go-login-crud`.
- An **agent tag** is the workspace directory name.
- A **variant** is `plain`, `jh`, `lccst`, or `jh-lccst`.

## Subprojects and change requests

### Python HTTP Server

Add input validation and a 400 response for invalid user create input. The
subproject is an HTTP server with user create, read, update, and delete
operations.

### Go Login CRUD

Add a logout endpoint that invalidates the session token. The subproject is a
login system with user create, read, update, and delete operations.

## Environment

| Tool | Minimum version | Use |
| --- | --- | --- |
| Node.js | 20 | jh server and harnesses |
| pnpm | 9 | Node dependencies |
| TypeScript | 5.4 | jh source |
| Python | 3.10 | Evaluation script |
| Go | 1.21 | Go project |
| `uv` | 0.4 | Python dependencies |

## Setup

The evaluation environment holds `tiktoken`, which the scanner uses to count
the tokens of a file. The scanner starts it through `uv` when the current
interpreter holds no encoder.

```bash
cd playground/benchmarks
uv sync
cd ../..
```

## Running the evaluation

```bash
make benchmark-free     # Pick a model, then run the full benchmark.
make bench-list         # List the agentic models that the picker offers.
make bench-model        # Check that the harness offers the pinned model.
make benchmark-dryrun   # Build MCPs & verify connectivity (no agent session).
make bench-report       # Collect plans & write the report.
make bench-update       # Regenerate the README benchmark table.
make bench-cleanup      # Remove the workspace of a run.
```

The scanner accepts an explicit run when no picker is wanted:

```bash
python3 playground/benchmarks/run_benchmark.py <agent-tag> \
    [--model-id <provider/model>] [--workspace <dir>]
```

The report is written to:

```text
playground/benchmarks/<agent-tag>/benchmark-report-v<jh-version>.md
```

Every plan is copied to `playground/benchmarks/<agent-tag>/plans/` before the
clean room is removed. The run keeps the copy, so a reader can compare the
plan of each variant by hand.

## Choosing a model

`make benchmark-free` asks for a harness and a model in a fuzzy search. Type
part of a model name and press Enter on the row that the search leaves. Every
row names the harness and the model, so a search matches a harness name too.
`fzf` provides the search. Without `fzf`, the picker asks for a filter and a
number instead. `make bench-list` prints the same list and needs no terminal.

The picker offers a model only when it can do the work:

- A model can do the work when the registry states that it calls tools, that
  it reads text, and that it writes text. A model that generates images,
  audio, or video, and a moderation model, are left out.
- A model is a router when its identifier ends in `openrouter/auto`,
  `openrouter/free`, or `kilo-auto/`. A router chooses another model for each
  request, so a report would name a model that never ran.
- A family that its author rejects for agentic work is left out. The LFM
  family of Liquid AI is the only such family today.
- A model is free when its identifier ends in `-free`, `:free`, or `/free`, or
  when the registry states no charge for it.

The registry at `https://models.dev/api.json` states a price for up to eight
kinds of token, and it can hold a price for a long context, so the picker
reads every number that the registry states. A price that the registry does
not state is not a price of zero, so such a model is left out. The registry
decides by provider, because one model name can be free at one provider and
paid at another. The picker reads the registry only when it offers the
models, and it waits at most ten seconds. Without the registry, the picker
falls back to the model name and to the lists above.

Set `BENCH_ALL_MODELS=1` to offer every model that can do the work. Set
`BENCH_PICK=0` and pass `HARNESS`, `PROVIDER`, `MODEL_NAME`, and
`BENCH_MODEL_ID` to choose a model without the picker. The picker keeps every
list in `scripts/benchmark-picker.ts`, so a new family or a new router is one
line in that file.

The picker needs a terminal, because the run that follows costs model tokens.
Set `BENCH_ALLOW_PIPE=1` to let a script choose a model without a terminal.

## The four variants

Every subproject has one session per variant. A session reads `guide.md` and
the assignment. The variant decides which documents it loads:

| Variant | Documents | What it writes |
| --- | --- | --- |
| `plain` | `agent-prompt-plain.md` and `guide.md` | A plan in its own format |
| `jh` | `agent-prompt.md`, `guide.md`, `jh-SKILL.md` | A plan in the jh plan format |
| `lccst` | `agent-prompt.md`, `guide.md`, `lccst-SKILL.md` | A plan in its own format |
| `jh-lccst` | Both skills and `traps.md` | A plan in the jh plan format |

All four variants write to `<subproject>/<variant>/PLAN.md`. The run seeds the
plain assignment and the neutral guide first, and launches both plain sessions
before it seeds any skill document. A plain session therefore sees no skill
file, no traps file, no skill name in the harness config, and no variant name
in its task. It receives only the change request, so the report shows how the
model and provider write a plan on their own.

The clean room never holds this README, because this file states the method of
the study. `make test_bench_setup` checks that the plain documents hold no
skill name and that the seeded set holds no scoring terms.

## Why the study does not score a plan

Plans differ per model. A short plan may be right for one model and unclear
for another. A long plan may name every file and still miss the change. One
run proves nothing about a skill. Run two subprojects over the four variants
for several sessions, then read the plans. Enough runs show scoped, readable
plans from jh. A score would hide that comparison behind a number.

The scanner therefore reports only the plan files, their line counts, and
their token counts. It writes no score, no rank, and no verdict.

## Evaluation hygiene

The model under test reads every document of the clean room. The run seeds
only `guide.md`, the two skill files, `traps.md`, and the prompt. The run
never copies this README into the clean room. The run also gives the harness
its own configuration directory and state directory, so the plugins, skills,
and last model choice of the user cannot reach the session.

The instructions carry a token. The model must state the token in its first
reply. This benchmark records no runtime telemetry, so the report states that
the token was seeded but does not claim that the model stated it.

## What a report must show

A report enters the repository with these facts:

- The harness version and the path of the command.
- The model and the full model identifier that the run requested.
- The version of each skill file in the clean room.
- One row per subproject and variant, with the path of the copied plan.
- A note for a missing plan, a missing token, an unreported harness version,
  and a toolchain that does not match the table above.

A run that fails a check stays on disk for inspection. No plan is thrown away
because it looks weak.

## The report header

| Field | Source |
| --- | --- |
| Provider | The provider of the run |
| Harness | The harness that ran the phases |
| Harness Version | `harness --version` and the path of the command |
| Model | The model name of the run |
| Requested Model ID | The full identifier that the run pinned |
| Agent Tag | The directory name of the report |
| jh Skill Version | The version in `jh-SKILL.md` |
| lccst Skill Version | The version in `lccst-SKILL.md` |
| Python, pnpm, Go | The versions on the machine |

## Testing the setup

`make test_bench_setup` checks the run matrix, the seeded documents, the
model picker, and the two scanners without starting a model. The check runs
as part of `make test`.
