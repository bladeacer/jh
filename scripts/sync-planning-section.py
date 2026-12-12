#!/usr/bin/env python3
"""Copy the canonical planning section into selected AGENTS.md files.

The script replaces only the section named `## Planning and verification
skills`. It leaves every other section, file, and line ending alone. A project
whose AGENTS.md holds no such heading is skipped. A check run reports drift
without writing a file.
"""

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs" / "planning-and-verification-skills.md"
HEADING = "## Planning and verification skills"
DEFAULT_PROJECTS = (".", "../lccst", "../adacovex", "../Ada_CRDT")


def read_section(path=SOURCE):
    """Read the canonical section and strip only its outer blank lines."""
    return path.read_text(encoding="utf-8").strip()


def section_span(text):
    """Return the start and end of the named section, or `None` when absent.

    The end is the start of the next level-two heading, or the end of the
    file. A heading inside a code block counts as a heading, which is why the
    canonical file keeps the section plain.
    """
    start = re.search(rf"^{re.escape(HEADING)}[ \t]*$", text, re.MULTILINE)
    if not start:
        return None
    following = re.search(r"^## ", text[start.end():], re.MULTILINE)
    end = start.end() + following.start() if following else len(text)
    return start.start(), end


def replace_section(text, section):
    """Return the updated text and whether the section changed."""
    span = section_span(text)
    if not span:
        return text, False
    start, end = span
    updated = text[:start] + section.strip() + "\n\n" + text[end:]
    return updated, updated != text


def sync_project(project, section, check):
    """Sync one project and return its status: updated, unchanged, skipped or error."""
    agents = project / "AGENTS.md"
    if not agents.is_file():
        return "skipped"
    try:
        original = agents.read_bytes().decode("utf-8")
    except OSError:
        return "error"
    if not section_span(original):
        return "skipped"
    updated, changed = replace_section(original, section)
    if not changed:
        return "unchanged"
    if check:
        return "drift"
    try:
        agents.write_bytes(updated.encode("utf-8"))
    except OSError:
        return "error"
    return "updated"


def project_paths(names):
    """Resolve project names against the repository root."""
    return [(ROOT / name).resolve() for name in names]


def main():
    """Run the sync over the chosen projects."""
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  python3 scripts/sync-planning-section.py\n"
            "  python3 scripts/sync-planning-section.py --check\n"
            "  python3 scripts/sync-planning-section.py --projects . ../my-project\n"
            "  python3 scripts/sync-planning-section.py --projects . ../my-project --check\n"
        ),
    )
    parser.add_argument(
        "--projects", nargs="+", default=list(DEFAULT_PROJECTS),
        help="Project directories to sync, relative to the repository root",
    )
    parser.add_argument(
        "--check", action="store_true", help="Report drift without writing a file",
    )
    args = parser.parse_args()

    try:
        section = read_section()
    except OSError as error:
        print(f"Cannot read {SOURCE}: {error}", file=sys.stderr)
        return 1

    drift = 0
    for project in project_paths(args.projects):
        status = sync_project(project, section, args.check)
        print(f"{status:9} {project}")
        if status in ("drift", "error"):
            drift += 1
    return 1 if drift else 0


if __name__ == "__main__":
    sys.exit(main())
