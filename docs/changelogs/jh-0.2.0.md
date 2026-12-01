### jh 0.2.0

Date: _2026-12-01_

Release 0.2.0 adds prerelease versions to the plan and checks the changelog
deeper. A prerelease sorts before its final release, and a changelog must
name the version and each planned feature.

## New Features

### Support prerelease versions

A version heading may hold a prerelease suffix, such as `## v0.2.0-beta.1`.
The parser keeps the suffix in every place that names a version: a plan
heading, a `version` filter, a version range, and a changelog file name. A
prerelease sorts before its final release with the semantic version rules, so
`0.2.0-rc.1` comes before `0.2.0`, and `beta.2` comes before `beta.11`.

Build metadata (`+build`) is not a plan version. The parser reports it with a
clear error.

`/jh:plan` suggests the final release after a released prerelease. `/jh:clear`
writes `docs/changelogs/jh-0.2.0-beta.1.md` for a prerelease. `pnpm run bump`
accepts a prerelease argument.

### Deepen the changelog check

`/jh:check` now reads each changelog of a completed version. It warns when the
first heading does not name the version, when a planned feature has no
heading, and when the file holds no feature section or list item. It reports
index drift in both directions: a changelog that the index does not link, and
an index link with no file. A missing index is a warning. A changelog that
belongs to an unfinished version is also a warning.

### Release 0.2.0

The version is 0.2.0. The tests cover prerelease parsing, ordering, selection,
clearing, and suggestion. They also tie each changelog check to a fixture.

## Version

This release is version 0.2.0.

## Version Policy

A prerelease uses a suffix such as `-beta.1` or `-rc.1`. It sorts before its
final release. A later breaking change to the plan format or the command
protocol increments the major version.
