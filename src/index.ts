import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { parse as parseToml } from "smol-toml";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync, spawn } from "child_process";

// --- Structured JSON envelope ----------------------------------------
interface Envelope {
  success: boolean;
  step: string;
  payload: Record<string, unknown>;
  next_action: string;
  [key: string]: unknown;
}

/** The output schema that every tool declares. */
const ENVELOPE_OUTPUT_SCHEMA = {
  success: z.boolean().describe("Whether the step ran without a protocol error."),
  step: z.string().describe("The protocol step that produced this reply."),
  payload: z.record(z.string(), z.unknown()).describe("Step-specific fields."),
  next_action: z.string().describe("The next action for the caller."),
};

type ToolReply =
  | { content: { type: "text"; text: string }[]; structuredContent: Envelope }
  | { content: { type: "text"; text: string }[]; isError: true };

function envelope(
  step: string,
  payload: Record<string, unknown>,
  nextAction: string,
  success = true,
): ToolReply {
  const env: Envelope = { success, step, payload, next_action: nextAction };
  return { content: [{ type: "text", text: JSON.stringify(env) }], structuredContent: env };
}

function errorReply(step: string, text: string): ToolReply {
  return envelope(step, { error: text }, text, false);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// --- Runtime context --------------------------------------------------
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WORKSPACE = process.env.JH_WORKSPACE || process.cwd();

const PLAN_NAME = "PLAN.md";
const LEGACY_CHANGELOG_PREFIX = "jh-";

/**
 * The conventional-commit type that a feature heading starts with, with an
 * optional scope and an optional `!` break marker. The heading supplies the
 * commit subject at /jh:clear, so the type belongs in the plan.
 */
const COMMIT_TYPE_PREFIX =
  /^(feat|fix|chore|docs|refactor|test|perf|ci|build|revert)(\([^)]*\))?!?:\s/i;
const MAX_COMMAND_OUTPUT_CHARS = 20000;

/** The maximum time that one project command can run, in milliseconds. */
const commandTimeout = (): number => {
  const raw = Number(process.env.JH_COMMAND_TIMEOUT);
  return Number.isFinite(raw) && raw > 0 ? raw : 300000;
};

// --- Target path resolution ------------------------------------------
export function resolveTarget(raw: string | undefined, base?: string): string | null {
  const b = base ?? WORKSPACE;
  let p = (raw ?? "").trim();
  if (!p || p === ".") return isDirectory(b) ? b : null;
  if (p === "~") p = os.homedir();
  else if (p.startsWith("~/")) p = path.join(os.homedir(), p.slice(2));
  const abs = path.isAbsolute(p) ? path.normalize(p) : path.resolve(b, p);
  return isDirectory(abs) ? abs : null;
}

function isDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/** Resolve a target path and return an error reply when it does not exist. */
function targetOrError(step: string, raw: string | undefined): { target: string } | { reply: ToolReply } {
  const target = resolveTarget(raw);
  if (!target) {
    const shown = raw && raw.trim() ? raw.trim() : ".";
    return { reply: errorReply(step, `Error: path "${shown}" does not exist. Workspace root: ${WORKSPACE}`) };
  }
  return { target };
}

// --- Plan file model --------------------------------------------------
export type FileAction = "create" | "edit" | "delete" | "move";

export interface PlanFileOp {
  action: FileAction;
  path: string;
  to?: string;
}

export interface PlanItem {
  text: string;
  checked: boolean;
  line: number;
}

export interface PlanFeature {
  title: string;
  line: number;
  files: PlanFileOp[];
  items: PlanItem[];
}

export interface PlanVersion {
  version: string;
  line: number;
  features: PlanFeature[];
}

export interface ParsedPlan {
  versions: PlanVersion[];
  errors: string[];
}

/** A parsed semantic version, without the leading `v` and build metadata. */
interface SemVerParts {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

/**
 * The semantic version grammar of a plan heading. Build metadata is absent
 * because it does not change precedence. A hyphenated identifier such as
 * `beta-1` stays intact, so a compact suffix keeps its spelling in a file
 * name.
 */
const SEMVER_PATTERN = new RegExp(
  "^v?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)" +
    "(?:-((?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)" +
    "(?:\\.(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*))*))?$",
);

/** Parse a version string, including its prerelease identifiers. */
function parseSemver(raw: string): SemVerParts | null {
  const match = SEMVER_PATTERN.exec(raw.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

/** Format version parts without the `v` prefix. */
function formatVersion(parts: SemVerParts): string {
  const base = `${parts.major}.${parts.minor}.${parts.patch}`;
  return parts.prerelease.length > 0 ? `${base}-${parts.prerelease.join(".")}` : base;
}

/** Read the semantic version of a heading, without the `v` prefix. */
function headingVersion(text: string): string | null {
  const parts = parseSemver(text);
  return parts ? formatVersion(parts) : null;
}

/**
 * Normalize a version argument. The result keeps a prerelease suffix, such
 * as `0.2.0-beta.1`, and drops the leading `v`. Build metadata is not a
 * plan version, so it returns null.
 */
export function normalizeVersion(raw: string): string | null {
  return headingVersion(raw);
}

/**
 * Compare two prerelease identifier lists with the semantic version rules.
 * A compact suffix is one identifier, so `beta` sorts before `beta-1`.
 */
function comparePrerelease(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1;
  if (b.length === 0) return -1;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const left = a[i];
    const right = b[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);
    if (leftNumeric && rightNumeric) {
      const diff = Number(left) - Number(right);
      if (diff !== 0) return diff;
    } else if (leftNumeric !== rightNumeric) {
      return leftNumeric ? -1 : 1;
    } else if (left !== right) {
      return left < right ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Compare two semantic versions. A prerelease sorts before its final
 * release, and prerelease identifiers follow the semantic version rules.
 * Invalid versions fall back to a numeric comparison of their first three
 * parts.
 */
export function compareSemver(a: string, b: string): number {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (left && right) {
    for (const key of ["major", "minor", "patch"] as const) {
      const diff = left[key] - right[key];
      if (diff !== 0) return diff;
    }
    return comparePrerelease(left.prerelease, right.prerelease);
  }
  const loose = (text: string): number[] =>
    text.replace(/^v/, "").split(/[.+-]/).slice(0, 3).map(Number);
  const pa = loose(a);
  const pb = loose(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Parse one file entry such as `create \`src/a.ts\`` or `move a.ts -> b.ts`. */
function parseFileOp(raw: string): PlanFileOp | null {
  const match = /^(create|edit|delete|move)\s+(.+?)\s*$/i.exec(raw.trim());
  if (!match) return null;
  const action = match[1].toLowerCase() as FileAction;
  const rest = match[2].replace(/`/g, "").trim();
  const parts = rest.split(/\s*(?:->|=>|\u2192)\s*/);
  const from = parts[0]?.trim();
  const to = parts[1]?.trim();
  if (!from) return null;
  if (action === "move") {
    if (!to) return null;
    return { action, path: from, to };
  }
  return { action, path: from };
}

/**
 * Parse the content of a plan file.
 *
 * A plan holds version headings (`## v0.1.0`), feature headings
 * (`### Title`), an optional `Files:` block per feature, and checkbox
 * items. The parser collects structural errors instead of guessing.
 */
export function parsePlan(content: string): ParsedPlan {
  const versions: PlanVersion[] = [];
  const errors: string[] = [];
  const lines = content.split("\n");
  let currentVersion: PlanVersion | null = null;
  let currentFeature: PlanFeature | null = null;
  let inFiles = false;
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const lineNo = i + 1;
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!line) {
      inFiles = false;
      continue;
    }

    const versionHeading = /^##\s+(.+?)\s*$/.exec(line);
    if (versionHeading) {
      const raw = versionHeading[1].trim();
      const version = headingVersion(raw);
      if (!version) {
        const build = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\+[0-9A-Za-z.-]+$/.test(raw);
        errors.push(
          build
            ? `Line ${lineNo}: "${line}" holds build metadata. Plan versions use ` +
                `"## v0.2.0" or "## v0.2.0-beta.1".`
            : `Line ${lineNo}: "${line}" is not a version heading. Use ` +
                `"# PLAN" and "## v0.1.0".`,
        );
        currentVersion = null;
        currentFeature = null;
        inFiles = false;
        continue;
      }
      if (versions.some((entry) => entry.version === version)) {
        errors.push(`Line ${lineNo}: version v${version} appears more than once.`);
      }
      currentVersion = { version, line: lineNo, features: [] };
      versions.push(currentVersion);
      currentFeature = null;
      inFiles = false;
      continue;
    }

    if (/^###\s+/.test(line) && !/^####/.test(line)) {
      const title = line.replace(/^###\s+/, "").trim();
      if (!currentVersion) {
        errors.push(`Line ${lineNo}: feature "${title}" is outside a version section.`);
        continue;
      }
      currentFeature = { title, line: lineNo, files: [], items: [] };
      currentVersion.features.push(currentFeature);
      inFiles = false;
      continue;
    }

    if (/^\**files:\**$/i.test(line)) {
      if (!currentFeature) {
        errors.push(`Line ${lineNo}: a Files block needs a feature heading.`);
        continue;
      }
      inFiles = true;
      continue;
    }

    const checkbox = /^[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line);
    if (checkbox) {
      if (!currentFeature) {
        errors.push(`Line ${lineNo}: a checkbox item needs a feature heading.`);
        continue;
      }
      currentFeature.items.push({
        text: checkbox[2].trim(),
        checked: checkbox[1].toLowerCase() === "x",
        line: lineNo,
      });
      inFiles = false;
      continue;
    }

    if (inFiles) {
      const bullet = /^[-*]\s+(.+?)\s*$/.exec(line);
      if (bullet) {
        const op = parseFileOp(bullet[1]);
        if (!op) {
          errors.push(
            `Line ${lineNo}: "${bullet[1]}" must start with create, edit, delete, or move.`,
          );
        } else {
          currentFeature?.files.push(op);
        }
        continue;
      }
      inFiles = false;
    }
  }

  return { versions, errors };
}

/** List every `*plan.md` file in the project root, case-insensitively. */
export function findPlanFiles(root: string): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile() && /plan\.md$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

/** Read and parse the canonical plan file. */
export function readPlan(root: string): {
  file: string | null;
  planFiles: string[];
  content: string;
  plan: ParsedPlan;
} {
  const planFiles = findPlanFiles(root);
  const file = planFiles.includes(PLAN_NAME) ? PLAN_NAME : planFiles[0] ?? null;
  if (!file) {
    return { file: null, planFiles, content: "", plan: { versions: [], errors: [] } };
  }
  const content = fs.readFileSync(path.join(root, file), "utf-8");
  return { file, planFiles, content, plan: parsePlan(content) };
}

/** The progress of one plan version. */
export interface VersionStats {
  version: string;
  features: number;
  items: number;
  checked: number;
  pending: number;
  completed: boolean;
}

/** Count the features, items, and checked items of one plan version. */
export function versionStats(version: PlanVersion): VersionStats {
  const items = version.features.reduce((sum, feature) => sum + feature.items.length, 0);
  const checked = version.features.reduce(
    (sum, feature) => sum + feature.items.filter((item) => item.checked).length,
    0,
  );
  return {
    version: version.version,
    features: version.features.length,
    items,
    checked,
    pending: items - checked,
    completed: version.features.length > 0 && items > 0 && checked === items,
  };
}

/** Return the versions that hold no pending item, in ascending order. */
export function completedVersions(plan: ParsedPlan): PlanVersion[] {
  return plan.versions.filter((version) => versionStats(version).completed);
}

function featureMatches(feature: PlanFeature, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return feature.title.toLowerCase().includes(needle);
}

function exactFeatureMatches(version: PlanVersion, query: string): PlanFeature[] {
  const needle = query.trim().toLowerCase();
  return version.features.filter((feature) => feature.title.toLowerCase() === needle);
}

export interface ImplTarget {
  version: string;
  feature: PlanFeature;
}

/**
 * Select the features that `/jh:impl` must implement.
 *
 * With no version, the lowest version that holds pending items is selected.
 * With no feature, every pending feature of the selected versions is
 * selected. An ambiguous feature name is an error, never a guess.
 */
export function selectImplTargets(
  plan: ParsedPlan,
  versionFilter?: string,
  featureFilter?: string,
): { targets: ImplTarget[]; errors: string[] } {
  const errors: string[] = [];
  if (plan.versions.length === 0) {
    return { targets: [], errors: ["PLAN.md holds no version sections."] };
  }

  let versions = plan.versions;
  if (versionFilter) {
    const wanted = normalizeVersion(versionFilter);
    if (!wanted) {
      return { targets: [], errors: [`"${versionFilter}" is not a semantic version.`] };
    }
    versions = plan.versions.filter((version) => version.version === wanted);
    if (versions.length === 0) {
      return { targets: [], errors: [`PLAN.md holds no section for v${wanted}.`] };
    }
  } else {
    const pending = plan.versions
      .filter((version) => versionStats(version).pending > 0)
      .sort((a, b) => compareSemver(a.version, b.version));
    versions = pending.slice(0, 1);
  }

  if (featureFilter) {
    const matches: ImplTarget[] = [];
    for (const version of versions) {
      for (const feature of featureMatchesFor(version, featureFilter)) {
        matches.push({ version: version.version, feature });
      }
    }
    if (matches.length === 0) {
      errors.push(`No feature matches "${featureFilter}" in the selected version.`);
      return { targets: [], errors };
    }
    if (matches.length > 1) {
      errors.push(
        `Feature "${featureFilter}" is ambiguous: ${matches
          .map((entry) => `${entry.feature.title} (v${entry.version})`)
          .join(", ")}.`,
      );
      return { targets: [], errors };
    }
    const target = matches[0];
    if (target.feature.items.every((item) => item.checked)) {
      return { targets: [], errors };
    }
    return { targets: [target], errors };
  }

  return {
    targets: versions.flatMap((version) =>
      version.features
        .filter((feature) => feature.items.some((item) => !item.checked))
        .map((feature) => ({ version: version.version, feature })),
    ),
    errors,
  };
}

function featureMatchesFor(version: PlanVersion, query: string): PlanFeature[] {
  const exact = exactFeatureMatches(version, query);
  return exact.length > 0 ? exact : version.features.filter((feature) => featureMatches(feature, query));
}

/**
 * Mark checkbox items of one feature as done.
 *
 * A feature name that matches no feature is an error. A feature name that
 * matches more than one feature is an error. The `items` list holds text
 * fragments; when it is absent, every unchecked item of the feature is
 * marked.
 */
export function markFeatureComplete(
  root: string,
  versionFilter: string,
  featureFilter: string,
  items?: string[],
): {
  version: string;
  feature: string;
  marked: string[];
  remaining: number;
} {
  const wanted = normalizeVersion(versionFilter);
  if (!wanted) throw new Error(`"${versionFilter}" is not a semantic version.`);
  const planPath = path.join(root, PLAN_NAME);
  if (!fs.existsSync(planPath)) throw new Error(`No ${PLAN_NAME} in ${root}.`);
  const content = fs.readFileSync(planPath, "utf-8");
  const parsed = parsePlan(content);
  if (parsed.errors.length > 0) throw new Error(`PLAN.md has errors: ${parsed.errors[0]}`);
  const version = parsed.versions.find((entry) => entry.version === wanted);
  if (!version) throw new Error(`PLAN.md holds no section for v${wanted}.`);
  const matches = featureMatchesFor(version, featureFilter);
  if (matches.length === 0) throw new Error(`No feature matches "${featureFilter}" in v${wanted}.`);
  if (matches.length > 1) {
    throw new Error(
      `Feature "${featureFilter}" is ambiguous: ${matches.map((entry) => entry.title).join(", ")}.`,
    );
  }
  const feature = matches[0];
  const targets = feature.items.filter((item) => {
    if (item.checked) return false;
    if (!items || items.length === 0) return true;
    return items.some((fragment) => item.text.toLowerCase().includes(fragment.toLowerCase()));
  });
  if (targets.length === 0) {
    const pending = feature.items.filter((item) => !item.checked).length;
    if (pending > 0 && items && items.length > 0) {
      throw new Error(
        `No pending item in "${feature.title}" matches: ${items.join(", ")}.`,
      );
    }
    return { version: wanted, feature: feature.title, marked: [], remaining: pending };
  }

  const lines = content.split("\n");
  for (const item of targets) {
    const index = item.line - 1;
    const line = lines[index];
    const match = /^(\s*[-*]\s+\[) ([ xX])(\].*)$/.exec(line);
    if (match) lines[index] = `${match[1]}x${match[3]}`;
    else lines[index] = line.replace("[ ]", "[x]");
  }
  fs.writeFileSync(planPath, lines.join("\n"), "utf-8");

  const updated = parsePlan(lines.join("\n"));
  const updatedVersion = updated.versions.find((entry) => entry.version === wanted);
  const updatedFeature = updatedVersion?.features.find((entry) => entry.title === feature.title);
  return {
    version: wanted,
    feature: feature.title,
    marked: targets.map((item) => item.text),
    remaining: updatedFeature?.items.filter((item) => !item.checked).length ?? 0,
  };
}

// --- Changelog writing ------------------------------------------------
/** The directory and filename template of a project's versioned changelogs. */
export interface ChangelogConfig {
  directory: string;
  filename: string;
}

const DEFAULT_CHANGELOG_CONFIG: ChangelogConfig = {
  directory: "docs/changelogs",
  filename: "v{version}.md",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Read `.jh.toml` and return the changelog directory and filename template.
 *
 * The `[changelog]` table holds `directory` and `filename`. A missing file or
 * field uses `docs/changelogs` and `v{version}.md`. The directory must stay
 * inside the workspace root. The filename must be a Markdown name that holds
 * exactly one `{version}` placeholder. A malformed file throws an error that
 * names `.jh.toml`.
 */
export function readChangelogConfig(root: string): ChangelogConfig {
  const configPath = path.join(root, ".jh.toml");
  let raw: unknown = {};
  if (fs.existsSync(configPath)) {
    try {
      raw = parseToml(fs.readFileSync(configPath, "utf-8"));
    } catch (error) {
      throw new Error(`Cannot parse .jh.toml: ${messageOf(error)}`);
    }
  }
  const top = isRecord(raw) ? raw : {};
  const section = isRecord(top.changelog) ? top.changelog : {};
  const directory =
    typeof section.directory === "string" && section.directory.trim()
      ? section.directory.trim()
      : DEFAULT_CHANGELOG_CONFIG.directory;
  const filename =
    typeof section.filename === "string" && section.filename.trim()
      ? section.filename.trim()
      : DEFAULT_CHANGELOG_CONFIG.filename;

  const dir = path.normalize(directory);
  const base = path.resolve(root);
  const full = path.resolve(base, dir);
  if (path.isAbsolute(dir) || (full !== base && !full.startsWith(base + path.sep))) {
    throw new Error(`Changelog directory "${directory}" is outside the workspace root.`);
  }
  if (filename.split("{version}").length - 1 !== 1) {
    throw new Error(`Changelog filename "${filename}" must hold exactly one {version}.`);
  }
  if (!filename.endsWith(".md")) {
    throw new Error(`Changelog filename "${filename}" must be a Markdown name ending in .md.`);
  }
  if (filename.includes("/") || filename.includes("\\")) {
    throw new Error(`Changelog filename "${filename}" must be a file name, not a path.`);
  }
  return { directory: dir, filename };
}

function changelogNamePattern(config: ChangelogConfig): RegExp {
  const parts = config.filename.split("{version}");
  return new RegExp(`^${escapeRegExp(parts[0] ?? "")}(.+)${escapeRegExp(parts[1] ?? "")}$`);
}

/** Return the version of a configured or legacy changelog file name, or null. */
function changelogVersion(name: string, config: ChangelogConfig): string | null {
  const match = changelogNamePattern(config).exec(name);
  if (match) {
    const version = normalizeVersion(match[1]);
    if (version) return version;
  }
  const legacy = new RegExp(`^${escapeRegExp(LEGACY_CHANGELOG_PREFIX)}(.+)\\.md$`).exec(name);
  return legacy ? normalizeVersion(legacy[1]) : null;
}

/** Return true when a valid legacy name differs from the configured name. */
function isLegacyChangelogName(name: string, config: ChangelogConfig): boolean {
  const match = new RegExp(`^${escapeRegExp(LEGACY_CHANGELOG_PREFIX)}(.+)\\.md$`).exec(name);
  if (!match) return false;
  const version = normalizeVersion(match[1]);
  if (!version) return false;
  return name !== config.filename.replace("{version}", version);
}

function changelogPath(root: string, version: string, config = readChangelogConfig(root)): string {
  return path.join(root, config.directory, config.filename.replace("{version}", version));
}

function legacyChangelogPath(root: string, version: string, config: ChangelogConfig): string {
  const name = `${LEGACY_CHANGELOG_PREFIX}${version}.md`;
  if (config.filename.replace("{version}", version) === name) {
    return changelogPath(root, version, config);
  }
  return path.join(root, config.directory, name);
}

/** Return the path of an existing changelog, preferring the configured name. */
function existingChangelog(root: string, version: string, config: ChangelogConfig): string | null {
  const current = changelogPath(root, version, config);
  if (fs.existsSync(current)) return current;
  const legacy = legacyChangelogPath(root, version, config);
  return fs.existsSync(legacy) ? legacy : null;
}

function changelogExists(root: string, version: string, config: ChangelogConfig): boolean {
  return existingChangelog(root, version, config) !== null;
}

/** Generate changelog text from the checked plan features of one version. */
export function generateChangelog(
  version: string,
  features: PlanFeature[],
  date: string = new Date().toISOString().slice(0, 10),
): string {
  const sections: Array<{ heading: string; features: PlanFeature[] }> = [
    { heading: "New Features", features: [] },
    { heading: "Correctness", features: [] },
    { heading: "Consistency", features: [] },
  ];
  for (const feature of features) {
    if (/^(fix|bug|correct)/i.test(feature.title)) sections[1].features.push(feature);
    else if (/^(doc|readme|changelog|refactor|consisten)/i.test(feature.title)) {
      sections[2].features.push(feature);
    } else sections[0].features.push(feature);
  }
  const total = features.reduce((sum, feature) => sum + feature.items.length, 0);
  const out: string[] = [
    `### jh ${version}`,
    "",
    `Date: _${date}_`,
    "",
    `Implemented ${features.length} planned feature(s) and ${total} item(s).`,
    "",
  ];
  for (const section of sections) {
    if (section.features.length === 0) continue;
    out.push(`## ${section.heading}`, "");
    for (const feature of section.features) {
      out.push(`### ${feature.title}`, "");
      for (const item of feature.items) out.push(`- ${item.text}`);
      out.push("");
    }
  }
  return `${out.join("\n").trimEnd()}\n`;
}

/** Rewrite the changelog index from every versioned changelog file. */
export function writeChangelogIndex(root: string): void {
  const config = readChangelogConfig(root);
  const dir = path.join(root, config.directory);
  fs.mkdirSync(dir, { recursive: true });
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".md") && name !== "index.md")
    .map((name) => ({ name, version: changelogVersion(name, config) }))
    .filter((entry): entry is { name: string; version: string } => Boolean(entry.version))
    .sort((a, b) => compareSemver(b.version, a.version));

  const indexPath = path.join(dir, "index.md");
  let preamble = "# jh Changelogs\n\n<!-- CHANGELOG_LIST -->";
  if (fs.existsSync(indexPath)) {
    const lines = fs.readFileSync(indexPath, "utf-8").split("\n");
    const firstEntry = lines.findIndex((line) => /^\s*-\s+\[/.test(line));
    const end = firstEntry >= 0 ? firstEntry : lines.length;
    const existing = lines.slice(0, end).join("\n").trimEnd();
    if (existing.trim()) preamble = existing;
  }
  const entries = files.map(({ name, version }) => `- [${version}](${name})`);
  fs.writeFileSync(indexPath, `${preamble}\n\n${entries.join("\n")}\n`.trimEnd() + "\n", "utf-8");
}

/** Remove one version section from plan content. */
export function removeVersionSection(content: string, version: string): string {
  const lines = content.split("\n");
  const start = lines.findIndex((line) => {
    const match = /^##\s+(.+?)\s*$/.exec(line.trim());
    return match ? headingVersion(match[1]) === version : false;
  });
  if (start === -1) return content;
  let end = start + 1;
  while (end < lines.length && !/^##\s+/.test(lines[end])) end++;
  const before = lines.slice(0, start);
  while (before.length > 0 && before[before.length - 1].trim() === "") before.pop();
  const after = lines.slice(end);
  const out = after.length > 0 ? [...before, "", ...after] : before;
  const text = out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
  return `${text}\n`;
}

/** Remove the context block that sits between `# PLAN` and the first version. */
export function removePlanContext(content: string): string {
  const lines = content.split("\n");
  const title = lines[0]?.trim() === "# PLAN" ? "# PLAN" : lines[0] ?? "";
  const start = lines.findIndex((line, index) => index > 0 && /^##\s+/.test(line.trim()));
  if (start === -1) return `${title}\n`;
  const after = lines.slice(start).join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
  return `${title}\n\n${after}\n`;
}

export interface ClearResult {
  written: string[];
  kept: string[];
  removed: string[];
  remaining_versions: string[];
  dry_run: boolean;
}

/**
 * Write the changelog of a completed version and remove that version and the
 * context block from PLAN.md.
 *
 * The action refuses to touch a version that holds an unchecked item. A
 * changelog that already exists is kept unchanged.
 */
export function clearVersions(
  root: string,
  versionFilter?: string,
  dryRun = false,
): ClearResult {
  const planPath = path.join(root, PLAN_NAME);
  if (!fs.existsSync(planPath)) throw new Error(`No ${PLAN_NAME} in ${root}.`);
  let content = fs.readFileSync(planPath, "utf-8");
  const parsed = parsePlan(content);
  if (parsed.errors.length > 0) {
    throw new Error(`PLAN.md has errors. Fix them before /jh:clear: ${parsed.errors.join(" ")}`);
  }

  let candidates: PlanVersion[];
  if (versionFilter) {
    const wanted = normalizeVersion(versionFilter);
    if (!wanted) throw new Error(`"${versionFilter}" is not a semantic version.`);
    const version = parsed.versions.find((entry) => entry.version === wanted);
    if (!version) throw new Error(`PLAN.md holds no section for v${wanted}.`);
    candidates = [version];
  } else {
    candidates = completedVersions(parsed).sort((a, b) => compareSemver(a.version, b.version));
    if (candidates.length === 0) {
      throw new Error(
        "No version is fully implemented. /jh:clear does nothing until all items of a version are checked.",
      );
    }
  }

  for (const version of candidates) {
    const stats = versionStats(version);
    if (version.features.length === 0) throw new Error(`Version v${version.version} holds no feature.`);
    if (!stats.completed) {
      throw new Error(
        `Version v${version.version} still has ${stats.pending} unchecked item(s). ` +
          "/jh:clear does not remove an unfinished version.",
      );
    }
  }

  const config = readChangelogConfig(root);
  const written: string[] = [];
  const kept: string[] = [];
  const removed: string[] = [];
  for (const version of candidates) {
    const file = changelogPath(root, version.version, config);
    const existing = existingChangelog(root, version.version, config);
    if (existing) {
      kept.push(path.relative(root, existing));
    } else {
      written.push(path.relative(root, file));
      if (!dryRun) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, generateChangelog(version.version, version.features), "utf-8");
      }
    }
    removed.push(version.version);
    if (!dryRun) content = removeVersionSection(content, version.version);
  }

  if (!dryRun) {
    fs.writeFileSync(planPath, removePlanContext(content), "utf-8");
    writeChangelogIndex(root);
  }

  const remaining = dryRun
    ? parsed.versions.filter((entry) => !removed.includes(entry.version))
    : parsePlan(content).versions;
  return {
    written,
    kept,
    removed,
    remaining_versions: remaining.map((entry) => entry.version),
    dry_run: dryRun,
  };
}

/**
 * Read the `Date: _YYYY-MM-DD_` line of a changelog.
 *
 * The result is `valid` for a real calendar date, `missing` when the line is
 * absent, `malformed` when the line does not hold an underscore-wrapped
 * `YYYY-MM-DD`, and `impossible` when the date is not on the calendar.
 */
function changelogDate(content: string): {
  state: "valid" | "missing" | "malformed" | "impossible";
  value?: string;
} {
  const line = content
    .split("\n")
    .map((entry) => entry.trim())
    .find((entry) => /^Date:/i.test(entry));
  if (!line) return { state: "missing" };
  const match = /^Date:\s*_([^_]*)_\s*$/i.exec(line);
  if (!match) return { state: "malformed" };
  const value = match[1];
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts) return { state: "malformed", value };
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  if (month < 1 || month > 12) return { state: "impossible", value };
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day < 1 || day > days) return { state: "impossible", value };
  return { state: "valid", value };
}

/** Return the feature headings of one changelog file. */
function changelogHeadings(content: string): string[] {
  return content
    .split("\n")
    .map((line) => /^###\s+(.+?)\s*$/.exec(line.trim())?.[1])
    .filter((title): title is string => Boolean(title));
}

/**
 * Check the changelog directory against the plan and the index.
 *
 * The check covers the changelog header, its Date line, the feature headings
 * of a completed version, empty changelogs, a version that still has a
 * changelog while unfinished, and index drift in both directions. It uses the
 * configured directory and filename, and warns when a legacy
 * `jh-<version>.md` file needs a rename. The caller can pass `today` as
 * `YYYY-MM-DD` to make the future-date check repeatable.
 */
export function changelogWarnings(
  root: string,
  plan: ParsedPlan,
  today: string = new Date().toISOString().slice(0, 10),
): string[] {
  const warnings: string[] = [];
  const config = readChangelogConfig(root);
  const dir = path.join(root, config.directory);
  const names = isDirectory(dir) ? fs.readdirSync(dir).sort() : [];
  const entries = names
    .filter((name) => name.endsWith(".md") && name !== "index.md")
    .map((name) => ({ name, version: changelogVersion(name, config) }));
  const versioned: string[] = [];
  for (const entry of entries) {
    if (entry.version && isLegacyChangelogName(entry.name, config)) {
      warnings.push(
        `${config.directory}/${entry.name} uses the legacy name. ` +
          `Rename it to ${config.filename.replace("{version}", entry.version)}.`,
      );
    }
    if (!entry.version) {
      warnings.push(`${config.directory}/${entry.name} does not follow ${config.filename}.`);
      continue;
    }
    versioned.push(entry.version);
  }

  const completed = completedVersions(plan);
  for (const version of completed) {
    const full = existingChangelog(root, version.version, config);
    if (!full) {
      warnings.push(`Version v${version.version} is implemented but has no changelog. Run /jh:clear.`);
      continue;
    }
    const name = path.basename(full);
    warnings.push(
      `Version v${version.version} has a changelog but is still in PLAN.md. ` +
        "Run /jh:clear to remove the section.",
    );
    const content = fs.readFileSync(full, "utf-8");
    const date = changelogDate(content);
    if (date.state === "missing") {
      warnings.push(`${config.directory}/${name} has no Date line. Add "Date: _YYYY-MM-DD_".`);
    } else if (date.state === "malformed") {
      warnings.push(`${config.directory}/${name} has a malformed Date. Use "Date: _YYYY-MM-DD_".`);
    } else if (date.state === "impossible") {
      warnings.push(`${config.directory}/${name} has an impossible Date: _${date.value}_.`);
    } else if (date.value && date.value > today) {
      warnings.push(`${config.directory}/${name} has a date later than today (${today}).`);
    }
    const headings = changelogHeadings(content);
    if (headings[0]?.toLowerCase() !== `jh ${version.version}`.toLowerCase()) {
      warnings.push(`${config.directory}/${name} must start with "### jh ${version.version}".`);
    }
    const titleSet = new Set(headings.map((title) => title.toLowerCase()));
    for (const feature of version.features) {
      if (!titleSet.has(feature.title.toLowerCase())) {
        warnings.push(`${config.directory}/${name} does not mention feature "${feature.title}".`);
      }
    }
    const hasBullet = content.split("\n").some((line) => /^[-*]\s+\S/.test(line.trim()));
    if (headings.length < 2 && !hasBullet) {
      warnings.push(`${config.directory}/${name} holds no feature section or list item.`);
    }
  }

  for (const version of plan.versions) {
    if (versionStats(version).completed) continue;
    if (changelogExists(root, version.version, config)) {
      warnings.push(
        `Version v${version.version} has a changelog but still has unchecked item(s). ` +
          "Finish the version or correct the changelog.",
      );
    }
  }

  const indexPath = path.join(dir, "index.md");
  if (!fs.existsSync(indexPath)) {
    if (versioned.length > 0) {
      warnings.push(`${config.directory}/index.md is missing. Run /jh:clear.`);
    }
    return warnings;
  }
  const index = fs.readFileSync(indexPath, "utf-8");
  for (const entry of entries) {
    if (entry.version && !index.includes(entry.name)) {
      warnings.push(`${config.directory}/index.md does not link v${entry.version}. Run /jh:clear.`);
    }
  }
  for (const match of index.matchAll(/\]\(([^)\s]+)\)/g)) {
    const link = match[1];
    if (!link.endsWith(".md")) continue;
    if (!fs.existsSync(path.join(dir, link))) {
      warnings.push(`${config.directory}/index.md links ${link}, which does not exist.`);
    }
  }
  return warnings;
}

// --- Plan audit -------------------------------------------------------
export interface PlanAudit {
  plan_file: string | null;
  plan_files: string[];
  versions: number;
  features: number;
  items: number;
  checked_items: number;
  pending_items: number;
  completed_versions: string[];
  pending_versions: string[];
  issues: string[];
  warnings: string[];
}

/** Check one project plan for structure, freshness, and changelog coverage. */
export function auditPlan(root: string): PlanAudit {
  const { file, planFiles, plan } = readPlan(root);
  const issues: string[] = [];
  const warnings: string[] = [];
  const allFeatures = plan.versions.flatMap((version) => version.features);
  const items = allFeatures.reduce((sum, feature) => sum + feature.items.length, 0);
  const checked = allFeatures.reduce(
    (sum, feature) => sum + feature.items.filter((item) => item.checked).length,
    0,
  );
  const completed = completedVersions(plan);
  const completedNames = completed.map((version) => version.version);

  if (planFiles.length === 0) {
    issues.push(`No ${PLAN_NAME} found in ${root}. Run /jh:plan first.`);
  } else if (planFiles.length > 1) {
    issues.push(
      `Found ${planFiles.length} plan files: ${planFiles.join(", ")}. Keep no more than one *plan.md.`,
    );
  }
  issues.push(...plan.errors);

  for (const version of plan.versions) {
    const seen = new Set<string>();
    for (const feature of version.features) {
      const title = feature.title.toLowerCase();
      if (seen.has(title)) warnings.push(`Version v${version.version} repeats feature "${feature.title}".`);
      seen.add(title);
      if (feature.files.length === 0) {
        warnings.push(`Feature "${feature.title}" lists no file to create, edit, delete, or move.`);
      }
      if (feature.items.length === 0) {
        warnings.push(`Feature "${feature.title}" holds no checkbox item.`);
      }
      if (!COMMIT_TYPE_PREFIX.test(feature.title)) {
        warnings.push(
          `Feature "${feature.title}" has no conventional-commit type. ` +
            `Start the heading with a type, such as "feat:" or "docs(plan):".`,
        );
      }
      if (feature.items.length > 0 && feature.items.every((item) => !item.checked)) {
        // Planned work. Not a warning.
      }
    }
  }

  warnings.push(...changelogWarnings(root, plan));

  const packageVersion = readPackageVersion(root);
  if (packageVersion) {
    const latest = [...plan.versions].sort((a, b) => compareSemver(a.version, b.version)).pop();
    if (latest && compareSemver(packageVersion, latest.version) > 0) {
      warnings.push(
        `package.json version ${packageVersion} is ahead of the latest planned version v${latest.version}. Update PLAN.md.`,
      );
    }
  }

  return {
    plan_file: file,
    plan_files: planFiles,
    versions: plan.versions.length,
    features: allFeatures.length,
    items,
    checked_items: checked,
    pending_items: items - checked,
    completed_versions: completedNames,
    pending_versions: plan.versions
      .filter((version) => !completedNames.includes(version.version))
      .map((version) => version.version),
    issues,
    warnings,
  };
}

function readPackageVersion(root: string): string | null {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));
    return typeof pkg.version === "string" ? pkg.version : null;
  } catch {
    return null;
  }
}

// --- Version control adapters ------------------------------------------

/** The version control systems that jh can read. */
export type VcsSystem = "git" | "jj" | "hg" | "svn" | "fossil";

/** One system's commands and parsers for tags and working-copy status. */
export interface VcsAdapter {
  /** The canonical name of the system. */
  readonly system: VcsSystem;
  /** Workspace paths that mark the presence of the system. */
  readonly markers: readonly string[];
  /** Command that lists tag names. */
  readonly listTags: readonly string[];
  /** Command that lists working-copy changes. */
  readonly listStatus: readonly string[];
  /** Build the command that creates a release tag. */
  createTag(version: string): string[];
  /** Build the command that publishes a release tag, or null when none exists. */
  pushTag(version: string): string[] | null;
  /** Extract tag names from the output of `listTags`. */
  parseTags(output: string): string[];
  /** Extract status lines from the output of `listStatus`. */
  parseStatus(output: string): string[];
}

/** Trim each output line and drop the empty ones. */
function vcsLines(output: string): string[] {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Keep the first token of each output line. */
function vcsFirstTokens(output: string): string[] {
  return vcsLines(output)
    .map((line) => line.split(/\s+/)[0])
    .filter(Boolean);
}

/** Drop the pseudo-tags that hg and fossil add to their listings. */
function vcsRealTags(names: string[]): string[] {
  return names.filter((name) => name !== "tip" && name !== "null");
}

/** The adapters in detection order. A colocated jj workspace wins over git. */
export const VCS_ADAPTERS: Record<VcsSystem, VcsAdapter> = {
  jj: {
    system: "jj",
    markers: [".jj"],
    listTags: ["jj", "tag", "list"],
    listStatus: ["jj", "status"],
    createTag: (version) => ["jj", "tag", "set", `v${version}`],
    pushTag: (version) => ["jj", "git", "push", "--tag", `v${version}`, "--remote", "origin"],
    parseTags: (output) => vcsFirstTokens(output),
    parseStatus: (output) => vcsLines(output),
  },
  hg: {
    system: "hg",
    markers: [".hg"],
    listTags: ["hg", "tags"],
    listStatus: ["hg", "status"],
    createTag: (version) => ["hg", "tag", `v${version}`],
    pushTag: () => ["hg", "push"],
    parseTags: (output) => vcsRealTags(vcsFirstTokens(output)),
    parseStatus: (output) => vcsLines(output),
  },
  svn: {
    system: "svn",
    markers: [".svn"],
    listTags: ["svn", "ls", "^/tags"],
    listStatus: ["svn", "status"],
    createTag: (version) => [
      "svn", "copy", "^/trunk", `^/tags/v${version}`, "-m", `Release v${version}`,
    ],
    pushTag: () => null,
    parseTags: (output) =>
      vcsRealTags(
        vcsLines(output)
          .map((line) => line.replace(/\/+$/, "").split("/")[0])
          .filter(Boolean),
      ),
    parseStatus: (output) => vcsLines(output),
  },
  fossil: {
    system: "fossil",
    markers: [".fossil", "_FOSSIL_"],
    listTags: ["fossil", "tag", "list"],
    listStatus: ["fossil", "status"],
    createTag: (version) => ["fossil", "tag", "add", `v${version}`, "current"],
    pushTag: () => ["fossil", "push"],
    parseTags: (output) => vcsRealTags(vcsLines(output)),
    parseStatus: (output) => vcsLines(output),
  },
  git: {
    system: "git",
    markers: [".git"],
    listTags: ["git", "tag", "--list"],
    listStatus: ["git", "status", "--porcelain"],
    createTag: (version) => ["git", "tag", "-a", `v${version}`, "-m", version],
    pushTag: (version) => ["git", "push", "origin", `v${version}`],
    parseTags: (output) => vcsLines(output),
    parseStatus: (output) => vcsLines(output),
  },
};

const VCS_DETECTION_ORDER: VcsSystem[] = ["jj", "hg", "svn", "fossil", "git"];

/** Detect the version control system used by a workspace root. */
export function detectVcs(root: string): VcsAdapter | null {
  for (const system of VCS_DETECTION_ORDER) {
    const adapter = VCS_ADAPTERS[system];
    if (adapter.markers.some((marker) => fs.existsSync(path.join(root, marker)))) {
      return adapter;
    }
  }
  return null;
}

/** Run one read-only VCS command. A failed command yields empty output. */
function vcsOutput(command: readonly string[], root: string): string {
  try {
    return execFileSync(command[0], command.slice(1), {
      cwd: root,
      encoding: "utf-8",
      timeout: commandTimeout(),
      env: { ...process.env, NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return "";
  }
}

/** List the tags of the detected system. The caller sorts them. */
export function readVcsTags(root: string): string[] {
  const adapter = detectVcs(root);
  return adapter ? adapter.parseTags(vcsOutput(adapter.listTags, root)) : [];
}

/** List the working-copy status lines of the detected system. */
export function readVcsStatus(root: string): string[] {
  const adapter = detectVcs(root);
  return adapter ? adapter.parseStatus(vcsOutput(adapter.listStatus, root)) : [];
}

/** The outcome of creating and publishing a release tag. */
export interface VcsTagResult {
  /** The detected system, or null when the workspace has no adapter. */
  system: VcsSystem | null;
  /** The version with no leading `v`. */
  version: string;
  /** True when the create command passed. */
  created: boolean;
  /** True when the push command passed, or when no push exists. */
  pushed: boolean;
  /** The commands that ran, in order. */
  commands: string[];
  /** The failure output, or null on success. */
  error: string | null;
}

/** Create and publish a release tag with the version control system in use. */
export function createVcsTag(root: string, rawVersion: string): VcsTagResult {
  const adapter = detectVcs(root);
  const version = rawVersion.replace(/^v/, "");
  if (!adapter) {
    return {
      system: null,
      version,
      created: false,
      pushed: false,
      commands: [],
      error: "No supported version control system detected in the workspace.",
    };
  }
  const create = adapter.createTag(version);
  const created = runCommand(create, root);
  if (created.code !== 0) {
    return {
      system: adapter.system,
      version,
      created: false,
      pushed: false,
      commands: [create.join(" ")],
      error: created.output,
    };
  }
  const commands = [create.join(" ")];
  const push = adapter.pushTag(version);
  const pushed = push ? runCommand(push, root).code === 0 : true;
  if (push) commands.push(push.join(" "));
  return { system: adapter.system, version, created: true, pushed, commands, error: null };
}

/** List the local git tags of a workspace, or an empty list outside a repository. */
export function readGitTags(root: string): string[] {
  const adapter = VCS_ADAPTERS.git;
  return adapter.parseTags(vcsOutput(adapter.listTags, root));
}

/** Find the tag that names a version, with or without a `v` prefix. */
function tagForVersion(tags: string[], version: string): string | null {
  const plain = version.replace(/^v/, "");
  return tags.find((tag) => tag === `v${plain}`) ?? tags.find((tag) => tag === plain) ?? null;
}

/** Suggest the next version that a new plan must cover. */
export function suggestVersionRange(root: string): {
  current_version: string;
  suggested_range: string;
  basis: string;
} {
  const current = readPackageVersion(root) ?? "0.1.0";
  const parts = parseSemver(current);
  if (!parts) {
    return {
      current_version: current,
      suggested_range: `v${current}`,
      basis: `Version ${current} is not a semantic version. Correct it before planning.`,
    };
  }
  const base = formatVersion({ ...parts, prerelease: [] });
  const config = readChangelogConfig(root);
  if (!changelogExists(root, current, config)) {
    return {
      current_version: current,
      suggested_range: `v${current}`,
      basis:
        parts.prerelease.length > 0
          ? `Pre-release ${current} has no changelog yet, so it is the target.`
          : `Version ${current} has no changelog yet, so the current version is the target.`,
    };
  }
  if (parts.prerelease.length > 0 && !changelogExists(root, base, config)) {
    return {
      current_version: current,
      suggested_range: `v${base}`,
      basis: `Pre-release ${current} already has a changelog, so its final release is next.`,
    };
  }
  const next = `${parts.major}.${parts.minor + 1}.0`;
  return {
    current_version: current,
    suggested_range: `v${next}`,
    basis:
      parts.prerelease.length > 0
        ? `The final release ${base} already has a changelog, so the next minor version is next.`
        : `Version ${current} already has a changelog, so the next minor version is next.`,
  };
}

/** The read-only version state of one project. */
export interface VersionSummary {
  package_version: string | null;
  plan_file: string | null;
  plan_files: string[];
  versions: VersionStats[];
  completed_versions: string[];
  pending_versions: string[];
  next_version: string | null;
  changelogs: string[];
  latest_changelog: string | null;
  /** The detected version control system, or null when none is present. */
  vcs_system: VcsSystem | null;
  /** Tags from the detected system, sorted by semantic version. */
  vcs_tags: string[];
  /** Working-copy status lines from the detected system. */
  vcs_status: string[];
  /** The same tags as `vcs_tags`, kept for earlier callers. */
  git_tags: string[];
  package_tag: string | null;
  latest_tag: string | null;
  suggested_range: string;
  basis: string;
  issues: string[];
  warnings: string[];
}

/**
 * Report the version state of a project without writing any file.
 *
 * The summary joins the package version, the plan progress, the changelog
 * files, and the suggested next range. A script reads one payload instead of
 * several tool replies.
 */
export function versionSummary(root: string): VersionSummary {
  const audit = auditPlan(root);
  const { file, plan, planFiles } = readPlan(root);
  const versions = plan.versions.map(versionStats);
  const pending = versions
    .filter((entry) => entry.pending > 0)
    .sort((a, b) => compareSemver(a.version, b.version));
  const config = readChangelogConfig(root);
  const dir = path.join(root, config.directory);
  const changelogs = (isDirectory(dir) ? fs.readdirSync(dir) : [])
    .map((name) => changelogVersion(name, config))
    .filter((version): version is string => Boolean(version))
    .sort(compareSemver);
  const suggestion = suggestVersionRange(root);
  const packageVersion = readPackageVersion(root);
  const system = detectVcs(root);
  const tags = readVcsTags(root).sort(compareSemver);
  return {
    package_version: packageVersion,
    plan_file: file,
    plan_files: planFiles,
    versions,
    completed_versions: versions.filter((entry) => entry.completed).map((entry) => entry.version),
    pending_versions: pending.map((entry) => entry.version),
    next_version: pending[0]?.version ?? null,
    changelogs,
    latest_changelog: changelogs.length > 0 ? changelogs[changelogs.length - 1] : null,
    vcs_system: system?.system ?? null,
    vcs_tags: tags,
    vcs_status: readVcsStatus(root),
    git_tags: tags,
    package_tag: packageVersion ? tagForVersion(tags, packageVersion) : null,
    latest_tag: tags.length > 0 ? tags[tags.length - 1] : null,
    suggested_range: suggestion.suggested_range,
    basis: suggestion.basis,
    issues: audit.issues,
    warnings: audit.warnings,
  };
}

/** Validate and normalize a version range such as `v0.2.0..v0.3.0`. */
export function parseVersionRange(raw: string): string | null {
  const text = raw.trim().replace(/\s+/g, "");
  if (!text) return null;
  const parts = text.split(/\.{2,}/);
  if (parts.length > 2) return null;
  const start = normalizeVersion(parts[0]);
  if (!start) return null;
  if (parts.length === 1) return `v${start}`;
  const end = normalizeVersion(parts[1]);
  if (!end) return null;
  if (compareSemver(start, end) > 0) return null;
  return start === end ? `v${start}` : `v${start}..v${end}`;
}

// --- Tooling Ladder ---------------------------------------------------
export type ProjectStep = "format" | "lint" | "test" | "build";

interface ManifestInfo {
  manifest: string;
  type: string;
  test?: string[];
  format?: string[];
  lint?: string[];
  build?: string[];
}

const MANIFEST_PRIORITY: ManifestInfo[] = [
  {
    manifest: "pyproject.toml",
    type: "python",
    test: ["uv", "run", "pytest"],
    format: ["uv", "run", "ruff", "format"],
    lint: ["uv", "run", "ruff", "check"],
  },
  {
    manifest: "Cargo.toml",
    type: "rust",
    test: ["cargo", "test"],
    format: ["cargo", "fmt"],
    lint: ["cargo", "clippy"],
    build: ["cargo", "build"],
  },
  {
    manifest: "go.mod",
    type: "go",
    test: ["go", "test", "./..."],
    format: ["gofmt", "-l", "."],
    lint: ["go", "vet", "./..."],
    build: ["go", "build", "./..."],
  },
  {
    manifest: "package.json",
    type: "node",
    test: ["pnpm", "test"],
    format: ["pnpm", "run", "format"],
    lint: ["pnpm", "run", "lint"],
    build: ["pnpm", "run", "build"],
  },
  { manifest: "Makefile", type: "makefile", test: ["make", "test"], build: ["make", "build"] },
  { manifest: "CMakeLists.txt", type: "cmake", test: ["ctest"], build: ["cmake", "--build", "."] },
];

function detectManifest(root: string): ManifestInfo | null {
  for (const entry of MANIFEST_PRIORITY) {
    if (fs.existsSync(path.join(root, entry.manifest))) return entry;
  }
  return null;
}

interface LockfileInfo {
  lockfile: string;
  commands: Partial<Record<ProjectStep, string[]>>;
}

const LOCKFILE_PRIORITY: LockfileInfo[] = [
  {
    lockfile: "Cargo.lock",
    commands: {
      test: ["cargo", "test"],
      format: ["cargo", "fmt"],
      lint: ["cargo", "clippy"],
      build: ["cargo", "build"],
    },
  },
  {
    lockfile: "go.sum",
    commands: {
      test: ["go", "test", "./..."],
      format: ["gofmt", "-l", "."],
      lint: ["go", "vet", "./..."],
      build: ["go", "build", "./..."],
    },
  },
  {
    lockfile: "pnpm-lock.yaml",
    commands: {
      test: ["pnpm", "test"],
      format: ["pnpm", "run", "format"],
      lint: ["pnpm", "run", "lint"],
      build: ["pnpm", "run", "build"],
    },
  },
  {
    lockfile: "package-lock.json",
    commands: {
      test: ["npm", "test"],
      format: ["npm", "run", "format"],
      lint: ["npm", "run", "lint"],
      build: ["npm", "run", "build"],
    },
  },
  {
    lockfile: "yarn.lock",
    commands: {
      test: ["yarn", "test"],
      format: ["yarn", "format"],
      lint: ["yarn", "lint"],
      build: ["yarn", "build"],
    },
  },
  {
    lockfile: "bun.lock",
    commands: {
      test: ["bun", "test"],
      format: ["bun", "run", "format"],
      lint: ["bun", "run", "lint"],
      build: ["bun", "run", "build"],
    },
  },
  {
    lockfile: "uv.lock",
    commands: {
      test: ["uv", "run", "pytest"],
      format: ["uv", "run", "ruff", "format"],
      lint: ["uv", "run", "ruff", "check"],
    },
  },
  {
    lockfile: "poetry.lock",
    commands: {
      test: ["poetry", "run", "pytest"],
      format: ["poetry", "run", "ruff", "format"],
      lint: ["poetry", "run", "ruff", "check"],
    },
  },
  {
    lockfile: "mix.lock",
    commands: {
      test: ["mix", "test"],
      format: ["mix", "format"],
      build: ["mix", "compile"],
    },
  },
  {
    lockfile: "Gemfile.lock",
    commands: {
      test: ["bundle", "exec", "rake"],
      lint: ["bundle", "exec", "rubocop"],
    },
  },
  {
    lockfile: "composer.lock",
    commands: { test: ["composer", "test"] },
  },
  {
    lockfile: "deno.lock",
    commands: {
      test: ["deno", "task", "test"],
      format: ["deno", "fmt"],
      lint: ["deno", "lint"],
      build: ["deno", "task", "build"],
    },
  },
  {
    lockfile: "gradle.lockfile",
    commands: { test: ["gradle", "test"], build: ["gradle", "build"] },
  },
];

function detectLockfile(root: string): LockfileInfo | null {
  for (const entry of LOCKFILE_PRIORITY) {
    if (fs.existsSync(path.join(root, entry.lockfile))) return entry;
  }
  return null;
}

/** List the targets that a Makefile declares. */
export function listMakeTargets(root: string): string[] {
  const targets = new Set<string>();
  const makefile = path.join(root, "Makefile");
  if (!fs.existsSync(makefile)) return [];
  const lines = fs.readFileSync(makefile, "utf-8").split("\n");
  let continuation = "";
  for (const line of lines) {
    if (line.startsWith("\t")) continue;
    const combined = continuation + line.trimEnd();
    if (combined.endsWith("\\")) {
      continuation = combined.slice(0, -1);
      continue;
    }
    continuation = "";
    const trimmed = combined.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(".")) continue;
    if (/[:+?]=/.test(trimmed)) continue;
    const match = trimmed.match(/^([A-Za-z0-9_][A-Za-z0-9_.%/-]*)\s*:/);
    if (match) targets.add(match[1]);
  }
  return [...targets].sort();
}

function declaresMiseTask(root: string, kind: ProjectStep): boolean {
  const file = path.join(root, "mise.toml");
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, "utf-8");
  return new RegExp(`^\\s*${kind}\\s*=`, "m").test(text) ||
    new RegExp(`^\\s*\\[tasks\\.${kind}\\]`, "m").test(text);
}

function declaresJustRecipe(root: string, kind: ProjectStep): boolean {
  const file = path.join(root, "justfile");
  if (!fs.existsSync(file)) return false;
  return new RegExp(`^${kind}(\\s+\\S+)*\\s*:`, "m").test(fs.readFileSync(file, "utf-8"));
}

function declaresTaskfileTask(root: string, kind: ProjectStep): boolean {
  const file = path.join(root, "Taskfile.yml");
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, "utf-8");
  if (!/^tasks\s*:/m.test(text)) return false;
  return new RegExp(`^\\s+${kind}\\s*:(\\s|$)`, "m").test(text);
}

function listPackageScripts(root: string): Record<string, string> {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));
    return (pkg.scripts ?? {}) as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * Resolve the command for one step.
 *
 * A task runner wins only when its file declares the step. A manifest
 * command comes next. A lockfile names the tool when no runner or manifest
 * matches. A package script is the final fallback.
 */
export function resolveCommand(root: string, kind: ProjectStep): string[] | null {
  if (listMakeTargets(root).includes(kind)) return ["make", kind];
  if (declaresMiseTask(root, kind)) return ["mise", "run", kind];
  if (declaresJustRecipe(root, kind)) return ["just", kind];
  if (declaresTaskfileTask(root, kind)) return ["task", kind];

  const manifest = detectManifest(root);
  const command = manifest?.[kind];
  const scripts = listPackageScripts(root);
  if (command && command.length > 0 && manifest?.type !== "makefile") {
    // A package.json manifest names a command only when the script exists.
    if (manifest?.type !== "node" || scripts[kind]) return command;
  }
  const lockCommand = detectLockfile(root)?.commands[kind];
  if (lockCommand && lockCommand.length > 0) return lockCommand;
  if (scripts[kind]) return ["pnpm", "run", kind];
  return null;
}

export interface CommandResult {
  code: number;
  output: string;
  truncated: boolean;
}

function truncateOutput(text: string): { output: string; truncated: boolean } {
  if (text.length <= MAX_COMMAND_OUTPUT_CHARS) return { output: text || "(no output)", truncated: false };
  return { output: text.slice(0, MAX_COMMAND_OUTPUT_CHARS), truncated: true };
}

function runCommand(command: string[], cwd: string): CommandResult {
  try {
    const stdout = execFileSync(command[0], command.slice(1), {
      cwd,
      encoding: "utf-8",
      timeout: commandTimeout(),
      env: { ...process.env, NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const truncated = truncateOutput(stdout);
    return { code: 0, ...truncated };
  } catch (error: any) {
    const text = `${error?.stdout ?? ""}${error?.stderr ?? ""}`.trim() || messageOf(error);
    const truncated = truncateOutput(text);
    return {
      code: typeof error?.status === "number" ? error.status : 1,
      ...truncated,
    };
  }
}

export type GateStep = {
  status: "passed" | "failed" | "skipped" | "skipped_after_failure" | "dry_run";
  command?: string;
  exitCode?: number;
  output?: string;
  truncated?: boolean;
};

/** Run format, lint, test, and build with the Tooling Ladder. */
export function runQualityGate(root: string, dryRun = false): {
  steps: Record<string, GateStep>;
  failures: number;
} {
  const steps: Record<string, GateStep> = {};
  let failures = 0;
  let failedEarlier = false;
  for (const step of ["format", "lint", "test", "build"] as ProjectStep[]) {
    const command = resolveCommand(root, step);
    if (!command) {
      steps[step] = { status: "skipped" };
      continue;
    }
    if (dryRun) {
      steps[step] = { status: "dry_run", command: command.join(" ") };
      continue;
    }
    if (failedEarlier) {
      steps[step] = { status: "skipped_after_failure", command: command.join(" ") };
      continue;
    }
    const result = runCommand(command, root);
    if (result.code === 0) {
      steps[step] = {
        status: "passed",
        command: command.join(" "),
        exitCode: 0,
        output: result.output,
        truncated: result.truncated,
      };
    } else {
      failures++;
      failedEarlier = true;
      steps[step] = {
        status: "failed",
        command: command.join(" "),
        exitCode: result.code,
        output: result.output,
        truncated: result.truncated,
      };
    }
  }
  return { steps, failures };
}

// --- Check orchestration -----------------------------------------------
/**
 * Cross-skill calls that jh declares to lccst, keyed by jh command.
 *
 * The entries mirror the table in SKILL.md. An empty list names a command
 * that makes no call into lccst.
 */
export const JH_TO_LCCST: Readonly<Record<string, readonly string[]>> = {
  "/jh:plan": ["/init", "/tooling"],
  "/jh:impl": ["/tooling"],
  "/jh:check": ["/verify"],
  "/jh:clear": ["/compliance", "/audit"],
  "/jh:version": [],
};

/**
 * Build the arguments of one MCP call into lccst.
 *
 * The caller marker and call depth enforce the one-hop rule. `root` is the
 * workspace path and `dryRun` previews the gate without running commands.
 */
export function lccstCallArguments(root: string, dryRun: boolean): Record<string, unknown> {
  return { path: root, dryRun, mode: "strict", caller: "jh", callDepth: 1 };
}

/** The quality gate results returned by lccst `/verify`. */
export interface VerifyResult {
  /** One entry per gate step, keyed by the step name. */
  steps: Record<string, unknown>;
  /** The number of steps that ran and failed. */
  failures: number;
}

/** Delegate the gate to lccst. A null result means that lccst is absent. */
export type VerifyInvoker = (root: string, dryRun: boolean) => Promise<VerifyResult | null>;

/** The outcome of a plan audit and its quality gate. */
export interface ProjectCheck {
  plan: PlanAudit;
  checks: Record<string, unknown>;
  check_failures: number;
  dry_run: boolean;
  gate: "lccst" | "jh" | "skipped";
  passed: boolean;
}

function lccstServerPath(): string | null {
  const configured = process.env.JH_LCCST_PATH?.trim();
  const candidates = configured
    ? [path.resolve(configured), path.resolve(ROOT, "..", "lccst", "dist", "index.js")]
    : [path.resolve(ROOT, "..", "lccst", "dist", "index.js")];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function callLccstVerify(serverPath: string, root: string, dryRun: boolean): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [serverPath], { stdio: ["pipe", "pipe", "pipe"] });
    let buffer = "";
    let settled = false;
    let timer: NodeJS.Timeout;
    const finish = (error: Error | null, value?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      if (error) reject(error);
      else resolve(value);
    };
    timer = setTimeout(() => finish(new Error("lccst verify timed out")), commandTimeout());
    child.stdout.setEncoding("utf-8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      let end = buffer.indexOf("\n");
      while (end >= 0 && !settled) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        if (line) {
          try {
            const frame = JSON.parse(line) as { id?: number };
            if (frame.id === 3) {
              finish(null, frame);
              return;
            }
          } catch {
            // A non-JSON line is a server log, not a reply frame.
          }
        }
        end = buffer.indexOf("\n");
      }
    });
    child.on("error", (error) => finish(error));
    child.on("exit", () => finish(new Error("lccst verify ended without a reply")));
    child.stdin.on("error", (error) => finish(error));
    child.stderr.resume();
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "jh", version: "0.9.3" },
        },
      }) + "\n",
    );
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "verify",
          arguments: lccstCallArguments(root, dryRun),
        },
      }) + "\n",
    );
  });
}

/** Invoke lccst `/verify` through the local MCP server, or report absence. */
export const invokeLccstVerify: VerifyInvoker = async (root, dryRun) => {
  const serverPath = lccstServerPath();
  if (!serverPath) return null;
  try {
    const reply = await callLccstVerify(serverPath, root, dryRun) as {
      result?: { structuredContent?: unknown };
    };
    const envelope = reply?.result?.structuredContent;
    if (!isRecord(envelope) || envelope.success === false) return null;
    const payload = isRecord(envelope.payload) ? envelope.payload : envelope;
    return {
      steps: isRecord(payload.steps) ? payload.steps : {},
      failures: typeof payload.failures === "number" ? payload.failures : 0,
    };
  } catch {
    return null;
  }
};

/**
 * Audit a plan, then run or skip the quality gate.
 *
 * A normal check delegates the gate to lccst `/verify`. When lccst is absent,
 * jh runs the built-in Tooling Ladder. An audit-only check never calls lccst
 * and never runs the Tooling Ladder. A caller may pass an invoker for tests.
 */
export async function checkProject(
  root: string,
  options: { auditOnly?: boolean; dryRun?: boolean } = {},
  invoke: VerifyInvoker = invokeLccstVerify,
): Promise<ProjectCheck> {
  const plan = auditPlan(root);
  const dryRun = options.dryRun === true;
  if (options.auditOnly === true) {
    return {
      plan,
      checks: {},
      check_failures: 0,
      dry_run: dryRun,
      gate: "skipped",
      passed: plan.issues.length === 0,
    };
  }
  const delegated = await invoke(root, dryRun);
  if (delegated) {
    return {
      plan,
      checks: delegated.steps,
      check_failures: delegated.failures,
      dry_run: dryRun,
      gate: "lccst",
      passed: plan.issues.length === 0 && delegated.failures === 0,
    };
  }
  const gate = runQualityGate(root, dryRun);
  return {
    plan,
    checks: gate.steps,
    check_failures: gate.failures,
    dry_run: dryRun,
    gate: "jh",
    passed: plan.issues.length === 0 && gate.failures === 0,
  };
}

// --- MCP server --------------------------------------------------------
const server = new McpServer({
  name: "jh",
  version: "0.9.3",
});

/** Return the SKILL.md file so a host can load the bare skill. */
server.registerPrompt(
  "jh",
  { description: "Return the jh SKILL.md content for the active workspace." },
  async () => {
    try {
      const skill = fs.readFileSync(path.resolve(ROOT, "SKILL.md"), "utf-8");
      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Active workspace root: ${WORKSPACE}\n\nFollow this skill:\n\n${skill}`,
            },
          },
        ],
      };
    } catch (error) {
      return {
        messages: [
          {
            role: "user",
            content: { type: "text", text: `Cannot load SKILL.md: ${messageOf(error)}` },
          },
        ],
      };
    }
  },
);

const PATH_ARG = z
  .string()
  .optional()
  .default(".")
  .describe("Workspace-relative or absolute project path; default is the workspace root.");

// Tool: /jh:plan
server.registerTool(
  "plan",
  {
    description:
      "Inspect PLAN.md, report version progress, and suggest a version range when no plan exists. " +
      "Enforces one *plan.md per project.",
    inputSchema: {
      path: PATH_ARG,
      versionRange: z
        .string()
        .optional()
        .describe("Version range to plan, such as v0.2.0 or v0.2.0..v0.3.0."),
    },
    outputSchema: ENVELOPE_OUTPUT_SCHEMA,
  },
  async (args) => {
    try {
      const resolved = targetOrError("/jh:plan", args?.path);
      if ("reply" in resolved) return resolved.reply;
      const { target } = resolved;
      const planFiles = findPlanFiles(target);
      if (planFiles.length > 1) {
        return errorReply(
          "/jh:plan",
          `Found ${planFiles.length} plan files: ${planFiles.join(", ")}. ` +
            "Keep no more than one *plan.md. Merge them into PLAN.md first.",
        );
      }
      const requested = args?.versionRange ? parseVersionRange(args.versionRange) : null;
      if (args?.versionRange && !requested) {
        return errorReply(
          "/jh:plan",
          `"${args.versionRange}" is not a version range. Use v0.2.0 or v0.2.0..v0.3.0.`,
        );
      }

      if (planFiles.length === 1) {
        const audit = auditPlan(target);
        const { plan } = readPlan(target);
        if (plan.versions.length === 0) {
          const suggestion = suggestVersionRange(target);
          if (requested) {
            return envelope(
              "/jh:plan",
              {
                plan_file: audit.plan_file,
                version_range: requested,
                suggested_range: suggestion.suggested_range,
              },
              `Write the first version section ${requested} in PLAN.md. Group related features.`,
            );
          }
          return envelope(
            "/jh:plan",
            { plan_file: audit.plan_file, ...suggestion, requires_confirmation: true },
            `Ask the user to approve ${suggestion.suggested_range}. Then add that version to PLAN.md.`,
          );
        }
        const stats = plan.versions.map(versionStats);
        const next = selectImplTargets(plan).targets;
        const nextVersion = next[0]?.version ?? null;
        const payload = {
          plan_file: audit.plan_file,
          versions: stats,
          completed_versions: audit.completed_versions,
          pending_versions: audit.pending_versions,
          pending_items: audit.pending_items,
          next_version: nextVersion,
          issues: audit.issues,
          warnings: audit.warnings,
        };
        return envelope(
          "/jh:plan",
          payload,
          audit.issues.length > 0
            ? "Fix the plan issues, then run /jh:plan again."
            : audit.pending_items > 0
              ? "Ask the user to approve the plan, then run /jh:impl to implement the pending items."
              : "Run /jh:check, then run /jh:clear for each completed version.",
        );
      }

      const suggestion = suggestVersionRange(target);
      if (requested) {
        return envelope(
          "/jh:plan",
          { plan_file: null, version_range: requested, suggested_range: suggestion.suggested_range },
          `Write PLAN.md with one version section per release in ${requested}. ` +
            "Group related features and spread them evenly.",
        );
      }
      return envelope(
        "/jh:plan",
        {
          plan_file: null,
          suggested_range: suggestion.suggested_range,
          current_version: suggestion.current_version,
          basis: suggestion.basis,
          requires_confirmation: true,
        },
        `Ask the user to approve ${suggestion.suggested_range}. Then write PLAN.md.`,
      );
    } catch (error) {
      return errorReply("/jh:plan", messageOf(error));
    }
  },
);

// Tool: /jh:impl
server.registerTool(
  "impl",
  {
    description:
      "Select and return the pending plan features that an implementation must change, " +
      "or mark one feature complete after the code change.",
    inputSchema: {
      path: PATH_ARG,
      version: z.string().optional().describe("Version to implement, such as v0.2.0."),
      feature: z.string().optional().describe("Feature title, or a unique part of one."),
      complete: z
        .boolean()
        .optional()
        .default(false)
        .describe("Mark the selected feature complete after the change."),
      items: z
        .array(z.string())
        .optional()
        .describe("Item text fragments to mark complete. Default is every pending item."),
    },
    outputSchema: ENVELOPE_OUTPUT_SCHEMA,
  },
  async (args) => {
    try {
      const resolved = targetOrError("/jh:impl", args?.path);
      if ("reply" in resolved) return resolved.reply;
      const { target } = resolved;
      const { file, plan, planFiles } = readPlan(target);
      if (!file) return errorReply("/jh:impl", `No ${PLAN_NAME} found. Run /jh:plan first.`);
      if (planFiles.length > 1) {
        return errorReply(
          "/jh:impl",
          `Found ${planFiles.length} plan files: ${planFiles.join(", ")}. Keep no more than one *plan.md.`,
        );
      }
      if (plan.errors.length > 0) {
        return errorReply("/jh:impl", `PLAN.md has errors: ${plan.errors[0]}`);
      }

      if (args?.complete) {
        if (!args.version || !args.feature) {
          return errorReply(
            "/jh:impl",
            "The complete action needs both version and feature.",
          );
        }
        const result = markFeatureComplete(
          target,
          args.version,
          args.feature,
          args.items,
        );
        return envelope(
          "/jh:impl",
          result,
          result.remaining === 0
            ? "Feature complete. Run /jh:check."
            : `Run /jh:impl with complete again after ${result.remaining} more item(s).`,
        );
      }

      const selection = selectImplTargets(plan, args?.version, args?.feature);
      if (selection.errors.length > 0) {
        return errorReply("/jh:impl", selection.errors.join(" "));
      }
      if (selection.targets.length === 0) {
        return envelope(
          "/jh:impl",
          { pending_features: 0 },
          "The selected scope has no pending item. Run /jh:check.",
        );
      }

      // An `items` filter narrows the pending work. The same fragments mark
      // the items complete, so selection and completion use one vocabulary.
      const filters = (args?.items ?? []).map((item) => item.trim()).filter(Boolean);
      const narrowed = selection.targets
        .map(({ version, feature }) => ({
          version,
          feature,
          pending: feature.items.filter(
            (item) =>
              !item.checked &&
              (filters.length === 0 ||
                filters.some((fragment) => item.text.toLowerCase().includes(fragment.toLowerCase()))),
          ),
        }))
        .filter((entry) => entry.pending.length > 0);
      if (narrowed.length === 0) {
        return errorReply(
          "/jh:impl",
          `No pending item matches: ${filters.join(", ")}.`,
        );
      }
      const payload = {
        version: narrowed[0].version,
        features: narrowed.map(({ feature, pending }) => ({
          title: feature.title,
          files: feature.files.map((op) =>
            op.to ? `${op.action} ${op.path} -> ${op.to}` : `${op.action} ${op.path}`,
          ),
          pending_items: pending.map((item) => item.text),
          checked_items: feature.items.filter((item) => item.checked).length,
        })),
        rules: [
          "Change only the listed files and the listed items.",
          "Do not start a feature that PLAN.md does not list.",
          "One call covers one version. Ask before you implement another version.",
          "Mark each finished feature complete with the same tool and complete=true.",
        ],
      };
      return envelope(
        "/jh:impl",
        payload,
        "Implement the listed items, then run /jh:check. Mark each feature complete as it finishes.",
      );
    } catch (error) {
      return errorReply("/jh:impl", messageOf(error));
    }
  },
);

// Tool: /jh:check
server.registerTool(
  "check",
  {
    description:
      "Audit the plan, then delegate the quality gate to lccst /verify. " +
      "Run the built-in Tooling Ladder when lccst is absent.",
    inputSchema: {
      path: PATH_ARG,
      runChecks: z
        .boolean()
        .optional()
        .default(true)
        .describe("Run the project quality gate. Set false to audit the plan only."),
      auditOnly: z
        .boolean()
        .optional()
        .default(false)
        .describe("Audit the plan only. Skip the Tooling Ladder and never call lccst /verify."),
      dryRun: z
        .boolean()
        .optional()
        .default(false)
        .describe("Report the commands without running them."),
    },
    outputSchema: ENVELOPE_OUTPUT_SCHEMA,
  },
  async (args) => {
    try {
      const resolved = targetOrError("/jh:check", args?.path);
      if ("reply" in resolved) return resolved.reply;
      const { target } = resolved;
      const auditOnly = args?.auditOnly === true || args?.runChecks === false;
      const result = await checkProject(target, {
        auditOnly,
        dryRun: args?.dryRun === true,
      });
      return envelope(
        "/jh:check",
        { ...result },
        result.passed
          ? "Plan and project checks pass. Run /jh:clear for each completed version."
          : "Fix every issue and failed check, then run /jh:check again.",
        result.passed,
      );
    } catch (error) {
      return errorReply("/jh:check", messageOf(error));
    }
  },
);

// Tool: /jh:clear
server.registerTool(
  "clear",
  {
    description:
      "Write the changelog of a fully implemented version and remove it from PLAN.md. " +
      "Refuses any version with an unchecked item.",
    inputSchema: {
      path: PATH_ARG,
      version: z
        .string()
        .optional()
        .describe("Version to clear, such as v0.1.0. Default is every completed version."),
      dryRun: z
        .boolean()
        .optional()
        .default(false)
        .describe("Report the changelog and removal without writing files."),
    },
    outputSchema: ENVELOPE_OUTPUT_SCHEMA,
  },
  async (args) => {
    try {
      const resolved = targetOrError("/jh:clear", args?.path);
      if ("reply" in resolved) return resolved.reply;
      const result = clearVersions(resolved.target, args?.version, args?.dryRun === true);
      return envelope(
        "/jh:clear",
        { ...result },
        result.dry_run
          ? "Dry run complete. Run /jh:clear without dryRun to write the files."
          : "Changelog written and implemented version removed. Run /jh:check.",
      );
    } catch (error) {
      return errorReply("/jh:clear", messageOf(error));
    }
  },
);

// Tool: /jh:version
server.registerTool(
  "version",
  {
    description:
      "Report the package version, the plan progress, the changelog files, and the " +
      "suggested next range. Read-only.",
    inputSchema: {
      path: PATH_ARG,
    },
    outputSchema: ENVELOPE_OUTPUT_SCHEMA,
  },
  async (args) => {
    try {
      const resolved = targetOrError("/jh:version", args?.path);
      if ("reply" in resolved) return resolved.reply;
      const summary = versionSummary(resolved.target);
      return envelope(
        "/jh:version",
        { ...summary },
        !summary.plan_file
          ? "Run /jh:plan to write a plan."
          : summary.versions.length === 0
            ? `Run /jh:plan with ${summary.suggested_range} to add work.`
            : summary.next_version
              ? `Run /jh:impl to implement v${summary.next_version}.`
              : "Run /jh:check, then run /jh:clear for each completed version.",
      );
    } catch (error) {
      return errorReply("/jh:version", messageOf(error));
    }
  },
);

// --- Start transport or run the release tag action ---------------------
const isMainModule =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMainModule) {
  if (process.argv[2] === "tag") {
    const version = process.argv[3];
    if (!version || !normalizeVersion(version)) {
      console.error("Usage: node dist/index.js tag <major.minor.patch>");
      process.exitCode = 1;
    } else {
      const result = createVcsTag(process.cwd(), version);
      console.log(JSON.stringify(result));
      if (!result.created || !result.pushed) process.exitCode = 1;
    }
  } else {
    const transport = new StdioServerTransport();
    await server.connect(transport);
  }
}
