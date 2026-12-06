export declare function resolveTarget(raw: string | undefined, base?: string): string | null;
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
/**
 * Normalize a version argument. The result keeps a prerelease suffix, such
 * as `0.2.0-beta.1`, and drops the leading `v`. Build metadata is not a
 * plan version, so it returns null.
 */
export declare function normalizeVersion(raw: string): string | null;
/**
 * Compare two semantic versions. A prerelease sorts before its final
 * release, and prerelease identifiers follow the semantic version rules.
 * Invalid versions fall back to a numeric comparison of their first three
 * parts.
 */
export declare function compareSemver(a: string, b: string): number;
/**
 * Parse the content of a plan file.
 *
 * A plan holds version headings (`## v0.1.0`), feature headings
 * (`### Title`), an optional `Files:` block per feature, and checkbox
 * items. The parser collects structural errors instead of guessing.
 */
export declare function parsePlan(content: string): ParsedPlan;
/** List every `*plan.md` file in the project root, case-insensitively. */
export declare function findPlanFiles(root: string): string[];
/** Read and parse the canonical plan file. */
export declare function readPlan(root: string): {
    file: string | null;
    planFiles: string[];
    content: string;
    plan: ParsedPlan;
};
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
export declare function versionStats(version: PlanVersion): VersionStats;
/** Return the versions that hold no pending item, in ascending order. */
export declare function completedVersions(plan: ParsedPlan): PlanVersion[];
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
export declare function selectImplTargets(plan: ParsedPlan, versionFilter?: string, featureFilter?: string): {
    targets: ImplTarget[];
    errors: string[];
};
/**
 * Mark checkbox items of one feature as done.
 *
 * A feature name that matches no feature is an error. A feature name that
 * matches more than one feature is an error. The `items` list holds text
 * fragments; when it is absent, every unchecked item of the feature is
 * marked.
 */
export declare function markFeatureComplete(root: string, versionFilter: string, featureFilter: string, items?: string[]): {
    version: string;
    feature: string;
    marked: string[];
    remaining: number;
};
/** The directory and filename template of a project's versioned changelogs. */
export interface ChangelogConfig {
    directory: string;
    filename: string;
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
export declare function readChangelogConfig(root: string): ChangelogConfig;
/** Generate changelog text from the checked plan features of one version. */
export declare function generateChangelog(version: string, features: PlanFeature[], date?: string): string;
/** Rewrite the changelog index from every versioned changelog file. */
export declare function writeChangelogIndex(root: string): void;
/** Remove one version section from plan content. */
export declare function removeVersionSection(content: string, version: string): string;
export interface ClearResult {
    written: string[];
    kept: string[];
    removed: string[];
    remaining_versions: string[];
    dry_run: boolean;
}
/**
 * Write the changelog of a completed version and remove that version from
 * PLAN.md.
 *
 * The action refuses to touch a version that holds an unchecked item. A
 * changelog that already exists is kept unchanged.
 */
export declare function clearVersions(root: string, versionFilter?: string, dryRun?: boolean): ClearResult;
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
export declare function changelogWarnings(root: string, plan: ParsedPlan, today?: string): string[];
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
export declare function auditPlan(root: string): PlanAudit;
/** List the local git tags of a workspace, or an empty list outside a repository. */
export declare function readGitTags(root: string): string[];
/** Suggest the next version that a new plan must cover. */
export declare function suggestVersionRange(root: string): {
    current_version: string;
    suggested_range: string;
    basis: string;
};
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
export declare function versionSummary(root: string): VersionSummary;
/** Validate and normalize a version range such as `v0.2.0..v0.3.0`. */
export declare function parseVersionRange(raw: string): string | null;
export type ProjectStep = "format" | "lint" | "test" | "build";
/** List the targets that a Makefile declares. */
export declare function listMakeTargets(root: string): string[];
/**
 * Resolve the command for one step.
 *
 * A task runner wins only when its file declares the step. A manifest
 * command comes next. A lockfile names the tool when no runner or manifest
 * matches. A package script is the final fallback.
 */
export declare function resolveCommand(root: string, kind: ProjectStep): string[] | null;
export interface CommandResult {
    code: number;
    output: string;
    truncated: boolean;
}
export type GateStep = {
    status: "passed" | "failed" | "skipped" | "skipped_after_failure" | "dry_run";
    command?: string;
    exitCode?: number;
    output?: string;
    truncated?: boolean;
};
/** Run format, lint, test, and build with the Tooling Ladder. */
export declare function runQualityGate(root: string, dryRun?: boolean): {
    steps: Record<string, GateStep>;
    failures: number;
};
/**
 * Cross-skill calls that jh declares to lccst, keyed by jh command.
 *
 * The entries mirror the table in SKILL.md. An empty list names a command
 * that makes no call into lccst.
 */
export declare const JH_TO_LCCST: Readonly<Record<string, readonly string[]>>;
/**
 * Build the arguments of one MCP call into lccst.
 *
 * The caller marker and call depth enforce the one-hop rule. `root` is the
 * workspace path and `dryRun` previews the gate without running commands.
 */
export declare function lccstCallArguments(root: string, dryRun: boolean): Record<string, unknown>;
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
/** Invoke lccst `/verify` through the local MCP server, or report absence. */
export declare const invokeLccstVerify: VerifyInvoker;
/**
 * Audit a plan, then run or skip the quality gate.
 *
 * A normal check delegates the gate to lccst `/verify`. When lccst is absent,
 * jh runs the built-in Tooling Ladder. An audit-only check never calls lccst
 * and never runs the Tooling Ladder. A caller may pass an invoker for tests.
 */
export declare function checkProject(root: string, options?: {
    auditOnly?: boolean;
    dryRun?: boolean;
}, invoke?: VerifyInvoker): Promise<ProjectCheck>;
