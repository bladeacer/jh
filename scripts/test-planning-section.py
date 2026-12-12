#!/usr/bin/env python3
"""Test the sync of the shared planning section into AGENTS.md files.

Run the file with `make test_planning_section`. The tests use temporary
projects, so no repository file is changed.
"""

import importlib.util
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "sync_section", HERE / "sync-planning-section.py"
)
sync_section = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(sync_section)

HEADING = "## Planning and verification skills"
SECTION = f"{HEADING}\n\nUse the local skills first.\n"
OLD = (
    "# Project\n\n"
    "Intro line.\n\n"
    f"{HEADING}\n\n"
    "Old guidance that must go.\n\n"
    "## Next section\n\n"
    "Keep this line.\n"
)


class SyncTest(unittest.TestCase):
    """Check that only the named section changes."""

    def test_replace_only_the_named_section(self):
        updated, changed = sync_section.replace_section(OLD, SECTION)
        self.assertTrue(changed)
        self.assertTrue(updated.startswith("# Project\n\nIntro line.\n\n"))
        self.assertIn(SECTION.strip(), updated)
        self.assertNotIn("Old guidance", updated)
        self.assertTrue(updated.endswith("## Next section\n\nKeep this line.\n"))

    def test_missing_heading_is_unchanged(self):
        text = "# Project\n\nNo shared section here.\n"
        updated, changed = sync_section.replace_section(text, SECTION)
        self.assertFalse(changed)
        self.assertEqual(updated, text)

    def test_same_section_is_unchanged(self):
        text = f"# Project\n\n{SECTION}\n## Next\n\nKeep.\n"
        _, changed = sync_section.replace_section(text, SECTION)
        self.assertFalse(changed)

    def test_sync_writes_only_agents(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "AGENTS.md").write_text(OLD, encoding="utf-8")
            (root / "NOTES.md").write_text("do not touch\n", encoding="utf-8")
            status = sync_section.sync_project(root, SECTION, False)
            self.assertEqual(status, "updated")
            agents = (root / "AGENTS.md").read_text(encoding="utf-8")
            self.assertIn("Use the local skills first.", agents)
            self.assertNotIn("Old guidance", agents)
            self.assertEqual((root / "NOTES.md").read_text(encoding="utf-8"), "do not touch\n")

    def test_check_mode_reports_drift_without_writing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "AGENTS.md").write_text(OLD, encoding="utf-8")
            status = sync_section.sync_project(root, SECTION, True)
            self.assertEqual(status, "drift")
            self.assertIn("Old guidance", (root / "AGENTS.md").read_text(encoding="utf-8"))

    def test_second_sync_is_unchanged(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "AGENTS.md").write_text(OLD, encoding="utf-8")
            self.assertEqual(sync_section.sync_project(root, SECTION, False), "updated")
            self.assertEqual(sync_section.sync_project(root, SECTION, False), "unchanged")

    def test_missing_file_and_missing_heading_are_skipped(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.assertEqual(sync_section.sync_project(root, SECTION, False), "skipped")
            (root / "AGENTS.md").write_text("# Project\n\nNothing to sync.\n", encoding="utf-8")
            self.assertEqual(sync_section.sync_project(root, SECTION, False), "skipped")

    def test_more_than_one_project(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            first = root / "one"
            second = root / "two"
            first.mkdir()
            second.mkdir()
            (first / "AGENTS.md").write_text(OLD, encoding="utf-8")
            (second / "AGENTS.md").write_text("# Two\n\nNo section.\n", encoding="utf-8")
            self.assertEqual(sync_section.sync_project(first, SECTION, False), "updated")
            self.assertEqual(sync_section.sync_project(second, SECTION, False), "skipped")


if __name__ == "__main__":
    unittest.main(verbosity=2)
