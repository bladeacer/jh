#!/usr/bin/env python3
"""Collect the plans of one clean-room benchmark run.

The run asks a model to write a plan for an lccst subproject change. It does
not ask for an implementation. This scanner copies every output PLAN.md into
the report folder, so the plans stay available for manual comparison.

The scanner does not score a plan. Plans differ per model, and a single report
says nothing about a model. Enough runs over enough models show whether jh
gives scoped, readable plans.

Usage:
    python3 run_benchmark.py <provider-harness-model> \
        [--provider opencode] [--harness opencode] [--model hy4-flash-free]
        [--model-id opencode/hy4-flash-free] [--workspace /tmp/room]
"""

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

PLAYGROUND = Path(__file__).resolve().parent.parent

# The clean room sits outside the repository, so the default below only
# applies to an older layout.
WORKSPACE = PLAYGROUND

# The module sets the token encoder in `main`, so a unit test can import this
# file without starting a second Python process.
ENCODER = None

# Two subprojects, each with one change request in guide.md.
PROJECTS = {
    "python-http-server": {
        "manifest": "pyproject.toml",
        "change": "add input validation and a 400 response for invalid user create input",
    },
    "go-login-crud": {
        "manifest": "go.mod",
        "change": "add a logout endpoint that invalidates the session token",
    },
}

PROJECT_ORDER = ["python-http-server", "go-login-crud"]

# The four variants. The directory name and the label differ, so a report can
# write `jh + lccst` without a slash in a path.
VARIANTS = ["plain", "jh", "lccst", "jh-lccst"]
VARIANT_LABELS = {
    "plain": "Plain",
    "jh": "jh",
    "lccst": "lccst",
    "jh-lccst": "jh + lccst",
}

PLAN_NAME = "PLAN.md"

# Seconds that one harness version command may take.
VERSION_TIMEOUT = 20


def load_encoder():
    """Load the token encoder of the file token counts.

    The function returns `False` when `tiktoken` is not installed. The report
    then uses a coarse estimate and says so.
    """
    global ENCODER
    try:
        import tiktoken
    except ImportError:
        return False
    ENCODER = tiktoken.get_encoding("cl100k_base")
    return True


def rerun_with_uv() -> bool:
    """Re-run this script inside the benchmark environment.

    The environment declares `tiktoken`. The function returns `True` when the
    child wrote the report, and the caller then ends the process. It returns
    `False` when the child cannot start, so the report still renders with an
    estimated file token count.
    """
    if shutil.which("uv") is None:
        print("[Scanner] `uv` is not on the path, so file tokens use an estimate.")
        return False
    arguments = [arg for arg in sys.argv[1:] if arg != "--approximate-tokens"]
    arguments.append("--approximate-tokens")
    script = Path(__file__).resolve()
    try:
        result = subprocess.run(
            ["uv", "run", "python3", str(script), *arguments], cwd=script.parent
        )
    except OSError as error:
        print(f"[Scanner] The benchmark environment did not start: {error}")
        return False
    if result.returncode != 0:
        print(f"[Scanner] The benchmark environment left with status {result.returncode}.")
        return False
    return True


def estimate_tokens(text):
    """Count the tokens of one file."""
    if ENCODER:
        return len(ENCODER.encode(text))
    tokens_by_punctuation = len(re.findall(r"[{}()\[\].,:;+\-*/%&|^~=<>!]", text))
    words = len(re.findall(r"\b\w+\b", text))
    return words + (tokens_by_punctuation // 2)


def public_path(path):
    """Shorten a path that starts in the home directory of the user.

    A report is committed to the repository, so it must not name the account
    of the user who ran it. A system path such as `/usr/bin` names no user.
    """
    text = str(path)
    home = os.path.expanduser("~")
    if not home or home == os.sep:
        return text
    if text == home:
        return "~"
    if text.startswith(home + os.sep):
        return "~" + text[len(home):]
    return text


def detect_harness_version(harness):
    """Read the version of the harness that ran the run.

    A harness version changes the prompt and the tool list, so a report that
    names no version cannot be reproduced.
    """
    path = shutil.which(harness)
    if not path:
        return f"{harness} is not on the path"

    shown = public_path(path)
    try:
        result = subprocess.run(
            [harness, "--version"], capture_output=True, text=True, timeout=VERSION_TIMEOUT
        )
    except Exception:
        return f"{harness} at {shown}, version not reported"

    raw = (result.stdout or result.stderr or "").strip()
    if not raw:
        return f"{harness} at {shown}, version not reported"

    version = ""
    for line in reversed(raw.splitlines()):
        text = line.strip()
        if re.search(r"\d+\.\d+", text):
            version = text
            break
    if not version:
        version = raw.splitlines()[-1].strip()
    return f"{version} ({shown})"


def detect_tool_versions():
    """Read the version of each tool of the machine."""
    versions = {}
    for cmd, flag, key in [
        ("python3", "--version", "python"),
        ("pnpm", "--version", "pnpm"),
        ("go", "version", "go"),
    ]:
        try:
            result = subprocess.run(
                [cmd, flag], capture_output=True, text=True, timeout=10
            )
            raw = result.stdout.strip() or result.stderr.strip()
            if key == "go" and raw.startswith("go version go"):
                raw = raw.split(" ")[2].lstrip("go")
            elif key == "python" and raw.startswith("Python "):
                raw = raw.split(" ")[1]
            versions[key] = raw
        except Exception:
            versions[key] = "not found"
    return versions


def version_matches(found, declared):
    """Say whether a version starts with the declared dotted prefix."""
    found_parts = str(found).split(".")
    declared_parts = str(declared).split(".")
    if len(found_parts) < len(declared_parts):
        return False
    return found_parts[:len(declared_parts)] == declared_parts


def toolchain_notes():
    """State every tool that does not match the declared toolchain."""
    declared = {"python": "3.13.11", "pnpm": "12", "go": "1.27"}
    versions = detect_tool_versions()
    notes = []
    for key, expected in declared.items():
        found = versions.get(key, "not found")
        if not version_matches(found, expected):
            notes.append(f"{key} {found} (the guide declares {expected})")
    return notes


def extract_skill_version(path):
    """Read the protocol version that one skill document names.

    The function returns `unknown` when the document is absent or carries no
    version. The clean room holds both skills, so a report can name each one.
    """
    if not path.is_file():
        return "unknown"
    try:
        content = path.read_text()
    except OSError:
        return "unknown"
    match = re.search(r'version:\s*"(\d+\.\d+(?:\.\d+)?)"', content)
    if not match:
        match = re.search(r"v(\d+\.\d+(?:\.\d+)?)", content)
    return f"v{match.group(1)}" if match else "unknown"


def parse_agent_identity(agent_tag, provider, harness, model):
    """Resolve the provider, harness and model from the flags or the tag."""
    prefix = f"{provider}-{harness}-"
    if model is None:
        model = agent_tag[len(prefix):] if agent_tag.startswith(prefix) else agent_tag
    return provider, harness, model


def read_prompt_token(workspace):
    """Read the run token that the instructions of the run carry."""
    path = workspace / "prompt-token.txt"
    if not path.is_file():
        return None
    token = path.read_text(encoding="utf-8").strip()
    return token or None


def collect_plans(agent_tag, version):
    """Copy every output plan into the report folder and measure it.

    Each copy carries the skill version in its file name, so a reader can tell
    which skill wrote the plan. A missing plan stays in the report as `missing`.
    The source plan is never changed.
    """
    report_dir = PLAYGROUND / "benchmarks" / agent_tag / "plans"
    name = f"PLAN-{version}.md"
    collected = {}
    for project in PROJECT_ORDER:
        collected[project] = {}
        for variant in VARIANTS:
            source = WORKSPACE / project / variant / PLAN_NAME
            destination_dir = report_dir / f"{project}-{variant}"
            destination = destination_dir / name
            entry = {
                "present": source.is_file(),
                "path": str(destination),
                "lines": 0,
                "chars": 0,
                "tokens": 0,
            }
            if entry["present"]:
                try:
                    text = source.read_text(encoding="utf-8")
                except (OSError, UnicodeDecodeError):
                    text = ""
                    entry["present"] = False
                entry["lines"] = len(text.splitlines())
                entry["chars"] = len(text)
                entry["tokens"] = estimate_tokens(text)
                destination_dir.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, destination)
            collected[project][variant] = entry
    return collected


def public_relative(agent_tag, path):
    """Return the path of a copied plan, relative to the report folder."""
    return os.path.relpath(path, PLAYGROUND / "benchmarks" / agent_tag)


def wrap_note(note, width=96):
    """Wrap one report note and keep every line inside a blockquote."""
    words = note.removeprefix("> ").split()
    lines = []
    line = "> "
    for word in words:
        if len(line) + len(word) + 1 > width and line.strip() != ">":
            lines.append(line.rstrip())
            line = "> "
        line += word + " "
    lines.append(line.rstrip())
    return "\n".join(lines)


def generate_markdown(collected, provider, harness, model, model_id, agent_tag,
                      jh_ver, lccst_ver, encoder_loaded, harness_version, token):
    """Build the report of one run.

    The report states the harness version and both skill versions. It lists
    the copied plans and their sizes. It never scores or ranks a plan.
    """
    versions = detect_tool_versions()
    notes = [
        "> **No scoring.** This report does not score, rank, or reject a plan. "
        "Plans differ per model. Read the files and run enough sessions to see "
        "a pattern before you judge a skill."
    ]
    notes.append(
        "> **Model not verified.** This benchmark records no runtime telemetry, "
        "so the report states the model that the run requested and cannot "
        "confirm which model answered."
    )
    if token:
        notes.append(
            f"> **Prompt token seeded.** The instructions carry the token "
            f"`{token}`. Without telemetry the report cannot confirm that the "
            "model stated it."
        )
    else:
        notes.append(
            "> **Prompt token absent.** The workspace holds no run token, so "
            "the report cannot confirm the instructions of the run."
        )
    if not encoder_loaded:
        notes.append(
            "> **Estimated file tokens.** `tiktoken` is not installed, so the "
            "file token counts use a coarse estimate. Run `uv sync` in "
            "`playground/benchmarks` to measure them."
        )
    drift = toolchain_notes()
    if drift:
        notes.append(
            "> **Toolchain drift.** " + "; ".join(drift) +
            ". A drift changes the plans, so do not compare this report with a "
            "run on another machine."
        )
    if harness_version and (
        "not reported" in harness_version or "not on the path" in harness_version
    ):
        notes.append(
            "> **Harness version unreported.** The report names no harness "
            "version, so the run cannot be reproduced. " + harness_version + "."
        )
    missing = [
        f"{project}/{variant}"
        for project in PROJECT_ORDER
        for variant in VARIANTS
        if not collected[project][variant]["present"]
    ]
    if missing:
        notes.append(
            "> **Missing plans.** No `PLAN.md` was found for " + ", ".join(missing) +
            ". A missing plan is a failed phase, not a score."
        )

    md = f"""# jh Playground Benchmark Report

**Provider:** {provider}
**Harness:** {harness}
**Harness Version:** {harness_version or 'not stated'}
**Model:** {model}
**Requested Model ID:** {model_id or 'not stated'}
**Agent Tag:** {agent_tag}
**jh Skill Version:** {jh_ver}
**lccst Skill Version:** {lccst_ver}
**Python Runtime:** {versions['python']} | **pnpm:** {versions['pnpm']} | **Go:** {versions['go']}

{chr(10).join(wrap_note(note) for note in notes)}

## Plans collected

Every plan below is copied from the clean room before its workspace is
removed. The file column points at the copy under this report directory.

| Subproject | Variant | File | Lines | File tokens |
| --- | --- | --- | ---: | ---: |
"""
    for project in PROJECT_ORDER:
        for variant in VARIANTS:
            entry = collected[project][variant]
            label = VARIANT_LABELS[variant]
            plan_name = Path(entry["path"]).name
            file_cell = (
                f"[{plan_name}]({public_relative(agent_tag, entry['path'])})"
                if entry["present"] else "missing"
            )
            md += (
                f"| {project} | {label} | {file_cell} | {entry['lines']} | "
                f"{entry['tokens']} |\n"
            )

    present = sum(
        1 for project in PROJECT_ORDER for variant in VARIANTS
        if collected[project][variant]["present"]
    )
    md += (
        f"\n{present} of {len(PROJECT_ORDER) * len(VARIANTS)} plans were collected. "
        "The plans are kept for manual comparison only.\n"
    )
    return md


def main():
    """Collect the plans of the workspace and write the report."""
    parser = argparse.ArgumentParser(
        description="Collect output plans of a clean-room benchmark run."
    )
    parser.add_argument("agent_tag", help="Agent directory name (provider-harness-model)")
    parser.add_argument("--provider", default="opencode", help="Model provider")
    parser.add_argument("--harness", default="opencode", help="Agent or harness name")
    parser.add_argument("--model", default=None, help="Model name, derived from the tag")
    parser.add_argument("--model-id", default=None, help="Full model identifier of the run")
    parser.add_argument("--workspace", default=None, help="Workspace of the run")
    parser.add_argument("--approximate-tokens", action="store_true",
                        help="Do not start the benchmark environment for `tiktoken`")
    parser.add_argument("--harness-version", default=None,
                        help="Version of the harness, skipping detection")
    args = parser.parse_args()

    provider, harness, model = parse_agent_identity(
        args.agent_tag, args.provider, args.harness, args.model
    )
    global WORKSPACE
    WORKSPACE = Path(args.workspace).resolve() if args.workspace else PLAYGROUND / args.agent_tag
    if not WORKSPACE.is_dir():
        print(f"Workspace not found: {WORKSPACE}")
        sys.exit(1)

    if not load_encoder() and not args.approximate_tokens and rerun_with_uv():
        sys.exit(0)
    encoder_loaded = ENCODER is not None

    jh_ver = extract_skill_version(WORKSPACE / "jh-SKILL.md")
    collected = collect_plans(args.agent_tag, jh_ver)
    lccst_ver = extract_skill_version(WORKSPACE / "lccst-SKILL.md")
    harness_version = (
        args.harness_version if args.harness_version is not None
        else detect_harness_version(harness)
    )
    report = generate_markdown(
        collected, provider, harness, model, args.model_id, args.agent_tag,
        jh_ver, lccst_ver, encoder_loaded, harness_version,
        read_prompt_token(WORKSPACE)
    )
    report_dir = PLAYGROUND / "benchmarks" / args.agent_tag
    report_dir.mkdir(parents=True, exist_ok=True)
    report_file = report_dir / f"benchmark-report-{jh_ver}.md"
    report_file.write_text(report, encoding="utf-8")
    (report_dir / "benchmark-report.md").unlink(missing_ok=True)

    print(f"\nReport generated at: {report_file}")


if __name__ == "__main__":
    main()
