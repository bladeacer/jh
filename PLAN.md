# PLAN

## v0.7.2

### fix(tests): Skip lccst mapping tests without a sibling checkout

Files:
- edit `scripts/test-plan.ts`

Check: make test_unit

- [x] Read the sibling `../lccst/SKILL.md` only when that file exists.
- [x] Report a missing sibling skill as a skip, not as a pass.
- [x] Run both mapping drift tests when the sibling skill is present.
- [x] Add a unit test for the missing-file path.
- [x] Reproduce the CI failure without a sibling checkout and confirm the fix.

## v0.8.0

### feat(benchmark): Compare plans with and without jh

Files:
- edit `Makefile`
- edit `package.json`
- create `playground/README.md`
- create `playground/agent-prompt.md`
- create `playground/benchmarks/run_benchmark.py`
- create `scripts/test-benchmark-setup.ts`
- edit `README.md`
- edit `AGENTS.md`
- edit `../lccst/Makefile`
- edit `../lccst/playground/agent-prompt.md`
- edit `../lccst/playground/guide.md`
- edit `../lccst/playground/README.md`
- edit `../lccst/playground/benchmarks/run_benchmark.py`
- edit `../lccst/scripts/test-bench-run.py`
- edit `../lccst/README.md`

Check: make test

- [ ] Adapt the lccst clean-room benchmark runner to jh.
- [ ] Ask the model to write a plan for an lccst subproject change, with and
  without jh.
- [ ] Keep each output `PLAN.md` for manual comparison. Do not score the plan.
- [ ] Explain that plans differ per model and that enough runs show scoped,
  readable plans from jh.
- [ ] Add plain, jh, lccst, and jh + lccst variants to the lccst benchmarks.
- [ ] Drop the react timer project from the lccst benchmark set.
- [ ] Run two subprojects across four variants for eight sessions.
- [ ] Test the new run matrix and update the benchmark documentation.
