import assert from "node:assert/strict";
import { checkProject, invokeLccstVerify } from "../src/index.ts";

const root = process.cwd();
const result = await checkProject(root, { dryRun: true }, invokeLccstVerify);

if (result.gate !== "lccst") {
  console.log("Skip: lccst is not available at JH_LCCST_PATH or ../lccst/dist/index.js.");
  process.exit(0);
}

assert.equal(result.passed, true, "the delegated check passes");
assert.ok(Object.keys(result.checks).length > 0, "lccst returned gate steps");
console.log("Pass: /jh:check handed the quality gate to lccst /verify.");
console.log(`Gate steps: ${Object.keys(result.checks).join(", ")}`);
