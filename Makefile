.PHONY: help default build typecheck lint test test_unit test_mcp test_handoff tag release clean

VERSION ?= $(shell node -p "require('./package.json').version")

default: help

help:
	@echo "jh (计划) - Plan first, then implement"
	@echo ""
	@echo "Usage:"
	@echo "  make build        Bundle src/index.ts -> dist/index.js"
	@echo "  make typecheck    Check the TypeScript types"
	@echo "  make lint         Alias for: make typecheck"
	@echo "  make test         Run unit and MCP integration tests"
	@echo "  make test_unit    Run plan parser and plan file tests"
	@echo "  make test_mcp     Build, then run MCP server integration tests"
	@echo "  make test_handoff Test the real jh to lccst check handoff"
	@echo "  make tag          Create and push tag v$(VERSION) with the detected VCS"
	@echo "  make release      Alias for: make tag"
	@echo "  make clean        Remove dist/"
	@echo "  make help         Show this message"
	@echo ""
	@echo "Variables:"
	@echo "  VERSION=$(VERSION)"
	@echo ""
	@echo "Example:"
	@echo "  make tag VERSION=0.1.0"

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

tag: build
	@echo "[Release] Creating and pushing tag v$(VERSION) with the detected VCS..."
	node dist/index.js tag "$(VERSION)"
	@echo "[Release] Tag handled. The release workflow drafts the notes."

release: tag

clean:
	rm -rf dist
