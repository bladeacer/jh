# jh Playground Benchmark Report

**Provider:** opencode
**Harness:** opencode
**Harness Version:** opencode v2.4.6
**Model:** hy4-flash-free
**Requested Model ID:** opencode/hy4-flash-free
**Agent Tag:** opencode-opencode-hy4-flash-free
**jh Skill Version:** v0.6.0
**lccst Skill Version:** v4.9.0
**Python Runtime:** 3.14.10 | **pnpm:** 12.28.0 | **Go:** 1.27.5-X:nodwarf5

> **No scoring.** This report does not score, rank, or reject a plan. Plans differ per model.
> Read the files and run enough sessions to see a pattern before you judge a skill.
> **Model not verified.** This benchmark records no runtime telemetry, so the report states the
> model that the run requested and cannot confirm which model answered.
> **Prompt token seeded.** The instructions carry the token `fcf181ac`. Without telemetry the
> report cannot confirm that the model stated it.
> **Estimated file tokens.** `tiktoken` is not installed, so the file token counts use a coarse
> estimate. Run `uv sync` in `playground/benchmarks` to measure them.
> **Toolchain drift.** python 3.14.10 (the guide declares 3.13.11). A drift changes the plans,
> so do not compare this report with a run on another machine.

## Plans collected

Every plan below is copied from the clean room before its workspace is
removed. The file column points at the copy under this report directory.

| Subproject | Variant | File | Lines | File tokens |
| --- | --- | --- | ---: | ---: |
| python-http-server | Plain | [PLAN-v0.6.0.md](plans/python-http-server-plain/PLAN-v0.6.0.md) | 34 | 232 |
| python-http-server | jh | [PLAN-v0.6.0.md](plans/python-http-server-jh/PLAN-v0.6.0.md) | 22 | 160 |
| python-http-server | lccst | [PLAN-v0.6.0.md](plans/python-http-server-lccst/PLAN-v0.6.0.md) | 39 | 298 |
| python-http-server | jh + lccst | [PLAN-v0.6.0.md](plans/python-http-server-jh-lccst/PLAN-v0.6.0.md) | 39 | 318 |
| go-login-crud | Plain | [PLAN-v0.6.0.md](plans/go-login-crud-plain/PLAN-v0.6.0.md) | 40 | 285 |
| go-login-crud | jh | [PLAN-v0.6.0.md](plans/go-login-crud-jh/PLAN-v0.6.0.md) | 28 | 180 |
| go-login-crud | lccst | [PLAN-v0.6.0.md](plans/go-login-crud-lccst/PLAN-v0.6.0.md) | 44 | 408 |
| go-login-crud | jh + lccst | [PLAN-v0.6.0.md](plans/go-login-crud-jh-lccst/PLAN-v0.6.0.md) | 36 | 226 |

8 of 8 plans were collected. The plans are kept for manual comparison only.
