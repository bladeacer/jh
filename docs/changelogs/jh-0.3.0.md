### jh 0.3.0

Date: _2026-12-01_

Release 0.3.0 adds `/jh:version`, a read-only summary of the version state
for status requests and scripts.

## New Features

### Add a version summary

`/jh:version` and the `version` MCP tool return one payload with:

- the package version from `package.json`;
- the plan file and every `*plan.md` file in the root;
- each planned version with its feature, item, checked, and pending counts;
- the completed versions, the pending versions, and the next version to
  implement;
- the changelog versions and the latest changelog;
- the suggested next range and the basis for the suggestion;
- the plan issues and warnings.

The tool writes no file. A script reads one payload instead of several tool
replies. The five tools keep the one envelope: `success`, `step`, `payload`,
and `next_action`.

## Version

This release is version 0.3.0.

## Version Policy

This is a minor release. It adds a read-only command and changes no plan
format.
