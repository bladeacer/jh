import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  auditPlan,
  changelogWarnings,
  checkProject,
  clearVersions,
  compareSemver,
  createVcsTag,
  detectVcs,
  findPlanFiles,
  generateChangelog,
  JH_TO_LCCST,
  lccstCallArguments,
  markFeatureComplete,
  normalizeVersion,
  parsePlan,
  parseVersionRange,
  readChangelogConfig,
  readVcsStatus,
  readVcsTags,
  resolveCommand,
  runQualityGate,
  selectImplTargets,
  suggestVersionRange,
  VCS_ADAPTERS,
  versionSummary,
  writeChangelogIndex,
} from "../src/index.ts";

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`Pass: ${name}`);
}

async function checkAsync(name: string, fn: () => Promise<void>): Promise<void> {
  await fn();
  passed++;
  console.log(`Pass: ${name}`);
}

function tempProject(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jh-test-"));
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf-8");
  }
  return root;
}

function gitProject(tags: string[], version = "0.2.0"): string {
  const root = tempProject({ "package.json": JSON.stringify({ version }) });
  const git = (args: string[]) =>
    execFileSync("git", [
      "-C", root, "-c", "tag.gpgsign=false", "-c", "commit.gpgsign=false", ...args,
    ], { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
  git(["init", "-q"]);
  git([
    "-c", "user.name=test", "-c", "user.email=test@example.com",
    "commit", "--allow-empty", "-q", "-m", "init",
  ]);
  for (const tag of tags) git(["tag", tag]);
  return root;
}

const SAMPLE = `# PLAN

## v0.2.0

### Add parser

Files:
- create \`src/plan.ts\`
- edit \`src/index.ts\`

- [x] Read version, feature, and item lines.
- [ ] Reject a second plan file.

## v0.3.0

### Add changelog writer

Files:
- create \`src/changelog.ts\`
- delete \`src/old.ts\`
- move \`src/a.ts\` -> \`src/b.ts\`

- [ ] Write the changelog file.
`;

check("parsePlan reads versions, features, files, and items", () => {
  const plan = parsePlan(SAMPLE);
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.versions.length, 2);
  assert.equal(plan.versions[0].version, "0.2.0");
  assert.equal(plan.versions[0].features[0].title, "Add parser");
  assert.deepEqual(
    plan.versions[0].features[0].files.map((op) => `${op.action}:${op.path}`),
    ["create:src/plan.ts", "edit:src/index.ts"],
  );
  assert.equal(plan.versions[0].features[0].items.length, 2);
  assert.equal(plan.versions[0].features[0].items[0].checked, true);
  assert.equal(plan.versions[1].features[0].files[2].to, "src/b.ts");
});

check("parsePlan reports a bad version heading and a bad file entry", () => {
  const plan = parsePlan("# PLAN\n\n## later\n\n### Feature\n\nFiles:\n- patch src/a.ts\n");
  assert.equal(plan.versions.length, 0);
  assert.match(plan.errors[0], /not a version heading/);
});

check("findPlanFiles finds every *plan.md file", () => {
  const root = tempProject({ "PLAN.md": SAMPLE, "my-plan.md": "# PLAN\n", "notes.md": "" });
  assert.deepEqual(findPlanFiles(root), ["PLAN.md", "my-plan.md"]);
});

check("selectImplTargets defaults to the lowest version with pending work", () => {
  const plan = parsePlan(SAMPLE);
  const selection = selectImplTargets(plan);
  assert.deepEqual(selection.errors, []);
  assert.equal(selection.targets.length, 1);
  assert.equal(selection.targets[0].version, "0.2.0");
});

check("selectImplTargets uses one version when no version is given", () => {
  const plan = parsePlan(
    "# PLAN\n\n## v0.2.0\n\n### First\n\nFiles:\n- edit `src/a.ts`\n\n" +
      "- [ ] A.\n\n### Second\n\nFiles:\n- edit `src/b.ts`\n\n- [ ] B.\n\n" +
      "## v0.3.0\n\n### Third\n\nFiles:\n- edit `src/c.ts`\n\n- [ ] C.\n",
  );
  const selection = selectImplTargets(plan);
  assert.deepEqual(selection.errors, []);
  assert.ok(selection.targets.length > 1);
  assert.ok(
    selection.targets.every((target) => target.version === "0.2.0"),
    "every selected feature comes from one version",
  );
});

check("selectImplTargets rejects an ambiguous feature name", () => {
  const plan = parsePlan(`${SAMPLE}\n### Add changelog index\n\nFiles:\n- edit \`README.md\`\n\n- [ ] Link it.\n`);
  const selection = selectImplTargets(plan, "v0.3.0", "changelog");
  assert.equal(selection.targets.length, 0);
  assert.match(selection.errors[0], /ambiguous/);
});

check("markFeatureComplete checks only the selected feature", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  const result = markFeatureComplete(root, "v0.2.0", "Add parser");
  assert.equal(result.marked.length, 1);
  assert.equal(result.remaining, 0);
  const updated = fs.readFileSync(path.join(root, "PLAN.md"), "utf-8");
  assert.match(updated, /- \[x\] Reject a second plan file\./);
  assert.match(updated, /- \[ \] Write the changelog file\./);
});

check("markFeatureComplete marks only the named items", () => {
  const root = tempProject({
    "PLAN.md":
      "# PLAN\n\n## v0.1.0\n\n### Parser\n\nFiles:\n- edit `src/a.ts`\n\n" +
      "- [ ] Add lexer.\n- [ ] Add parser.\n",
  });
  assert.throws(
    () => markFeatureComplete(root, "v0.1.0", "Parser", ["no such item"]),
    /No pending item/,
  );
  const result = markFeatureComplete(root, "v0.1.0", "Parser", ["lexer"]);
  assert.equal(result.marked.length, 1);
  assert.equal(result.remaining, 1);
  const updated = fs.readFileSync(path.join(root, "PLAN.md"), "utf-8");
  assert.match(updated, /- \[x\] Add lexer\./);
  assert.match(updated, /- \[ \] Add parser\./);
});

check("auditPlan reports a second plan file as an issue", () => {
  const root = tempProject({ "PLAN.md": SAMPLE, "other-plan.md": "# PLAN\n" });
  const audit = auditPlan(root);
  assert.ok(audit.issues.some((issue) => issue.includes("Keep no more than one")));
});

check("auditPlan warns about a feature without file entries", () => {
  const root = tempProject({
    "PLAN.md": "# PLAN\n\n## v0.1.0\n\n### Vague feature\n\n- [ ] Do the thing.\n",
  });
  const audit = auditPlan(root);
  assert.ok(audit.warnings.some((warning) => warning.includes("lists no file")));
});

check("auditPlan warns about a feature heading without a commit type", () => {
  const root = tempProject({
    "PLAN.md":
      "# PLAN\n\n## v0.1.0\n\n### Add parser\n\n" +
      "Files:\n- create `src/parser.ts`\n\n- [ ] Read the tokens.\n",
  });
  const audit = auditPlan(root);
  assert.ok(audit.warnings.some((warning) => warning.includes("no conventional-commit type")));
});

check("auditPlan accepts a feature heading with a type and a scope", () => {
  const root = tempProject({
    "PLAN.md":
      "# PLAN\n\n## v0.1.0\n\n### feat(docs): Add parser\n\n" +
      "Files:\n- create `src/parser.ts`\n\n- [ ] Read the tokens.\n",
  });
  const audit = auditPlan(root);
  assert.ok(
    !audit.warnings.some((warning) => warning.includes("no conventional-commit type")),
  );
});

check("clearVersions refuses a version with an unchecked item", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  assert.throws(() => clearVersions(root, "v0.2.0"), /unchecked item/);
});

check("clearVersions writes the changelog and removes the version", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  markFeatureComplete(root, "v0.2.0", "Add parser");
  const result = clearVersions(root, "v0.2.0");
  assert.deepEqual(result.written, ["docs/changelogs/v0.2.0.md"]);
  assert.deepEqual(result.removed, ["0.2.0"]);
  assert.deepEqual(result.remaining_versions, ["0.3.0"]);
  const plan = fs.readFileSync(path.join(root, "PLAN.md"), "utf-8");
  assert.doesNotMatch(plan, /v0\.2\.0/);
  assert.match(plan, /v0\.3\.0/);
  const changelog = fs.readFileSync(path.join(root, "docs/changelogs/v0.2.0.md"), "utf-8");
  assert.match(changelog, /### jh 0\.2\.0/);
  assert.match(changelog, /Read version, feature, and item lines\./);
  const index = fs.readFileSync(path.join(root, "docs/changelogs/index.md"), "utf-8");
  assert.match(index, /<!-- CHANGELOG_LIST -->/);
  assert.match(index, /- \[0\.2\.0\]\(v0\.2\.0\.md\)/);
});

check("clearVersions removes the plan context block", () => {
  const plan = `# PLAN

Old context that must go.

## v0.2.0

### Add parser

Files:
- create \`src/plan.ts\`

- [x] Read the plan.
`;
  const root = tempProject({ "PLAN.md": plan });
  clearVersions(root, "v0.2.0");
  const result = fs.readFileSync(path.join(root, "PLAN.md"), "utf-8");
  assert.equal(result, "# PLAN\n");
});

check("clearVersions keeps an existing changelog", () => {
  const root = tempProject({
    "PLAN.md": SAMPLE,
    "docs/changelogs/v0.2.0.md": "### jh 0.2.0\n\nHand written.\n",
  });
  markFeatureComplete(root, "v0.2.0", "Add parser");
  const result = clearVersions(root, "v0.2.0");
  assert.deepEqual(result.written, []);
  assert.deepEqual(result.kept, ["docs/changelogs/v0.2.0.md"]);
  assert.match(
    fs.readFileSync(path.join(root, "docs/changelogs/v0.2.0.md"), "utf-8"),
    /Hand written/,
  );
});

check("clearVersions does nothing when no version is complete", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  assert.throws(() => clearVersions(root), /No version is fully implemented/);
});

check("generateChangelog groups correctness features", () => {
  const plan = parsePlan("# PLAN\n\n## v0.1.1\n\n### Fix parser crash\n\n- [x] Guard the input.\n");
  const text = generateChangelog("0.1.1", plan.versions[0].features, "2026-12-01");
  assert.match(text, /## Correctness/);
  assert.match(text, /Date: _2026-12-01_/);
});

check("writeChangelogIndex sorts versions in descending order", () => {
  const root = tempProject({
    "docs/changelogs/v0.1.0.md": "# old\n",
    "docs/changelogs/v0.2.0.md": "# new\n",
  });
  writeChangelogIndex(root);
  const index = fs.readFileSync(path.join(root, "docs/changelogs/index.md"), "utf-8");
  assert.ok(index.indexOf("v0.2.0.md") < index.indexOf("v0.1.0.md"));
});

check("parseVersionRange accepts one version and a span", () => {
  assert.equal(parseVersionRange("v0.2.0"), "v0.2.0");
  assert.equal(parseVersionRange("0.2.0 .. v0.3.0"), "v0.2.0..v0.3.0");
  assert.equal(parseVersionRange("v0.4.0..v0.3.0"), null);
  assert.equal(parseVersionRange("next"), null);
});

check("suggestVersionRange moves to the next minor version after a release", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0" }),
    "docs/changelogs/v0.2.0.md": "# released\n",
  });
  assert.equal(suggestVersionRange(root).suggested_range, "v0.3.0");
});

check("resolveCommand prefers a Makefile target over a package script", () => {
  const root = tempProject({
    "Makefile": "test:\n\tpnpm test\n",
    "package.json": JSON.stringify({ scripts: { test: "node --test" } }),
  });
  assert.deepEqual(resolveCommand(root, "test"), ["make", "test"]);
  assert.equal(resolveCommand(root, "lint"), null);
});

check("resolveCommand reads a justfile recipe", () => {
  const root = tempProject({ "justfile": "test:\n  node --test\n" });
  assert.deepEqual(resolveCommand(root, "test"), ["just", "test"]);
});

check("resolveCommand falls back to a lockfile for an unknown manifest", () => {
  const root = tempProject({
    "mix.exs": "defmodule App.MixProject do end\n",
    "mix.lock": "%{}\n",
  });
  assert.deepEqual(resolveCommand(root, "test"), ["mix", "test"]);
  assert.deepEqual(resolveCommand(root, "format"), ["mix", "format"]);
  assert.equal(resolveCommand(root, "lint"), null);
});

check("runQualityGate dry run reports commands without running them", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ scripts: { test: "false", lint: "false", build: "false" } }),
  });
  const gate = runQualityGate(root, true);
  assert.equal(gate.failures, 0);
  assert.equal(gate.steps.test.status, "dry_run");
  assert.equal(gate.steps.format.status, "skipped");
});

const PRERELEASE = `# PLAN

## v0.2.0-beta.1

### Add prerelease parsing

Files:
- edit \`src/index.ts\`

- [ ] Parse a prerelease suffix.

## v0.2.0

### Ship the final release

Files:
- edit \`package.json\`

- [ ] Promote the release.
`;

check("parsePlan keeps a prerelease version next to its final release", () => {
  const plan = parsePlan(PRERELEASE);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(
    plan.versions.map((version) => version.version),
    ["0.2.0-beta.1", "0.2.0"],
  );
});

check("normalizeVersion keeps a prerelease and rejects build metadata", () => {
  assert.equal(normalizeVersion("v0.2.0-beta.1"), "0.2.0-beta.1");
  assert.equal(normalizeVersion("0.2.0-rc.2"), "0.2.0-rc.2");
  assert.equal(normalizeVersion("0.2.0+build.7"), null);
  assert.equal(normalizeVersion("0.2.0-01"), null);
});

check("parsePlan rejects build metadata with a clear error", () => {
  const plan = parsePlan("# PLAN\n\n## v0.2.0+build.7\n");
  assert.equal(plan.versions.length, 0);
  assert.match(plan.errors[0], /build metadata/);
});

check("compareSemver orders prereleases before the final release", () => {
  const order = [
    "0.2.0-alpha",
    "0.2.0-alpha.1",
    "0.2.0-beta.2",
    "0.2.0-beta.11",
    "0.2.0-rc.1",
    "0.2.0",
  ];
  for (let i = 1; i < order.length; i++) {
    assert.ok(compareSemver(order[i - 1], order[i]) < 0, `${order[i - 1]} < ${order[i]}`);
  }
  assert.equal(compareSemver("v0.2.0", "0.2.0"), 0);
});

check("selectImplTargets puts a prerelease before its final release", () => {
  const selection = selectImplTargets(parsePlan(PRERELEASE));
  assert.equal(selection.targets[0].version, "0.2.0-beta.1");
  const final = selectImplTargets(parsePlan(PRERELEASE), "v0.2.0");
  assert.equal(final.targets[0].feature.title, "Ship the final release");
});

check("parseVersionRange accepts a prerelease bound", () => {
  assert.equal(parseVersionRange("v0.2.0-beta.1..v0.2.0"), "v0.2.0-beta.1..v0.2.0");
  assert.equal(parseVersionRange("v0.2.0..v0.2.0-beta.1"), null);
});

check("clearVersions writes a changelog for a prerelease", () => {
  const root = tempProject({ "PLAN.md": PRERELEASE });
  markFeatureComplete(root, "v0.2.0-beta.1", "Add prerelease parsing");
  const result = clearVersions(root, "v0.2.0-beta.1");
  assert.deepEqual(result.written, ["docs/changelogs/v0.2.0-beta.1.md"]);
  assert.deepEqual(result.remaining_versions, ["0.2.0"]);
  const index = fs.readFileSync(path.join(root, "docs/changelogs/index.md"), "utf-8");
  assert.match(index, /v0\.2\.0-beta\.1\.md/);
});

check("suggestVersionRange keeps an unreleased prerelease", () => {
  const root = tempProject({ "package.json": JSON.stringify({ version: "0.2.0-beta.1" }) });
  assert.equal(suggestVersionRange(root).suggested_range, "v0.2.0-beta.1");
});

check("suggestVersionRange promotes a released prerelease", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0-beta.1" }),
    "docs/changelogs/v0.2.0-beta.1.md": "# released\n",
  });
  assert.equal(suggestVersionRange(root).suggested_range, "v0.2.0");
});

check("suggestVersionRange moves past a released final release", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0" }),
    "docs/changelogs/v0.2.0.md": "# released\n",
  });
  assert.equal(suggestVersionRange(root).suggested_range, "v0.3.0");
});

const COMPLETE_PLAN = `# PLAN

## v0.2.0

### Add parser

Files:
- edit \`src/a.ts\`

- [x] Parse.
`;

const GOOD_CHANGELOG = `### jh 0.2.0

Date: _2026-12-01_

## New Features

### Add parser

- Parse.
`;

const GOOD_INDEX = "# jh Changelogs\n\n<!-- CHANGELOG_LIST -->\n- [0.2.0](v0.2.0.md)\n";

check("changelogWarnings accepts a generated changelog", () => {
  const plan = parsePlan(COMPLETE_PLAN);
  const root = tempProject({
    "docs/changelogs/v0.2.0.md": generateChangelog(
      "0.2.0",
      plan.versions[0].features,
      "2026-12-01",
    ),
    "docs/changelogs/index.md": GOOD_INDEX,
  });
  assert.deepEqual(changelogWarnings(root, plan), [
    "Version v0.2.0 has a changelog but is still in PLAN.md. " +
      "Run /jh:clear to remove the section.",
  ]);
});

check("changelogWarnings reports a header and feature mismatch", () => {
  const root = tempProject({
    "PLAN.md": COMPLETE_PLAN,
    "docs/changelogs/v0.2.0.md": "### jh 0.1.9\n\nNo feature here.\n",
    "docs/changelogs/index.md": GOOD_INDEX,
  });
  const warnings = auditPlan(root).warnings;
  assert.ok(warnings.some((warning) => warning.includes('must start with "### jh 0.2.0"')));
  assert.ok(warnings.some((warning) => warning.includes('does not mention feature "Add parser"')));
  assert.ok(warnings.some((warning) => warning.includes("holds no feature section or list item")));
});

const DATED_PLAN = parsePlan(COMPLETE_PLAN);

function datedRoot(dateLine: string | null): string {
  const changelog =
    `### jh 0.2.0\n\n${dateLine ? `${dateLine}\n\n` : ""}` +
    "## New Features\n\n### Add parser\n\n- Parse.\n";
  return tempProject({
    "docs/changelogs/v0.2.0.md": changelog,
    "docs/changelogs/index.md": GOOD_INDEX,
  });
}

check("changelogWarnings accepts a valid date on or before today", () => {
  const warnings = changelogWarnings(datedRoot("Date: _2026-12-01_"), DATED_PLAN, "2026-12-03");
  assert.ok(!warnings.some((warning) => /date/i.test(warning)));
});

check("changelogWarnings reports a missing date", () => {
  const warnings = changelogWarnings(datedRoot(null), DATED_PLAN, "2026-12-03");
  assert.ok(warnings.some((warning) => warning.includes("has no Date line")));
});

check("changelogWarnings reports a malformed date", () => {
  const warnings = changelogWarnings(datedRoot("Date: 2026-12-01"), DATED_PLAN, "2026-12-03");
  assert.ok(warnings.some((warning) => warning.includes("malformed Date")));
});

check("changelogWarnings reports an impossible date", () => {
  const warnings = changelogWarnings(datedRoot("Date: _2026-02-30_"), DATED_PLAN, "2026-12-03");
  assert.ok(warnings.some((warning) => warning.includes("impossible Date")));
});

check("changelogWarnings reports a date later than today", () => {
  const warnings = changelogWarnings(datedRoot("Date: _2026-12-04_"), DATED_PLAN, "2026-12-03");
  assert.ok(warnings.some((warning) => warning.includes("later than today")));
});

check("changelogWarnings reports index drift in both directions", () => {
  const root = tempProject({
    "PLAN.md": COMPLETE_PLAN,
    "docs/changelogs/v0.2.0.md": GOOD_CHANGELOG,
    "docs/changelogs/index.md": "# jh Changelogs\n\n- [0.1.0](v0.1.0.md)\n",
  });
  const warnings = auditPlan(root).warnings;
  assert.ok(warnings.some((warning) => warning.includes("does not link v0.2.0")));
  assert.ok(warnings.some((warning) => warning.includes("links v0.1.0.md, which does not exist")));
});

check("changelogWarnings reports a missing index", () => {
  const root = tempProject({
    "PLAN.md": COMPLETE_PLAN,
    "docs/changelogs/v0.2.0.md": GOOD_CHANGELOG,
  });
  assert.ok(auditPlan(root).warnings.some((warning) => warning.includes("index.md is missing")));
});

check("auditPlan warns when a completed version has no changelog", () => {
  const root = tempProject({ "PLAN.md": COMPLETE_PLAN });
  assert.ok(auditPlan(root).warnings.some((warning) => warning.includes("has no changelog")));
});

check("auditPlan warns about a changelog for an unfinished version", () => {
  const root = tempProject({
    "PLAN.md":
      "# PLAN\n\n## v0.3.0\n\n### Later work\n\nFiles:\n- edit `src/a.ts`\n\n- [ ] Do it.\n",
    "docs/changelogs/v0.3.0.md": "### jh 0.3.0\n\n### Later work\n\n- Done early.\n",
    "docs/changelogs/index.md": "# jh Changelogs\n\n- [0.3.0](v0.3.0.md)\n",
  });
  assert.ok(
    auditPlan(root).warnings.some((warning) => warning.includes("still has unchecked item(s)")),
  );
});

check("auditPlan warns about a changelog file name without a version", () => {
  const root = tempProject({
    "PLAN.md":
      "# PLAN\n\n## v0.2.0\n\n### Later work\n\nFiles:\n- edit `src/a.ts`\n\n- [ ] Do it.\n",
    "docs/changelogs/v-latest.md": "# notes\n",
    "docs/changelogs/index.md": "# jh Changelogs\n\n- [latest](v-latest.md)\n",
  });
  assert.ok(
    auditPlan(root).warnings.some((warning) =>
      warning.includes("does not follow v{version}.md"),
    ),
  );
});

check("readChangelogConfig defaults to docs/changelogs and v{version}.md", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  assert.deepEqual(readChangelogConfig(root), {
    directory: "docs/changelogs",
    filename: "v{version}.md",
  });
  markFeatureComplete(root, "v0.2.0", "Add parser");
  assert.deepEqual(clearVersions(root, "v0.2.0").written, ["docs/changelogs/v0.2.0.md"]);
});

check("clearVersions uses a configured directory and filename", () => {
  const root = tempProject({
    "PLAN.md": SAMPLE,
    ".jh.toml": '[changelog]\ndirectory = "releases"\nfilename = "release-{version}.md"\n',
  });
  markFeatureComplete(root, "v0.2.0", "Add parser");
  const result = clearVersions(root, "v0.2.0");
  assert.deepEqual(result.written, ["releases/release-0.2.0.md"]);
  const index = fs.readFileSync(path.join(root, "releases/index.md"), "utf-8");
  assert.match(index, /- \[0\.2\.0\]\(release-0\.2\.0\.md\)/);
});

check("suggestVersionRange uses the configured changelog path", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0" }),
    ".jh.toml": '[changelog]\ndirectory = "releases"\nfilename = "release-{version}.md"\n',
    "releases/release-0.2.0.md": "### jh 0.2.0\n",
  });
  assert.equal(suggestVersionRange(root).suggested_range, "v0.3.0");
});

check("versionSummary uses configured changelog names", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0" }),
    ".jh.toml": '[changelog]\nfilename = "notes-{version}.md"\n',
    "docs/changelogs/notes-0.1.0.md": "### jh 0.1.0\n",
  });
  const summary = versionSummary(root);
  assert.deepEqual(summary.changelogs, ["0.1.0"]);
  assert.equal(summary.latest_changelog, "0.1.0");
});

check("readChangelogConfig rejects an invalid filename", () => {
  const withConfig = (filename: string) =>
    tempProject({ ".jh.toml": `[changelog]\nfilename = "${filename}"\n` });
  assert.throws(() => readChangelogConfig(withConfig("v.md")), /exactly one \{version\}/);
  assert.throws(
    () => readChangelogConfig(withConfig("v{version}{version}.md")),
    /exactly one \{version\}/,
  );
  assert.throws(() => readChangelogConfig(withConfig("v{version}.txt")), /Markdown name/);
});

check("readChangelogConfig rejects a directory outside the workspace", () => {
  const withConfig = (directory: string) =>
    tempProject({ ".jh.toml": `[changelog]\ndirectory = "${directory}"\n` });
  assert.throws(() => readChangelogConfig(withConfig("../elsewhere")), /outside the workspace root/);
  assert.throws(() => readChangelogConfig(withConfig("/tmp/elsewhere")), /outside the workspace root/);
});

check("readChangelogConfig reports a malformed .jh.toml", () => {
  const root = tempProject({ ".jh.toml": "[changelog\ndirectory = broken\n" });
  assert.throws(() => readChangelogConfig(root), /Cannot parse \.jh\.toml:/);
});

check("readChangelogConfig ignores a legacy .jh.json", () => {
  const root = tempProject({
    ".jh.json": JSON.stringify({ changelog: { directory: "releases" } }),
  });
  assert.deepEqual(readChangelogConfig(root), {
    directory: "docs/changelogs",
    filename: "v{version}.md",
  });
});

check("changelogWarnings warns to rename a legacy changelog", () => {
  const root = tempProject({
    "docs/changelogs/jh-0.2.0.md": GOOD_CHANGELOG,
    "docs/changelogs/index.md":
      "# jh Changelogs\n\n<!-- CHANGELOG_LIST -->\n- [0.2.0](jh-0.2.0.md)\n",
  });
  const warnings = changelogWarnings(root, parsePlan(COMPLETE_PLAN));
  assert.ok(
    warnings.some(
      (warning) => warning.includes("uses the legacy name") && warning.includes("v0.2.0.md"),
    ),
  );
});

check("clearVersions keeps a legacy changelog unchanged", () => {
  const root = tempProject({
    "PLAN.md": SAMPLE,
    "docs/changelogs/jh-0.2.0.md": "### jh 0.2.0\n\nDate: _2026-12-01_\n\nHand written.\n",
    "docs/changelogs/index.md":
      "# jh Changelogs\n\n<!-- CHANGELOG_LIST -->\n- [0.2.0](jh-0.2.0.md)\n",
  });
  markFeatureComplete(root, "v0.2.0", "Add parser");
  const result = clearVersions(root, "v0.2.0");
  assert.deepEqual(result.written, []);
  assert.deepEqual(result.kept, ["docs/changelogs/jh-0.2.0.md"]);
  assert.match(
    fs.readFileSync(path.join(root, "docs/changelogs/jh-0.2.0.md"), "utf-8"),
    /Hand written/,
  );
});

check("versionSummary joins the package, plan, changelog, and suggestion", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0" }),
    "PLAN.md": PRERELEASE,
    "docs/changelogs/v0.2.0-beta.1.md": "### jh 0.2.0-beta.1\n\n- Work.\n",
    "docs/changelogs/v0.2.0.md": "### jh 0.2.0\n\n- Work.\n",
    "docs/changelogs/index.md":
      "# jh Changelogs\n\n- [0.2.0](v0.2.0.md)\n- [0.2.0-beta.1](v0.2.0-beta.1.md)\n",
  });
  const summary = versionSummary(root);
  assert.equal(summary.package_version, "0.2.0");
  assert.equal(summary.plan_file, "PLAN.md");
  assert.deepEqual(summary.pending_versions, ["0.2.0-beta.1", "0.2.0"]);
  assert.deepEqual(summary.completed_versions, []);
  assert.equal(summary.next_version, "0.2.0-beta.1");
  assert.deepEqual(summary.changelogs, ["0.2.0-beta.1", "0.2.0"]);
  assert.equal(summary.latest_changelog, "0.2.0");
  assert.equal(summary.suggested_range, "v0.3.0");
  assert.equal(summary.versions[0].pending, 1);
});

check("versionSummary reports a missing plan", () => {
  const root = tempProject({ "package.json": JSON.stringify({ version: "0.1.0" }) });
  const summary = versionSummary(root);
  assert.equal(summary.plan_file, null);
  assert.equal(summary.next_version, null);
  assert.equal(summary.suggested_range, "v0.1.0");
  assert.ok(summary.issues.some((issue) => issue.includes("No PLAN.md")));
});

check("versionSummary reports tags with and without a v prefix", () => {
  const root = gitProject(["0.1.0", "v0.2.0"]);
  const summary = versionSummary(root);
  assert.deepEqual(summary.git_tags, ["0.1.0", "v0.2.0"]);
  assert.equal(summary.package_tag, "v0.2.0");
  assert.equal(summary.latest_tag, "v0.2.0");
});

check("versionSummary matches a bare tag to the package version", () => {
  const root = gitProject(["0.2.0"], "0.2.0");
  const summary = versionSummary(root);
  assert.equal(summary.package_tag, "0.2.0");
  assert.equal(summary.latest_tag, "0.2.0");
});

check("versionSummary reports no tags in an untagged repository", () => {
  const summary = versionSummary(gitProject([]));
  assert.deepEqual(summary.git_tags, []);
  assert.equal(summary.package_tag, null);
  assert.equal(summary.latest_tag, null);
});

check("versionSummary reports no tags outside a git repository", () => {
  const root = tempProject({ "package.json": JSON.stringify({ version: "0.2.0" }) });
  const summary = versionSummary(root);
  assert.deepEqual(summary.git_tags, []);
  assert.equal(summary.package_tag, null);
  assert.equal(summary.latest_tag, null);
});

const ADAPTER_SAMPLES: Record<string, { tags: string; status: string }> = {
  git: { tags: "v0.1.0\n0.2.0\n", status: " M src/a.ts\n" },
  jj: { tags: "v0.1.0 abc123\n0.2.0 def456\n", status: "Working copy changes:\nM src/a.ts\n" },
  hg: { tags: "tip 5:abc\nv0.1.0 3:def\n0.2.0 2:123\nnull 0:000\n", status: "M src/a.ts\n" },
  svn: { tags: "v0.1.0/\n0.2.0/\n", status: "M       src/a.ts\n" },
  fossil: { tags: "tip\nv0.1.0\n0.2.0\n", status: "EDITED src/a.ts\n" },
};

for (const [system, sample] of Object.entries(ADAPTER_SAMPLES)) {
  check(`${system} adapter parses tags and status`, () => {
    const adapter = VCS_ADAPTERS[system as keyof typeof VCS_ADAPTERS];
    assert.equal(adapter.system, system);
    assert.deepEqual(adapter.parseTags(sample.tags), ["v0.1.0", "0.2.0"]);
    assert.ok(adapter.parseStatus(sample.status).length > 0);
  });
}

check("vcs adapters build create and push commands", () => {
  assert.deepEqual(VCS_ADAPTERS.git.createTag("0.3.0"), [
    "git", "tag", "-a", "v0.3.0", "-m", "0.3.0",
  ]);
  assert.deepEqual(VCS_ADAPTERS.git.pushTag("0.3.0"), ["git", "push", "origin", "v0.3.0"]);
  assert.deepEqual(VCS_ADAPTERS.jj.createTag("0.3.0"), ["jj", "tag", "set", "v0.3.0"]);
  assert.deepEqual(VCS_ADAPTERS.jj.pushTag("0.3.0"), [
    "jj", "git", "push", "--tag", "v0.3.0", "--remote", "origin",
  ]);
  assert.deepEqual(VCS_ADAPTERS.hg.createTag("0.3.0"), ["hg", "tag", "v0.3.0"]);
  assert.deepEqual(VCS_ADAPTERS.hg.pushTag("0.3.0"), ["hg", "push"]);
  assert.deepEqual(VCS_ADAPTERS.svn.createTag("0.3.0"), [
    "svn", "copy", "^/trunk", "^/tags/v0.3.0", "-m", "Release v0.3.0",
  ]);
  assert.equal(VCS_ADAPTERS.svn.pushTag("0.3.0"), null);
  assert.deepEqual(VCS_ADAPTERS.fossil.createTag("0.3.0"), [
    "fossil", "tag", "add", "v0.3.0", "current",
  ]);
  assert.deepEqual(VCS_ADAPTERS.fossil.pushTag("0.3.0"), ["fossil", "push"]);
});

check("detectVcs prefers jj over a colocated git directory", () => {
  const root = tempProject({});
  fs.mkdirSync(path.join(root, ".jj"));
  fs.mkdirSync(path.join(root, ".git"));
  assert.equal(detectVcs(root)?.system, "jj");
});

check("detectVcs finds each supported system and none in a plain directory", () => {
  for (const marker of [".git", ".hg", ".svn", ".fossil", "_FOSSIL_"]) {
    const root = tempProject({});
    if (marker === ".fossil" || marker === "_FOSSIL_") {
      fs.writeFileSync(path.join(root, marker), "");
    } else {
      fs.mkdirSync(path.join(root, marker));
    }
    assert.ok(detectVcs(root), `Missing adapter for ${marker}`);
  }
  assert.equal(detectVcs(tempProject({})), null);
});

/** Put a fake VCS executable first on PATH and return a restore function. */
function fakeVcs(name: string, body: string): () => void {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "jh-vcs-bin-"));
  fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  const original = process.env.PATH;
  process.env.PATH = `${bin}:${original ?? ""}`;
  return () => {
    process.env.PATH = original;
  };
}

check("readVcsTags and readVcsStatus use the detected system", () => {
  const root = tempProject({});
  fs.mkdirSync(path.join(root, ".hg"));
  const restore = fakeVcs(
    "hg",
    "case \"$1\" in\n" +
      "  tags) printf '%s\\n' 'tip 5:abc' 'v0.1.0 3:def' '0.2.0 2:123' ;;\n" +
      "  status) printf '%s\\n' 'M src/a.ts' ;;\n" +
      "esac",
  );
  try {
    assert.deepEqual(readVcsTags(root), ["v0.1.0", "0.2.0"]);
    assert.deepEqual(readVcsStatus(root), ["M src/a.ts"]);
    const summary = versionSummary(root);
    assert.equal(summary.vcs_system, "hg");
    assert.deepEqual(summary.vcs_tags, ["v0.1.0", "0.2.0"]);
    assert.deepEqual(summary.git_tags, ["v0.1.0", "0.2.0"]);
    assert.deepEqual(summary.vcs_status, ["M src/a.ts"]);
  } finally {
    restore();
  }
});

check("createVcsTag runs the detected system's create and push commands", () => {
  const root = tempProject({});
  fs.mkdirSync(path.join(root, ".hg"));
  const log = path.join(root, "commands.log");
  const restore = fakeVcs("hg", `printf '%s\\n' "$*" >> ${JSON.stringify(log)}`);
  try {
    const result = createVcsTag(root, "v0.2.0");
    assert.equal(result.system, "hg");
    assert.equal(result.version, "0.2.0");
    assert.equal(result.created, true);
    assert.equal(result.pushed, true);
    assert.deepEqual(fs.readFileSync(log, "utf-8").trim().split("\n"), ["tag v0.2.0", "push"]);
  } finally {
    restore();
  }
});

check("createVcsTag reports an error without a detected system", () => {
  const result = createVcsTag(tempProject({}), "0.2.0");
  assert.equal(result.system, null);
  assert.equal(result.created, false);
  assert.match(result.error ?? "", /No supported version control system/);
});

const COMPACT_SUFFIXES = ["-beta", "-alpha", "-rc", "-beta-1", "-alpha-2", "-rc-3"];

check("normalizeVersion accepts each compact prerelease suffix", () => {
  for (const suffix of COMPACT_SUFFIXES) {
    assert.equal(normalizeVersion(`v0.5.0${suffix}`), `0.5.0${suffix}`);
  }
});

check("parsePlan accepts each compact prerelease suffix", () => {
  for (const suffix of COMPACT_SUFFIXES) {
    const plan = parsePlan(
      `# PLAN\n\n## v0.5.0${suffix}\n\n### Work\n\nFiles:\n- edit \`src/a.ts\`\n\n- [ ] Do.\n`,
    );
    assert.deepEqual(plan.errors, []);
    assert.equal(plan.versions[0].version, `0.5.0${suffix}`);
  }
});

check("compareSemver orders compact prerelease suffixes", () => {
  const order = [
    "0.5.0-alpha",
    "0.5.0-alpha-2",
    "0.5.0-beta",
    "0.5.0-beta-1",
    "0.5.0-rc",
    "0.5.0-rc-3",
  ];
  for (let i = 1; i < order.length; i++) {
    assert.ok(compareSemver(order[i - 1], order[i]) < 0, `${order[i - 1]} < ${order[i]}`);
    assert.ok(compareSemver(order[i], order[i - 1]) > 0, `${order[i]} > ${order[i - 1]}`);
  }
});

check("parseVersionRange accepts compact prerelease bounds", () => {
  assert.equal(parseVersionRange("v0.5.0-alpha..v0.5.0-rc-3"), "v0.5.0-alpha..v0.5.0-rc-3");
  assert.equal(parseVersionRange("v0.5.0-rc-3..v0.5.0-alpha"), null);
});

check("clearVersions keeps a compact suffix in the changelog path", () => {
  const root = tempProject({
    "PLAN.md":
      "# PLAN\n\n## v0.5.0-rc-3\n\n### Work\n\nFiles:\n- edit `src/a.ts`\n\n- [ ] Do.\n",
  });
  markFeatureComplete(root, "v0.5.0-rc-3", "Work");
  const result = clearVersions(root, "v0.5.0-rc-3");
  assert.deepEqual(result.written, ["docs/changelogs/v0.5.0-rc-3.md"]);
  const index = fs.readFileSync(path.join(root, "docs/changelogs/index.md"), "utf-8");
  assert.match(index, /- \[0\.5\.0-rc-3\]\(v0\.5\.0-rc-3\.md\)/);
});

check("versionSummary reports a compact prerelease", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.5.0-beta-1" }),
    "PLAN.md":
      "# PLAN\n\n## v0.5.0-beta-1\n\n### Work\n\nFiles:\n- edit `src/a.ts`\n\n- [ ] Do.\n",
  });
  const summary = versionSummary(root);
  assert.deepEqual(summary.pending_versions, ["0.5.0-beta-1"]);
  assert.equal(summary.next_version, "0.5.0-beta-1");
  assert.equal(summary.suggested_range, "v0.5.0-beta-1");
});

check("auditPlan accepts a plan with no version section", () => {
  const root = tempProject({ "PLAN.md": "# PLAN\n" });
  const audit = auditPlan(root);
  assert.deepEqual(audit.issues, []);
  assert.deepEqual(audit.warnings, []);
  assert.equal(audit.versions, 0);
});

check("versionSummary accepts an empty plan and suggests a range", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ version: "0.2.0" }),
    "PLAN.md": "# PLAN\n",
    "docs/changelogs/v0.2.0.md": "### jh 0.2.0\n",
  });
  const summary = versionSummary(root);
  assert.deepEqual(summary.issues, []);
  assert.equal(summary.plan_file, "PLAN.md");
  assert.equal(summary.next_version, null);
  assert.equal(summary.suggested_range, "v0.3.0");
});

check("release workflow links the changelog in the release notes", () => {
  const workflow = fs.readFileSync(
    path.join(process.cwd(), ".github", "workflows", "release.yml"),
    "utf-8",
  );
  const url =
    'notes="Changelog: ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/blob/main/docs/changelogs/${tag}.md"';
  assert.ok(workflow.includes(url), "the notes link the changelog");
  assert.ok(workflow.includes('--notes="$notes"'), "release create uses the notes");
  assert.ok(!workflow.includes("--generate-notes"), "generate-notes is removed");
});

await checkAsync("checkProject delegates the gate to lccst", async () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  let calls = 0;
  const result = await checkProject(root, {}, async (target, dryRun) => {
    calls++;
    assert.equal(target, root);
    assert.equal(dryRun, false);
    return { steps: { test: { exitCode: 0 } }, failures: 0 };
  });
  assert.equal(calls, 1);
  assert.equal(result.gate, "lccst");
  assert.deepEqual(result.checks, { test: { exitCode: 0 } });
  assert.equal(result.passed, true);
});

await checkAsync("checkProject audit-only skips lccst and the Tooling Ladder", async () => {
  const root = tempProject({
    "PLAN.md": SAMPLE,
    "package.json": JSON.stringify({ scripts: { test: "false" } }),
  });
  let called = false;
  const result = await checkProject(root, { auditOnly: true }, async () => {
    called = true;
    return { steps: {}, failures: 0 };
  });
  assert.equal(called, false, "audit-only must not re-invoke /verify");
  assert.equal(result.gate, "skipped");
  assert.deepEqual(result.checks, {});
  assert.equal(result.check_failures, 0);
  assert.equal(result.passed, true);
});

await checkAsync("checkProject uses the local gate when lccst is absent", async () => {
  const root = tempProject({
    "PLAN.md": SAMPLE,
    "package.json": JSON.stringify({ scripts: { test: "false" } }),
  });
  const result = await checkProject(root, { dryRun: true }, async () => null);
  assert.equal(result.gate, "jh");
  assert.equal((result.checks.test as { status: string }).status, "dry_run");
  assert.equal(result.check_failures, 0);
  assert.equal(result.passed, true);
});

function readOptionalSkill(file: string): string | null {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : null;
}

const jhSkill = fs.readFileSync(path.join(process.cwd(), "SKILL.md"), "utf-8");
const lccstSkill = readOptionalSkill(path.join(process.cwd(), "..", "lccst", "SKILL.md"));

check("an absent sibling skill returns null", () => {
  const root = tempProject({});
  assert.equal(readOptionalSkill(path.join(root, "missing.md")), null);
  const present = path.join(root, "present.md");
  fs.writeFileSync(present, "name: lccst\n", "utf-8");
  assert.equal(readOptionalSkill(present), "name: lccst\n");
});

function parseSkillCommands(content: string): string[] {
  const match = /enum:\s*\[([^\]]+)\]/.exec(content);
  assert.ok(match, "the skill lists a command enum");
  return [...match[1].matchAll(/"([^"]+)"/g)].map((item) => item[1]);
}

function parseMappingTable(content: string, heading: string): Map<string, string[]> {
  const lines = content.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  assert.ok(start >= 0, `the skill holds ${heading}`);
  const rows = new Map<string, string[]>();
  let started = false;
  for (const line of lines.slice(start + 1)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) {
      if (started) break;
      continue;
    }
    started = true;
    if (/^\|[|\s:-]+\|$/.test(trimmed)) continue;
    const cells = trimmed.slice(1, -1).split("|").map((cell) => cell.trim());
    if (!cells[0] || cells[0].endsWith("command")) continue;
    const targets = cells[1]
      .split(",")
      .map((cell) => cell.replace(/`/g, "").trim())
      .filter((cell) => cell && cell !== "none");
    rows.set(cells[0].replace(/`/g, ""), targets);
  }
  return rows;
}

check("the jh cross-call map matches the jh SKILL.md table", () => {
  const rows = parseMappingTable(jhSkill, "## Cross-command calls");
  assert.equal(rows.size, Object.keys(JH_TO_LCCST).length);
  for (const [command, targets] of Object.entries(JH_TO_LCCST)) {
    assert.deepEqual(rows.get(command), [...targets], `mapping for ${command}`);
  }
});

if (lccstSkill === null) {
  console.log("Skip: lccst SKILL.md is absent. Mapping drift tests need ../lccst.");
} else {
  check("every jh mapping names a command lccst declares", () => {
    const commands = parseSkillCommands(lccstSkill);
    for (const targets of Object.values(JH_TO_LCCST)) {
      for (const target of targets) {
        assert.ok(commands.includes(target), `${target} is an lccst command`);
      }
    }
  });

  check("the lccst mapping table maps back to declared jh commands", () => {
    const rows = parseMappingTable(lccstSkill, "## Cross-command calls");
    const commands = parseSkillCommands(jhSkill);
    assert.ok(rows.size > 0, "the lccst table holds mappings");
    for (const targets of rows.values()) {
      for (const target of targets) {
        assert.ok(commands.includes(target), `${target} is a jh command`);
      }
    }
  });
}

check("lccst call arguments carry the one-hop marker", () => {
  assert.deepEqual(lccstCallArguments("/tmp/project", true), {
    path: "/tmp/project",
    dryRun: true,
    mode: "strict",
    caller: "jh",
    callDepth: 1,
  });
});

console.log(`Status: ${passed} plan tests passed.`);
