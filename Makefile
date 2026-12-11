.PHONY: help default build typecheck lint test test_unit test_mcp test_handoff \
	test_bench_setup benchmark-free benchmark-run bench-preclean bench-model \
	bench-config bench-report bench-cleanup benchmark-dryrun bench-list \
	tag release clean

VERSION ?= $(shell node -p "require('./package.json').version")

# Harness and model of a benchmark run.
HARNESS      ?= opencode
BENCH_PICK   ?= 1
PROVIDER     ?= opencode
MODEL_NAME   ?= hy4-flash-free
AGENT_MODEL  := $(PROVIDER)-$(HARNESS)-$(MODEL_NAME)
BENCH_DIR    := playground/benchmarks
LCCST_PLAYGROUND := ../lccst/playground

# Model identifier that the harness config pins, such as `opencode/hy4-flash-free`.
BENCH_MODEL_ID ?= $(PROVIDER)/$(MODEL_NAME)
# Configuration file of the running harness.
BENCH_CONFIG   ?= $(if $(filter opencode,$(HARNESS)),opencode.json,kilo.json)
# The clean room holds its own configuration directory for the harness. The
# global configuration directory of the user holds plugins, skills, and agents
# that change the prompt and the tool list, so the run must not read it.
BENCH_HARNESS_CONFIG ?= $(if $(filter opencode,$(HARNESS)),OPENCODE_CONFIG_DIR,$(if $(filter kilo,$(HARNESS)),KILO_CONFIG_DIR,HARNESS_CONFIG_DIR))
# A run starts a private server, so it never attaches to the background
# service of the user, which read the global configuration when it started.
BENCH_HARNESS_PRIVATE ?= $(if $(filter opencode,$(HARNESS)),--standalone,)
# A harness that restores the last model of the user would measure the wrong
# model. Kilo accepts `--model`; the OpenCode terminal reads the clean config.
BENCH_HARNESS_MODEL ?= $(if $(filter kilo,$(HARNESS)),--model $(BENCH_MODEL_ID),)
# The state directory of a harness holds the last model choice and the prompt
# history of the user, so the run points it at the clean room.
BENCH_HARNESS_STATE ?= XDG_STATE_HOME=$(BENCH_WORKSPACE)/harness-state

# The clean room sits outside the repository, so a harness can never reach a
# tracked file of the project or an ancestor instruction file.
BENCH_TMP       ?= $(if $(TMPDIR),$(TMPDIR),/tmp)
BENCH_WORKSPACE := $(abspath $(BENCH_TMP))/jh-bench-$(AGENT_MODEL)

# The token that the run puts in the instructions of the workspace. The model
# must state it, so the run can mark the instructions that reached a session.
BENCH_PROMPT_TOKEN ?= $(shell python3 -c "import hashlib,sys;print(hashlib.sha256(open('playground/agent-prompt.md','rb').read() + sys.argv[1].encode()).hexdigest()[:8])" $(BENCH_WORKSPACE))

# Two subprojects and four variants give eight sessions per run.
BENCH_SUBPROJECTS := python-http-server go-login-crud
BENCH_VARIANTS := plain jh lccst jh-lccst

# The task of one session names the subproject and the variant. The task text
# lives here, so a session prompt cannot drift from the run matrix.
define SINGLE_VARIANT_TASK
Read AGENTS.md and follow it exactly. Write a plan for the $(1) subproject change for the $(2) variant only. Do not implement it. Begin now.
endef

# One session writes one plan in the clean room. The session list unrolls at
# expansion time, because a make function cannot run once per shell iteration.
# A harness that leaves with a non-zero status must not stop the other
# sessions, so the note prints and the next session still runs.
define RUN_VARIANT_SESSION
echo "[Harness] Session: $(1) / $(2)"; cd "$(BENCH_WORKSPACE)" && $(BENCH_HARNESS_CONFIG)="$(BENCH_WORKSPACE)/harness-config" $(BENCH_HARNESS_STATE) $(HARNESS) $(BENCH_HARNESS_PRIVATE) $(BENCH_HARNESS_MODEL) --prompt "$(call SINGLE_VARIANT_TASK,$(1),$(2))" || { STATUS=$$?; echo "[Harness] The harness left with status $$STATUS for $(1)/$(2). Continuing with the next session."; };
endef

CONFIG_FILE ?=

# Refuse a workspace path that is empty or the root. A bad value from a make
# variable must not turn into a broad delete.
define guard_workspace
	case "$(BENCH_WORKSPACE)" in \
		"") echo "[Harness] Refusing to use an empty workspace path."; exit 1 ;; \
		"/") echo "[Harness] Refusing to use the root as a workspace."; exit 1 ;; \
	esac; \
	case "$(CURDIR)" in \
		"$(BENCH_WORKSPACE)"*) echo "[Harness] Refusing to remove the repository."; exit 1 ;; \
	esac;
endef

# Refuse a workspace inside the repository. A harness reads the instructions
# of every parent directory, so a workspace inside the repository would send
# the repository AGENTS.md to the model under test.
define assert_separate_instructions
	case "$(BENCH_WORKSPACE)" in \
		"$(CURDIR)"*) \
			echo "[Harness] Refusing a workspace inside the repository."; \
			echo "[Harness] The harness reads the instructions of every parent"; \
			echo "[Harness] directory, so the repository AGENTS.md would reach"; \
			echo "[Harness] the model. Set BENCH_TMP to a directory outside the"; \
			echo "[Harness] repository."; \
			exit 1 ;; \
	esac;
endef

# The harness config disables every ecosystem MCP. The run measures the
# documents it seeds and nothing that the user installed.
define GENERATE_HARNESS_CONFIG
{
  "model": "$(BENCH_MODEL_ID)",
  "instructions": ["AGENTS.md"],
  "snapshot": false,
  "mcp": {
    "jh": {
      "enabled": false
    },
    "lccst": {
      "enabled": false
    },
    "headroom": {
      "enabled": false
    }
  }
}
endef
export GENERATE_HARNESS_CONFIG

default: help

help:
	@echo "jh (计划) - Plan first, then implement"
	@echo ""
	@echo "Usage:"
	@echo "  make build             Bundle src/index.ts -> dist/index.js"
	@echo "  make typecheck         Check the TypeScript types"
	@echo "  make lint              Alias for: make typecheck"
	@echo "  make test              Run unit, benchmark setup, and MCP tests"
	@echo "  make test_unit         Run plan parser and plan file tests"
	@echo "  make test_mcp          Build, then run MCP server integration tests"
	@echo "  make test_handoff      Test the real jh to lccst check handoff"
	@echo "  make test_bench_setup  Check the benchmark setup without a model run"
	@echo "  make benchmark-free    Pick a free model, then run the benchmark"
	@echo "  make bench-list        List the models that the picker offers"
	@echo "  make benchmark-dryrun  Build the MCP server and verify connectivity"
	@echo "  make tag               Create and push tag v$(VERSION)"
	@echo "  make clean             Remove dist/"
	@echo ""

build:
	pnpm run build

typecheck:
	pnpm run typecheck

lint: typecheck

test:
	pnpm run test

test_unit:
	pnpm run test:unit

test_mcp:
	pnpm run test:mcp

test_handoff:
	pnpm run build && pnpm exec tsx scripts/test-handoff.ts

test_bench_setup:
	pnpm run test:benchmark-setup

tag: build
	@echo "[Release] Creating and pushing tag v$(VERSION) with the detected VCS..."
	node dist/index.js tag "$(VERSION)"
	@echo "[Release] Tag handled. The release workflow drafts the notes."

release: tag

clean:
	rm -rf dist

benchmark-free:
	@if [ "$(BENCH_PICK)" = "1" ]; then \
		pnpm tsx scripts/benchmark-picker.ts benchmark-free; \
	else \
		$(MAKE) --no-print-directory benchmark-run; \
	fi

# A harness that cannot resolve the pinned model starts a different model, so
# the run refuses to build the clean room before the model is confirmed.
bench-model:
	@echo "[Harness] Checking that $(HARNESS) offers $(BENCH_MODEL_ID)..."
	@MODELS="$$(timeout 120 $(HARNESS) models 2>/dev/null | tr -d '\r')"; \
	if [ -z "$$MODELS" ]; then \
		echo "[Harness] The command '$(HARNESS) models' returned no model."; \
		echo "[Harness] Run 'make bench-list', or set BENCH_MODEL_ID."; \
		exit 1; \
	fi; \
	if ! printf '%s\n' "$$MODELS" | grep -qxF "$(BENCH_MODEL_ID)"; then \
		echo "[Harness] $(HARNESS) does not offer $(BENCH_MODEL_ID)."; \
		echo "[Harness] A harness that cannot resolve the model starts a different"; \
		echo "[Harness] one, so the run would measure a model the report does not name."; \
		exit 1; \
	fi; \
	echo "[Harness] Model confirmed: $(BENCH_MODEL_ID)"

bench-preclean:
	@$(call guard_workspace)
	@$(call assert_separate_instructions)
	@rm -rf "$(BENCH_WORKSPACE)"

benchmark-run: bench-preclean bench-model
	@echo "[Harness] Building the clean room for $(AGENT_MODEL)..."
	@mkdir -p "$(BENCH_WORKSPACE)/harness-config" "$(BENCH_WORKSPACE)/harness-state"
	@echo "[Harness] Seeding the documents once for all sessions..."
	@# The run seeds the two skills, the guide, the traps, and the prompt. It
	@# never seeds this repository AGENTS.md or the rubric documents. The
	@# playground READMEs state the method of the study and stay outside.
	@cp SKILL.md "$(BENCH_WORKSPACE)/jh-SKILL.md"
	@cp ../lccst/SKILL.md "$(BENCH_WORKSPACE)/lccst-SKILL.md"
	@cp playground/guide.md "$(BENCH_WORKSPACE)/guide.md"
	@cp $(LCCST_PLAYGROUND)/traps.md "$(BENCH_WORKSPACE)/traps.md"
	@cp playground/agent-prompt.md "$(BENCH_WORKSPACE)/agent-prompt.md"
	@cp playground/agent-prompt.md "$(BENCH_WORKSPACE)/AGENTS.md"
	@printf '%s\n' "$(BENCH_PROMPT_TOKEN)" > "$(BENCH_WORKSPACE)/prompt-token.txt"
	@echo "$(BENCH_PROMPT_TOKEN)" >> "$(BENCH_WORKSPACE)/AGENTS.md"
	@$(MAKE) --no-print-directory bench-config
	@echo "[Harness] Workspace: $(BENCH_WORKSPACE)"
	@echo "[Harness] Harness:  $(HARNESS) with $(BENCH_MODEL_ID)"
	@echo "[Harness] Run token: $(BENCH_PROMPT_TOKEN) for $(AGENT_MODEL)"
	@echo "[Harness] Starting one session per subproject variant. Each session writes one plan."
	@$(foreach subproject,$(BENCH_SUBPROJECTS),$(foreach variant,$(BENCH_VARIANTS),$(call RUN_VARIANT_SESSION,$(subproject),$(variant))))
	@$(MAKE) -C "$(CURDIR)" --no-print-directory bench-report
	@$(MAKE) -C "$(CURDIR)" --no-print-directory bench-cleanup
	@exit 0

bench-config:
ifdef CONFIG_FILE
	@echo "[Harness] Using custom agent config template: $(CONFIG_FILE)"
	@cp "$(CONFIG_FILE)" "$(BENCH_WORKSPACE)/"
else
	@echo "[Harness] Writing the $(BENCH_CONFIG) agent configuration..."
	@mkdir -p "$(BENCH_WORKSPACE)"
	@echo "$$GENERATE_HARNESS_CONFIG" > "$(BENCH_WORKSPACE)/$(BENCH_CONFIG)"
endif

bench-report:
	@echo "[Harness] Collecting plans and writing the report..."
	@if command -v uv >/dev/null 2>&1; then \
		cd $(BENCH_DIR) && uv run python3 run_benchmark.py $(AGENT_MODEL) \
			--provider $(PROVIDER) --harness $(HARNESS) --model $(MODEL_NAME) \
			--model-id "$(BENCH_MODEL_ID)" --workspace "$(BENCH_WORKSPACE)"; \
	else \
		python3 $(BENCH_DIR)/run_benchmark.py $(AGENT_MODEL) \
			--provider $(PROVIDER) --harness $(HARNESS) --model $(MODEL_NAME) \
			--model-id "$(BENCH_MODEL_ID)" --workspace "$(BENCH_WORKSPACE)"; \
	fi
	@echo "[Harness] Report generated. Use 'make bench-cleanup' to remove the workspace."

bench-cleanup:
	@echo "[Harness] Removing the transient workspace..."
	@$(call guard_workspace)
	@$(call assert_separate_instructions)
	@rm -rf "$(BENCH_WORKSPACE)"
	@echo "[Harness] Workspace cleaned. Plans and report preserved at $(BENCH_DIR)/$(AGENT_MODEL)/"

benchmark-dryrun:
	@echo "[Dry-Run] Building main MCP server..."
	@pnpm run build
	@echo "[Dry-Run] Verifying main MCP server connectivity..."
	@pnpm tsx scripts/test-connection.ts && echo "[Dry-Run] Main MCP server OK" || echo "[Dry-Run] Main MCP server FAILED"
	@echo "[Dry-Run] Done."

bench-list:
	@echo "[Harness] Models that the picker offers..."
	@pnpm tsx scripts/benchmark-picker.ts --list
