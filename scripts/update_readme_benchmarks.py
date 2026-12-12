#!/usr/bin/env python3
"""Rebuild the benchmark table in README.md from the copied plans.

The table holds no score. It links to every versioned plan file, so a reader
can compare the plans by hand. The scanner copies the plans under
`playground/benchmarks/<tag>/plans/` before it removes the clean room.
"""

import argparse
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
README = ROOT / "README.md"
REPORTS = ROOT / "playground" / "benchmarks"

START = "<!-- BENCHMARK_RESULTS_START -->"
END = "<!-- BENCHMARK_RESULTS_END -->"

SUBPROJECTS = ("python-http-server", "go-login-crud")
VARIANTS = ("plain", "jh", "lccst", "jh-lccst")
VARIANT_LABELS = {"plain": "Plain", "jh": "jh", "lccst": "lccst", "jh-lccst": "jh + lccst"}


def public_path(path):
    """Return the plan path relative to the repository, or its file name."""
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return path.name


def collect_rows(directory=REPORTS):
    """List one row per plan file, keyed by run tag, subproject and variant.

    A run tag is the directory name of the report. The variant name may hold
    a hyphen, so the function builds each path from the two declared lists
    instead of splitting a directory name.
    """
    rows = []
    if not directory.is_dir():
        return rows
    for tag_dir in sorted(directory.iterdir()):
        if not tag_dir.is_dir():
            continue
        plans = tag_dir / "plans"
        for subproject in SUBPROJECTS:
            for variant in VARIANTS:
                folder = plans / f"{subproject}-{variant}"
                candidates = sorted(folder.glob("PLAN-v*.md"))
                plan = candidates[0] if candidates else folder / "PLAN.md"
                if plan.is_file():
                    rows.append({
                        "tag": tag_dir.name,
                        "subproject": subproject,
                        "variant": variant,
                        "name": plan.name,
                        "plan": public_path(plan),
                    })
    return rows


def render_table(rows):
    """Render the unscored table that replaces the README section."""
    lines = [
        START,
        "",
        "The table links to each plan. Compare them by hand. It holds no score.",
        "",
        "| Agent tag | Subproject | Variant | Plan |",
        "| --- | --- | --- | --- |",
    ]
    for row in rows:
        lines.append(
            f"| `{row['tag']}` | {row['subproject']} | "
            f"{VARIANT_LABELS[row['variant']]} | [{row['name']}]({row['plan']}) |"
        )
    if not rows:
        lines.append("| _No plans yet_ | | | |")
    lines.extend(["", END])
    return "\n".join(lines)


def replace_section(readme, table):
    """Put the table between the two markers of the README."""
    if START not in readme or END not in readme:
        raise ValueError("README.md holds no benchmark table markers")
    before, rest = readme.split(START, 1)
    _, after = rest.split(END, 1)
    return f"{before}{table}{after}"


def self_test():
    """Check collection and rendering without touching the README."""
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        plan = root / "sample-tag" / "plans" / "python-http-server-plain" / "PLAN-v0.6.0.md"
        plan.parent.mkdir(parents=True)
        plan.write_text("# PLAN\n", encoding="utf-8")
        rows = collect_rows(root)
    assert len(rows) == 1
    assert rows[0]["variant"] == "plain"
    assert rows[0]["name"] == "PLAN-v0.6.0.md"
    rendered = render_table(rows)
    assert "PLAN-v0.6.0.md" in rendered
    assert "/100" not in rendered
    print("Benchmark table self-test passed.")


def main():
    """Read the copied plans and write the table into README.md."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--self-test", action="store_true", help="Check the collector without writing"
    )
    args = parser.parse_args()

    if args.self_test:
        self_test()
        return 0

    readme = README.read_text(encoding="utf-8")
    README.write_text(replace_section(readme, render_table(collect_rows())), encoding="utf-8")
    print(f"Benchmark table updated in {README}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
