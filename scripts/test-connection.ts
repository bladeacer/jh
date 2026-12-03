import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const serverPath = path.join(root, "dist", "index.js");
const packageVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8")).version;

if (!fs.existsSync(serverPath)) {
  console.error(`Missing ${serverPath}. Run pnpm run build first.`);
  process.exit(1);
}

const project = fs.mkdtempSync(path.join(os.tmpdir(), "jh-mcp-"));
fs.writeFileSync(
  path.join(project, "PLAN.md"),
  "# PLAN\n\n## v0.1.0-beta.1\n\n### Check the server\n\nFiles:\n- edit `src/index.ts`\n\n" +
    "- [ ] Reply.\n- [ ] Log the reply.\n",
  "utf-8",
);
fs.mkdirSync(path.join(project, "src"), { recursive: true });
fs.writeFileSync(path.join(project, "src", "index.ts"), "export const ok = true;\n", "utf-8");

const server = spawn(process.execPath, [serverPath], { stdio: ["pipe", "pipe", "pipe"] });
server.stdout.setEncoding("utf-8");

let buffer = "";
let stderr = "";
const pending = new Map<number, (message: any) => void>();

server.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});

server.stdout.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    newline = buffer.indexOf("\n");
    if (!line) continue;
    let message: any;
    try {
      message = JSON.parse(line);
    } catch {
      console.error(`Bad JSON frame: ${line}`);
      continue;
    }
    const resolve = pending.get(message.id);
    if (resolve) {
      pending.delete(message.id);
      resolve(message);
    }
  }
});

function request(id: number, method: string, params: Record<string, unknown> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`No reply to ${method}. stderr: ${stderr}`));
    }, 8000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      resolve(message);
    });
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

async function run(): Promise<void> {
  const init = await request(1, "initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "jh-test", version: "0.1.0" },
  });
  assert.equal(init.result.serverInfo.name, "jh");
  assert.equal(init.result.serverInfo.version, packageVersion);

  server.stdin.write(
    `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
  );

  const tools = await request(2, "tools/list");
  const names = tools.result.tools.map((tool: any) => tool.name).sort();
  assert.deepEqual(names, ["check", "clear", "impl", "plan", "version"]);

  const prompts = await request(3, "prompts/list");
  assert.ok(prompts.result.prompts.some((prompt: any) => prompt.name === "jh"));

  const plan = await request(4, "tools/call", {
    name: "plan",
    arguments: { path: project },
  });
  assert.equal(plan.result.structuredContent.success, true);
  assert.equal(plan.result.structuredContent.step, "/jh:plan");
  assert.equal(plan.result.structuredContent.payload.pending_items, 2);
  assert.match(plan.result.structuredContent.next_action, /approve/i);
  assert.match(plan.result.structuredContent.next_action, /\/jh:impl/);

  const summary = await request(12, "tools/call", {
    name: "version",
    arguments: { path: project },
  });
  assert.equal(summary.result.structuredContent.success, true);
  assert.equal(summary.result.structuredContent.step, "/jh:version");
  assert.equal(summary.result.structuredContent.payload.plan_file, "PLAN.md");
  assert.deepEqual(
    summary.result.structuredContent.payload.pending_versions,
    ["0.1.0-beta.1"],
  );

  const incompleteClear = await request(5, "tools/call", {
    name: "clear",
    arguments: { path: project, version: "v0.1.0-beta.1" },
  });
  assert.equal(incompleteClear.result.structuredContent.success, false);
  assert.match(incompleteClear.result.structuredContent.payload.error, /unchecked/);

  const impl = await request(6, "tools/call", {
    name: "impl",
    arguments: { path: project, version: "v0.1.0-beta.1", items: ["Log"] },
  });
  assert.equal(impl.result.structuredContent.success, true);
  assert.deepEqual(
    impl.result.structuredContent.payload.features[0].files,
    ["edit src/index.ts"],
  );
  assert.deepEqual(
    impl.result.structuredContent.payload.features[0].pending_items,
    ["Log the reply."],
  );

  const completeOne = await request(7, "tools/call", {
    name: "impl",
    arguments: {
      path: project,
      version: "v0.1.0-beta.1",
      feature: "Check the server",
      items: ["Log"],
      complete: true,
    },
  });
  assert.equal(completeOne.result.structuredContent.success, true);
  assert.equal(completeOne.result.structuredContent.payload.remaining, 1);

  const complete = await request(8, "tools/call", {
    name: "impl",
    arguments: {
      path: project,
      version: "v0.1.0-beta.1",
      feature: "Check the server",
      complete: true,
    },
  });
  assert.equal(complete.result.structuredContent.success, true);
  assert.equal(complete.result.structuredContent.payload.remaining, 0);

  const check = await request(9, "tools/call", {
    name: "check",
    arguments: { path: project, runChecks: false },
  });
  assert.equal(check.result.structuredContent.success, true);
  assert.equal(check.result.structuredContent.payload.passed, true);

  const clearDryRun = await request(10, "tools/call", {
    name: "clear",
    arguments: { path: project, version: "v0.1.0-beta.1", dryRun: true },
  });
  assert.equal(clearDryRun.result.structuredContent.success, true);
  assert.deepEqual(clearDryRun.result.structuredContent.payload.removed, ["0.1.0-beta.1"]);
  assert.match(
    fs.readFileSync(path.join(project, "PLAN.md"), "utf-8"),
    /v0\.1\.0-beta\.1/,
  );

  const clear = await request(11, "tools/call", {
    name: "clear",
    arguments: { path: project, version: "v0.1.0-beta.1" },
  });
  assert.equal(clear.result.structuredContent.success, true);
  assert.match(
    fs.readFileSync(
      path.join(project, "docs/changelogs/jh-0.1.0-beta.1.md"),
      "utf-8",
    ),
    /### jh 0\.1\.0-beta\.1/,
  );
  assert.doesNotMatch(
    fs.readFileSync(path.join(project, "PLAN.md"), "utf-8"),
    /v0\.1\.0-beta\.1/,
  );

  console.log("Pass: MCP handshake, tools, prompt, and full plan loop");
}

run()
  .then(() => {
    server.stdin.end();
    console.log("Status: MCP integration test passed.");
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    server.kill();
    process.exitCode = 1;
  })
  .finally(() => {
    fs.rmSync(project, { recursive: true, force: true });
  });
