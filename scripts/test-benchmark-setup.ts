import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectRegistryModels,
  filterChoices,
  formatMenu,
  isAgentic,
  isFree,
  isFreeByPrice,
  pipeRefusal,
  toChoice,
} from "./benchmark-picker.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LCCST = path.resolve(ROOT, "..", "lccst");
const SUBPROJECTS = ["python-http-server", "go-login-crud"];
const VARIANTS = ["plain", "jh", "lccst", "jh-lccst"];

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`Pass: ${name}`);
}

function read(relative: string): string {
  return fs.readFileSync(path.join(ROOT, relative), "utf-8");
}

function readLccst(relative: string): string {
  return fs.readFileSync(path.join(LCCST, relative), "utf-8");
}

function run(command: string, args: string[], cwd: string, input?: string): string {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf-8",
    input,
    env: { ...process.env, BENCH_TMP: fs.mkdtempSync(path.join(os.tmpdir(), "jh-bench-setup-")) },
  });
}

console.log("jh benchmark setup checks\n");

check("the planned files exist", () => {
  for (const relative of [
    "Makefile",
    "package.json",
    "README.md",
    "AGENTS.md",
    "playground/README.md",
    "playground/guide.md",
    "playground/agent-prompt.md",
    "playground/agent-prompt-plain.md",
    "playground/benchmarks/run_benchmark.py",
    "scripts/benchmark-picker.ts",
    "scripts/update_readme_benchmarks.py",
    "scripts/test-benchmark-setup.ts",
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, relative)), `${relative} is missing`);
  }
  for (const relative of [
    "Makefile",
    "README.md",
    "playground/agent-prompt.md",
    "playground/guide.md",
    "playground/README.md",
    "playground/benchmarks/run_benchmark.py",
    "scripts/test-bench-run.py",
  ]) {
    assert.ok(fs.existsSync(path.join(LCCST, relative)), `lccst/${relative} is missing`);
  }
});

check("the jh runner holds two subprojects and four variants", () => {
  const source = read("playground/benchmarks/run_benchmark.py");
  assert.match(source, /PROJECT_ORDER = \["python-http-server", "go-login-crud"\]/);
  assert.match(source, /VARIANTS = \["plain", "jh", "lccst", "jh-lccst"\]/);
  assert.ok(!source.includes("react-timer"), "the runner still names react-timer");
  assert.ok(!source.includes("def compute_robustness_score"), "the runner scores a plan");
  assert.ok(!source.includes("SCORE_PASSED"), "the runner scores a plan");
  assert.match(source, /shutil\.copyfile/, "the runner does not copy the plans");
  assert.match(source, /PLAN-\{version\}\.md/, "the runner does not version the plans");
});

check("the jh documents describe the four variants and no scoring", () => {
  const prompt = read("playground/agent-prompt.md");
  const guide = read("playground/README.md");
  const assignment = read("playground/guide.md");
  for (const variant of VARIANTS) {
    assert.ok(prompt.includes(variant), `the prompt omits ${variant}`);
    assert.ok(guide.includes(variant), `the playground README omits ${variant}`);
  }
  assert.match(prompt, /PLAN\.md/);
  assert.match(guide, /manual comparison/);
  assert.match(guide, /does not score a plan/);
  for (const subproject of SUBPROJECTS) {
    assert.ok(prompt.includes(subproject), `the prompt omits ${subproject}`);
    assert.ok(assignment.includes(subproject), `the guide omits ${subproject}`);
  }
  assert.match(assignment, /PLAN\.md/);
});

check("the jh Makefile pins the run matrix and the picker", () => {
  const makefile = read("Makefile");
  assert.match(makefile, /BENCH_SUBPROJECTS := python-http-server go-login-crud/);
  assert.match(makefile, /BENCH_VARIANTS := plain jh lccst jh-lccst/);
  assert.match(makefile, /benchmark-free:/);
  assert.match(makefile, /bench-list:/);
  assert.match(makefile, /bench-model:/);
  assert.match(makefile, /benchmark-dryrun:/);
  assert.match(makefile, /bench-report:/);
  assert.match(makefile, /bench-update:/);
  assert.match(makefile, /bench-cleanup:/);
  assert.match(makefile, /jh-SKILL\.md/);
  assert.match(makefile, /lccst-SKILL\.md/);
  const manifest = JSON.parse(read("package.json"));
  assert.match(manifest.scripts["test:benchmark-setup"], /test-benchmark-setup\.ts/);
  assert.match(manifest.scripts["bench:list"], /benchmark-picker\.ts --list/);
  assert.match(manifest.scripts.test, /test:benchmark-setup/);
});

check("the jh dry run expands to eight clean session launches", () => {
  const stdout = run("make", ["--no-print-directory", "-n", "benchmark-run"], ROOT);
  const launches = stdout.split('--prompt "Read AGENTS.md').length - 1;
  assert.equal(launches, SUBPROJECTS.length * VARIANTS.length);
  const announcements = stdout.split("[Harness] Session: ").length - 1;
  assert.equal(announcements, SUBPROJECTS.length * VARIANTS.length);
  for (const subproject of SUBPROJECTS) {
    for (const variant of VARIANTS) {
      const prompt = variant === "plain"
        ? `Write a plan for the ${subproject} subproject change. Do not implement it.`
        : `Write a plan for the ${subproject} subproject change for the ${variant} variant only`;
      assert.equal(stdout.split(prompt).length - 1, 1, `one prompt names ${subproject}/${variant}`);
    }
  }
  const lines = stdout.split("\n");
  const start = lines.findIndex((line) => line.includes("[Harness] Starting the plain sessions"));
  const end = lines.findIndex((line, index) => index > start && line.includes("bench-report"));
  assert.ok(start >= 0 && end > start, "the dry run prints a session block");
  const block = lines.slice(start + 1, end).join("\n");
  assert.ok(!block.includes("$(eval"), "the block holds a make eval function");
  assert.ok(!block.includes("\\\\"), "the block holds a doubled backslash");
  execFileSync("sh", ["-n"], { input: block, encoding: "utf-8" });
});

check("a plain session sees no skill name", () => {
  const plain = read("playground/agent-prompt-plain.md");
  const guide = read("playground/guide.md");
  assert.ok(!/jh/i.test(plain), "the plain prompt names jh");
  assert.ok(!/jh/i.test(guide), "the shared guide names jh");

  const makefile = read("Makefile");
  const config = /define GENERATE_HARNESS_CONFIG([\s\S]*?)endef/.exec(makefile);
  assert.ok(config, "the harness config is defined");
  assert.ok(!/"jh"/i.test(config[1]), "the harness config names jh");
  const task = /define PLAIN_TASK([\s\S]*?)endef/.exec(makefile)?.[1] ?? "";
  assert.ok(!/jh/i.test(task), "the plain task names jh");
  assert.ok(!task.includes("variant"), "the plain task names a variant");

  const stdout = run("make", ["--no-print-directory", "-n", "benchmark-run"], ROOT);
  const plainCopy = stdout.indexOf("cp playground/agent-prompt-plain.md");
  const plainSession = stdout.indexOf("[Harness] Session: python-http-server / plain");
  const skillCopy = stdout.indexOf("cp SKILL.md");
  assert.ok(
    plainCopy >= 0 && plainSession > plainCopy && skillCopy > plainSession,
    "skill files are seeded after the plain sessions"
  );
});

check("bench-update rebuilds an unscored table", () => {
  const output = execFileSync(
    "python3",
    ["scripts/update_readme_benchmarks.py", "--self-test"],
    { cwd: ROOT, encoding: "utf-8" }
  );
  assert.match(output, /self-test passed/);
  const readme = read("README.md");
  assert.match(readme, /<!-- BENCHMARK_RESULTS_START -->/);
  assert.match(readme, /<!-- BENCHMARK_RESULTS_END -->/);
  const table = readme.split("<!-- BENCHMARK_RESULTS_START -->")[1]
    .split("<!-- BENCHMARK_RESULTS_END -->")[0];
  assert.ok(!table.includes("/100"), "the table holds a score");
  assert.match(table, /\[PLAN-v/, "the table links to the versioned plan files");
  assert.equal(table.split("[PLAN-v").length - 1, 8, "the table links every plan");
});

check("both scanners parse as Python", () => {
  for (const relative of [
    "playground/benchmarks/run_benchmark.py",
    "scripts/update_readme_benchmarks.py",
    "scripts/test-benchmark-setup.ts",
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, relative)));
  }
  const expression =
    "import ast,pathlib,sys;ast.parse(pathlib.Path(sys.argv[1]).read_text())";
  execFileSync("python3", ["-c", expression, path.join(ROOT, "playground/benchmarks/run_benchmark.py")]);
  execFileSync("python3", ["-c", expression, path.join(LCCST, "playground/benchmarks/run_benchmark.py")]);
});

check("the lccst runner drops react-timer and names the four variants", () => {
  const scanner = readLccst("playground/benchmarks/run_benchmark.py");
  assert.match(scanner, /PROJECT_ORDER = \["python-http-server", "go-login-crud"\]/);
  assert.match(scanner, /SKILL_VARIANTS = \["plain", "jh", "lccst", "jh-lccst"\]/);
  const makefile = readLccst("Makefile");
  assert.match(makefile, /BENCH_SUBPROJECTS := python-http-server go-login-crud/);
  assert.match(makefile, /BENCH_VARIANTS := plain jh lccst jh-lccst/);
  assert.match(makefile, /jh-SKILL\.md/);
  const prompt = readLccst("playground/agent-prompt.md");
  const guide = readLccst("playground/guide.md");
  const recipe = readLccst("scripts/test-bench-run.py");
  for (const source of [prompt, guide, recipe]) {
    assert.ok(!source.includes("react-timer"), "a seeded document still names react-timer");
  }
  for (const variant of VARIANTS) {
    assert.ok(prompt.includes(variant), `the lccst prompt omits ${variant}`);
  }
});

check("the lccst recipe test confirms the eight-session matrix", () => {
  const stdout = execFileSync("python3", ["scripts/test-bench-run.py"], {
    cwd: LCCST,
    encoding: "utf-8",
  });
  assert.match(stdout, /\(8 launches\)/);
  assert.match(stdout, /Results: \d+ passed, 0 failed/);
});

check("the picker builds a choice from a model identifier", () => {
  const choice = toChoice("opencode", "opencode/hy4-flash-free")!;
  assert.equal(choice.provider, "opencode");
  assert.equal(choice.model, "hy4-flash-free");
  assert.equal(choice.tag, "opencode-opencode-hy4-flash-free");
  assert.equal(toChoice("opencode", "no-slash"), null);
});

check("the picker offers only free agentic models", () => {
  const models = collectRegistryModels({
    opencode: {
      models: {
        "hy4-flash-free": {
          cost: { input: 0, output: 0 },
          tool_call: true,
          modalities: { input: ["text"], output: ["text"] },
        },
        "paid-model": {
          cost: { input: 0.1, output: 0.2 },
          tool_call: true,
          modalities: { input: ["text"], output: ["text"] },
        },
      },
    },
  });
  const free = toChoice("opencode", "opencode/hy4-flash-free")!;
  const paid = toChoice("opencode", "opencode/paid-model")!;
  assert.ok(isFree(free, models));
  assert.ok(!isFree(paid, models));
  assert.ok(isFreeByPrice(models.get("opencode/hy4-flash-free")!));
  assert.ok(!isFreeByPrice(models.get("opencode/paid-model")!));
  assert.ok(isAgentic(free, models));
  const router = toChoice("opencode", "opencode/kilo-auto/free")!;
  assert.ok(!isAgentic(router, models));
  const image = toChoice("opencode", "opencode/image-maker-free")!;
  const imageModels = collectRegistryModels({
    opencode: {
      models: {
        "image-maker-free": {
          cost: { input: 0, output: 0 },
          tool_call: false,
          modalities: { input: ["text"], output: ["image"] },
        },
      },
    },
  });
  assert.ok(!isAgentic(image, imageModels));
});

check("the picker filters and renders a menu", () => {
  const first = toChoice("opencode", "opencode/hy4-flash-free")!;
  const second = toChoice("kilo", "kilo/glm-5.3-flash-free")!;
  assert.equal(filterChoices([first, second], "kilo").length, 1);
  assert.equal(filterChoices([first, second], "").length, 2);
  assert.match(formatMenu([first]), /opencode\/hy4-flash-free/);
});

check("the picker refuses an unwatched run", () => {
  assert.match(pipeRefusal({}, false) ?? "", /interactive terminal/);
  assert.equal(pipeRefusal({ BENCH_ALLOW_PIPE: "1" }, false), null);
  assert.equal(pipeRefusal({}, true), null);
});

console.log(`\nStatus: ${passed} benchmark setup checks passed.`);
