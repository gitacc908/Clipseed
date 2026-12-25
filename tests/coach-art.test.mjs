import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PUBLIC } from "../server/config.js";
import { coachArtProvider } from "../server/coach-art-provider.js";
import { coachImagePrompt, comicKit, drawNewPanels } from "../server/board/comic-art.js";

test("Studio checks the same image provider for Gym Comic and Gym Motion", async (t) => {
  const old = process.env.COACH_ART_PROVIDER;
  t.after(() => { if (old == null) delete process.env.COACH_ART_PROVIDER; else process.env.COACH_ART_PROVIDER = old; });
  delete process.env.COACH_ART_PROVIDER;
  const { NEEDS } = await import("../server/requirements.js");
  assert.equal(coachArtProvider(), "codex");
  for (const style of ["gymcomic", "gymmotion"]) {
    assert.ok(NEEDS[style].codex);
    assert.equal(NEEDS[style].muapi, undefined);
  }
  process.env.COACH_ART_PROVIDER = "muapi";
  assert.equal(coachArtProvider(), "muapi");
  const prompt = coachImagePrompt({ styleNote: "Match Dex" }, { prompt: "A shaker", aspect: "1:1" });
  assert.match(prompt, /square.*1:1/);
  assert.match(prompt, /Match Dex\s+A shaker/);
});

test("simultaneous Codex panels retain both reviews, exclude rejected art and reuse accepted images", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-test-"));
  const style = path.basename(dir), out = path.join(PUBLIC, style, "coach");
  const spec = path.join(dir, "pack.json"), binary = path.join(dir, "codex");
  const env = { ...process.env };
  t.after(() => {
    for (const k of ["STUDIO_CODEX_BIN", "CODEX_HOME", "COACH_ART_PROVIDER"])
      if (env[k] == null) delete process.env[k]; else process.env[k] = env[k];
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(path.dirname(out), { recursive: true, force: true });
  });
  delete process.env.COACH_ART_PROVIDER;
  process.env.STUDIO_CODEX_BIN = binary;
  process.env.CODEX_HOME = dir;
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(path.join(PUBLIC, "gymcomic", "goro", "crossed.webp"), path.join(out, "master.webp"));
  fs.writeFileSync(spec, JSON.stringify({ style, character: "coach", master: "master", name: "Test", kind: "panel",
    styleNote: "Test style", poses: { master: { description: "Master" } } }));
  fs.writeFileSync(binary, `#!${process.execPath}
const fs = require("node:fs"), path = require("node:path"), args = process.argv;
const prompt = fs.readFileSync(0, "utf8");
if (!args.includes("image_generation") || !args[args.indexOf("--image")+1].endsWith("master.webp") ||
    !prompt.includes("Test style") || !prompt.includes("portrait")) process.exit(2);
if (prompt.includes("offline")) { console.error("offline"); process.exit(3); }
const id = require("node:crypto").randomUUID();
const dir = path.join(process.env.CODEX_HOME, "generated_images", id);
fs.mkdirSync(dir, {recursive:true});
require("node:child_process").execFileSync("ffmpeg", ["-v", "error", "-i", args[args.indexOf("--image")+1], path.join(dir, "result.png")]);
fs.writeFileSync(args[args.indexOf("--output-last-message")+1],"done");
console.log(JSON.stringify({type:"thread.started",thread_id:id}));
console.log(JSON.stringify({type:"turn.completed"}));
`, { mode: 0o700 });
  const kit = { ...comicKit, specFile: () => spec, review: async p =>
    p.id === "bad" ? { ok: false, problem: "wrong exercise" } : { ok: true, face: [0.1, 0.1, 0.4, 0.4] } };
  const draw = id => drawNewPanels([{ id, aspect: "3:4", description: id, prompt: id }], {}, () => {}, kit);
  assert.deepEqual(await Promise.all([draw("first"), draw("second")]), [[], []]);
  assert.equal((await draw("bad"))[0].problem, "wrong exercise");
  assert.match((await draw("offline"))[0].problem, /offline/);
  assert.deepEqual(await draw("first"), []);
  assert.equal(fs.readdirSync(path.join(dir, "generated_images")).length, 3);
  const poses = JSON.parse(fs.readFileSync(path.join(out, "pack.json"))).poses;
  assert.deepEqual(Object.keys(poses).sort(), ["first", "master", "second"]);
  for (const id of ["first", "second"]) assert.deepEqual(poses[id].face, [0.1, 0.1, 0.4, 0.4]);
  assert.ok(!fs.existsSync(path.join(out, "bad.webp")));
});
