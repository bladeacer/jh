import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  auditPlan,
  clearVersions,
  findPlanFiles,
  generateChangelog,
  markFeatureComplete,
  parsePlan,
  parseVersionRange,
  resolveCommand,
  runQualityGate,
  selectImplTargets,
  suggestVersionRange,
  writeChangelogIndex,
} from "../src/index.ts";

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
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

check("clearVersions refuses a version with an unchecked item", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  assert.throws(() => clearVersions(root, "v0.2.0"), /unchecked item/);
});

check("clearVersions writes the changelog and removes the version", () => {
  const root = tempProject({ "PLAN.md": SAMPLE });
  markFeatureComplete(root, "v0.2.0", "Add parser");
  const result = clearVersions(root, "v0.2.0");
  assert.deepEqual(result.written, ["docs/changelogs/jh-0.2.0.md"]);
  assert.deepEqual(result.removed, ["0.2.0"]);
  assert.deepEqual(result.remaining_versions, ["0.3.0"]);
  const plan = fs.readFileSync(path.join(root, "PLAN.md"), "utf-8");
  assert.doesNotMatch(plan, /v0\.2\.0/);
  assert.match(plan, /v0\.3\.0/);
  const changelog = fs.readFileSync(path.join(root, "docs/changelogs/jh-0.2.0.md"), "utf-8");
  assert.match(changelog, /### jh 0\.2\.0/);
  assert.match(changelog, /Read version, feature, and item lines\./);
  const index = fs.readFileSync(path.join(root, "docs/changelogs/index.md"), "utf-8");
  assert.match(index, /<!-- CHANGELOG_LIST -->/);
  assert.match(index, /- \[0\.2\.0\]\(jh-0\.2\.0\.md\)/);
});

check("clearVersions keeps an existing changelog", () => {
  const root = tempProject({
    "PLAN.md": SAMPLE,
    "docs/changelogs/jh-0.2.0.md": "### jh 0.2.0\n\nHand written.\n",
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
    "docs/changelogs/jh-0.1.0.md": "# old\n",
    "docs/changelogs/jh-0.2.0.md": "# new\n",
  });
  writeChangelogIndex(root);
  const index = fs.readFileSync(path.join(root, "docs/changelogs/index.md"), "utf-8");
  assert.ok(index.indexOf("jh-0.2.0.md") < index.indexOf("jh-0.1.0.md"));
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
    "docs/changelogs/jh-0.2.0.md": "# released\n",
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

check("runQualityGate dry run reports commands without running them", () => {
  const root = tempProject({
    "package.json": JSON.stringify({ scripts: { test: "false", lint: "false", build: "false" } }),
  });
  const gate = runQualityGate(root, true);
  assert.equal(gate.failures, 0);
  assert.equal(gate.steps.test.status, "dry_run");
  assert.equal(gate.steps.format.status, "skipped");
});

console.log(`Status: ${passed} plan tests passed.`);
