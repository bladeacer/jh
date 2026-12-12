import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const target = process.argv[2];
const versionText = "\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?";

if (!target || !new RegExp(`^${versionText}$`).test(target)) {
  console.error("Usage: pnpm tsx scripts/bump-version.ts <major.minor.patch>[-prerelease]");
  process.exit(1);
}

const files = [
  {
    file: "package.json",
    pattern: new RegExp(`"version":\\s*"${versionText}"`, "g"),
    replacement: `"version": "${target}"`,
  },
  {
    file: "src/index.ts",
    pattern: new RegExp(`version:\\s*"${versionText}"`, "g"),
    replacement: `version: "${target}"`,
  },
  {
    file: "SKILL.md",
    pattern: new RegExp(`version:\\s*"${versionText}"`, "g"),
    replacement: `version: "${target}"`,
  },
];

let failed = false;

for (const entry of files) {
  const full = path.join(root, entry.file);
  if (!fs.existsSync(full)) {
    console.warn(`Skip: ${entry.file} does not exist.`);
    continue;
  }
  const content = fs.readFileSync(full, "utf-8");
  if (!entry.pattern.test(content)) {
    console.error(`Error: no version string in ${entry.file}.`);
    failed = true;
    continue;
  }
  fs.writeFileSync(full, content.replace(entry.pattern, entry.replacement), "utf-8");
  console.log(`Updated: ${entry.file}`);
}

if (failed) {
  console.error("Status: version sync failed.");
  process.exit(1);
}

console.log(`Status: version synced to ${target}.`);
