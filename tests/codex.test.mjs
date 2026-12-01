import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "studio-codex-test-"));
const binary = path.join(temporary, "codex");
const capture = path.join(temporary, "capture.json");
const modeFile = path.join(temporary, "mode");
const shots = path.join(temporary, "shots");
fs.mkdirSync(shots);
process.env.STUDIO_CODEX_BIN = binary;
process.env.CLAUDE_BIN = path.join(temporary, "claude-not-installed");
process.env.STUDIO_CLAUDE_MODEL = path.join(temporary, "model");
process.env.STUDIO_SHOTS = shots;
fs.writeFileSync(binary, `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const mode = fs.readFileSync(${JSON.stringify(modeFile)}, 'utf8');
if (args[0] === 'login') {
  console.error(mode === 'signed-out' ? 'Not logged in' : 'Logged in using ChatGPT');
  process.exit(mode === 'signed-out' ? 1 : 0);
}
let prompt = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', data => prompt += data);
process.stdin.on('end', () => {
  const file = args[args.indexOf('--output-last-message') + 1];
  fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify({args, prompt, cwd:process.cwd(), pid:process.pid}));
  if (mode === 'hang') { setInterval(() => {}, 1000); return; }
  if (mode !== 'empty') fs.writeFileSync(file, mode === 'ok' ? 'SCENE_RESULT' : 'partial answer');
  if (mode === 'auth-error') { console.error('401 authentication failed'); process.exit(1); }
  const event = mode === 'failed-event'
    ? {type:'turn.failed',error:{message:'usage limit reached'}}
    : {type:'turn.completed',usage:{input_tokens:10,output_tokens:5}};
  const line = JSON.stringify(event) + '\\n';
  process.stdout.write(line.slice(0,7));
  setTimeout(() => process.stdout.write(line.slice(7)), 2);
});
`, { mode: 0o700 });
const mode = (value) => { fs.writeFileSync(modeFile, value); fs.rmSync(capture, { force: true }); };
mode("ok");
const { codexStatus, askCodex } = await import("../server/codex.js");
const { getModelChoice, setModelChoice, modelOrder, OTHER_MODELS, SEES_IMAGES, askClaude, claudeStatus } = await import("../server/claude.js");
after(() => fs.rmSync(temporary, { recursive: true, force: true }));

test("Codex: reports CLI sign-in without exposing credential contents", async () => {
  mode("ok");
  assert.deepEqual(await codexStatus(), { installed:true, ok:true, method:"chatgpt" });
  mode("signed-out");
  const status = await codexStatus();
  assert.equal(status.ok, false);
  assert.match(status.error, /codex login/);
});

test("Codex: selected provider handles writing and image checks without Claude", async () => {
  mode("ok");
  setModelChoice("codex");
  assert.equal(getModelChoice(), "codex");
  const status = await claudeStatus();
  assert.equal(status.installed, false, "Claude CLI is not required");
  assert.equal(status.model, "codex");
  assert.equal(status.codex.ok, true);
  assert.deepEqual(modelOrder(), ["codex"]);
  assert.ok(OTHER_MODELS.includes("codex") && SEES_IMAGES.includes("codex"));
  const sheet = path.join(shots, "sheet_test.jpg");
  fs.writeFileSync(sheet, "fixture");
  const task = {};
  const result = await askClaude("Inspect " + sheet, task, () => {}, { needsClaude:true, only:["sonnet"], timeoutMs:2000 });
  assert.equal(result.text, "SCENE_RESULT");
  assert.equal(result.model, "Codex");
  assert.equal(result.images, 1);
  assert.deepEqual(result.usage, {input_tokens:10,output_tokens:5});
  assert.equal(task.child, null);
  const seen = JSON.parse(fs.readFileSync(capture, "utf8"));
  assert.ok(seen.args.includes("--ignore-user-config"));
  assert.ok(seen.args.includes("--ephemeral"));
  assert.equal(seen.args[seen.args.indexOf("--sandbox")+1], "read-only");
  assert.equal(seen.args[seen.args.indexOf("--image")+1], sheet);
  assert.match(seen.prompt, /attached as images/);
  assert.equal(fs.existsSync(seen.cwd), false, "temporary answer directory is cleaned");
});

test("Codex: partial and empty answers cannot masquerade as successful generation", async () => {
  for (const [value, expected] of [["auth-error",/codex login/],["failed-event",/usage limit/],["empty",/нет завершённого ответа/]]) {
    mode(value);
    await assert.rejects(askCodex({system:"scene",user:"write"}, {}, {timeoutMs:2000}), expected);
    const seen = JSON.parse(fs.readFileSync(capture, "utf8"));
    assert.equal(fs.existsSync(seen.cwd), false);
  }
});

test("Codex: cancellation and timeout stop the running CLI and clean up", async () => {
  mode("hang");
  const task = {};
  const request = askCodex({system:"scene",user:"write"}, task, {timeoutMs:3000});
  const rejected = assert.rejects(request, /Отменено/);
  for (let count=0; !fs.existsSync(capture) && count<100; count++) await new Promise(resolve=>setTimeout(resolve,10));
  assert.ok(fs.existsSync(capture));
  const seen = JSON.parse(fs.readFileSync(capture, "utf8"));
  task.cancelled = true;
  task.child.abort();
  await rejected;
  assert.equal(task.child, null);
  assert.equal(fs.existsSync(seen.cwd), false);
  assert.throws(()=>process.kill(seen.pid,0), {code:"ESRCH"});
  mode("hang");
  await assert.rejects(askCodex({system:"scene",user:"write"}, null, {timeoutMs:150}), /отведённое время/);
});

test("Codex: missing executable is reported promptly", async () => {
  fs.renameSync(binary, binary + ".saved");
  try {
    assert.equal((await codexStatus()).installed, false);
    await assert.rejects(askCodex({system:"scene",user:"write"}, {}), /Не удалось запустить Codex CLI/);
  } finally { fs.renameSync(binary + ".saved", binary); }
});
