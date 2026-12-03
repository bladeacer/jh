import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The one reply envelope that every MCP tool returns as text. */
interface ReplyEnvelope {
  success: boolean;
  step: string;
  payload: Record<string, unknown>;
  next_action: string;
  error?: string;
}

/** A JSON-RPC text frame from the MCP server. */
interface RpcReply {
  id?: number;
  result?: {
    serverInfo?: { name: string; version: string };
    tools?: { name: string }[];
    prompts?: { name: string }[];
    messages?: { role: string; content: { type: string; text?: string } }[];
    structuredContent?: ReplyEnvelope;
  };
  error?: { message: string };
}

/** The part of an impl reply that the loop reads. */
interface ImplFeature {
  files: string[];
  pending_items: string[];
}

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
  "# PLAN\n\n## v0.1.0-beta-1\n\n### Check the server\n\nFiles:\n- edit `src/index.ts`\n\n" +
    "- [ ] Reply.\n- [ ] Log the reply.\n",
  "utf-8",
);
fs.mkdirSync(path.join(project, "src"), { recursive: true });
fs.writeFileSync(path.join(project, "src", "index.ts"), "export const ok = true;\n", "utf-8");

const server = spawn(process.execPath, [serverPath], { stdio: ["pipe", "pipe", "pipe"] });
server.stdout.setEncoding("utf-8");

let buffer = "";
let stderr = "";
let nextId = 20;
const pending = new Map<number, (message: RpcReply) => void>();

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
    let message: RpcReply;
    try {
      message = JSON.parse(line) as RpcReply;
    } catch {
      console.error(`Bad JSON frame: ${line}`);
      continue;
    }
    if (message.id === undefined) continue;
    const resolve = pending.get(message.id);
    if (resolve) {
      pending.delete(message.id);
      resolve(message);
    }
  }
});

/**
 * Send one JSON text frame to the MCP server and wait for its reply frame.
 *
 * This is a text-in/text-out client. No LLM session interprets the skill.
 */
function request(
  id: number,
  method: string,
  params: Record<string, unknown> = {},
): Promise<RpcReply> {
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

/** Call one MCP tool by name with its arguments. */
function callTool(name: string, args: Record<string, unknown> = {}): Promise<RpcReply> {
  return request(nextId++, "tools/call", { name, arguments: args });
}

/** Assert that a reply carries the one envelope shape and return the envelope. */
function envelopeOf(reply: RpcReply, step: string): ReplyEnvelope {
  const env = reply.result?.structuredContent;
  assert.ok(env, `Reply to ${step} must carry structuredContent.`);
  assert.equal(typeof env.success, "boolean");
  assert.equal(env.step, step);
  assert.ok(env.payload && typeof env.payload === "object");
  assert.equal(typeof env.next_action, "string");
  assert.ok(env.next_action.length > 0);
  return env;
}

/** Assert that the reply text points to the next command in the loop. */
function assertNext(env: ReplyEnvelope, command: string): void {
  assert.match(env.next_action, new RegExp(`/jh:${command}`));
}

async function run(): Promise<void> {
  const init = await request(1, "initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "jh-test", version: "0.1.0" },
  });
  assert.equal(init.result?.serverInfo?.name, "jh");
  assert.equal(init.result?.serverInfo?.version, packageVersion);

  server.stdin.write(
    `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
  );

  const tools = await request(2, "tools/list");
  const names = (tools.result?.tools ?? []).map((tool) => tool.name).sort();
  assert.deepEqual(names, ["check", "clear", "impl", "plan", "version"]);

  const prompts = await request(3, "prompts/list");
  assert.ok((prompts.result?.prompts ?? []).some((prompt) => prompt.name === "jh"));

  const skill = await request(13, "prompts/get", { name: "jh", arguments: {} });
  const skillText = skill.result?.messages?.[0]?.content?.text;
  assert.ok(skillText, "The jh prompt must return the skill text.");
  assert.match(skillText, /Active workspace root:/);
  assert.ok(skillText.includes(fs.readFileSync(path.join(root, "SKILL.md"), "utf-8")));
  assert.match(skillText, /\/jh:impl/);

  const plan = envelopeOf(await callTool("plan", { path: project }), "/jh:plan");
  assert.equal(plan.success, true);
  assert.equal(plan.payload.pending_items, 2);
  assert.match(plan.next_action, /approve/i);
  assertNext(plan, "impl");

  const summary = envelopeOf(await callTool("version", { path: project }), "/jh:version");
  assert.equal(summary.success, true);
  assert.equal(summary.payload.plan_file, "PLAN.md");
  assert.deepEqual(summary.payload.pending_versions, ["0.1.0-beta-1"]);

  const incompleteClear = envelopeOf(
    await callTool("clear", { path: project, version: "v0.1.0-beta-1" }),
    "/jh:clear",
  );
  assert.equal(incompleteClear.success, false);
  assert.match(String(incompleteClear.payload.error), /unchecked/);

  const impl = envelopeOf(
    await callTool("impl", { path: project, version: "v0.1.0-beta-1", items: ["Log"] }),
    "/jh:impl",
  );
  assert.equal(impl.success, true);
  const features = impl.payload.features as ImplFeature[];
  assert.deepEqual(features[0].files, ["edit src/index.ts"]);
  assert.deepEqual(features[0].pending_items, ["Log the reply."]);
  assertNext(impl, "check");

  const completeOne = envelopeOf(
    await callTool("impl", {
      path: project,
      version: "v0.1.0-beta-1",
      feature: "Check the server",
      items: ["Log"],
      complete: true,
    }),
    "/jh:impl",
  );
  assert.equal(completeOne.success, true);
  assert.equal(completeOne.payload.remaining, 1);

  const complete = envelopeOf(
    await callTool("impl", {
      path: project,
      version: "v0.1.0-beta-1",
      feature: "Check the server",
      complete: true,
    }),
    "/jh:impl",
  );
  assert.equal(complete.success, true);
  assert.equal(complete.payload.remaining, 0);
  assertNext(complete, "check");

  const check = envelopeOf(
    await callTool("check", { path: project, runChecks: false }),
    "/jh:check",
  );
  assert.equal(check.success, true);
  assert.equal(check.payload.passed, true);
  assertNext(check, "clear");

  const clearDryRun = envelopeOf(
    await callTool("clear", { path: project, version: "v0.1.0-beta-1", dryRun: true }),
    "/jh:clear",
  );
  assert.equal(clearDryRun.success, true);
  assert.deepEqual(clearDryRun.payload.removed, ["0.1.0-beta-1"]);
  assert.match(
    fs.readFileSync(path.join(project, "PLAN.md"), "utf-8"),
    /v0\.1\.0-beta-1/,
  );

  const clear = envelopeOf(
    await callTool("clear", { path: project, version: "v0.1.0-beta-1" }),
    "/jh:clear",
  );
  assert.equal(clear.success, true);
  assertNext(clear, "check");
  assert.match(
    fs.readFileSync(
      path.join(project, "docs/changelogs/v0.1.0-beta-1.md"),
      "utf-8",
    ),
    /### jh 0\.1\.0-beta-1/,
  );
  assert.doesNotMatch(
    fs.readFileSync(path.join(project, "PLAN.md"), "utf-8"),
    /v0\.1\.0-beta-1/,
  );

  console.log("Pass: text-in/text-out MCP client, jh prompt, and full plan loop");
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
