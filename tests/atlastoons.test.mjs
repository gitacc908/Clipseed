import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "atlastoons-test-"));
process.env.STUDIO_ARTWORK_CACHE = path.join(temp, "cache");
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const { atlasCode, planPrompt, readPlan, validateAtlasToons, worldPrompt, writeAtlasToons } = await import("../server/board/atlastoons.js");
const { openStage, readScene } = await import("../server/atlastoons-stage.js");
const { estimateSegments } = await import("../server/kutzergast-stage.js");
const { inspectScene, isBoardReel } = await import("../server/motion-lab/moments.js");
const { normalize } = await import("../server/params.js");
const { spokenLength, writerGuide } = await import("../server/topic-narration.js");
const { requestedVoiceMode, voiceApi } = await import("../server/voiceapi.js");
const { parseVoiceTranslation } = await import("../server/multilingual.js");
const { compose } = await import("../server/atlastoons-score.mjs");
const { captionsOf, timeScenes } = await import("../shared/atlastoons.ts");
const { SCORE_TRACK } = await import("../server/config.js");

const lines = ["This baker throws away the first loaf. Every single morning, he does it on purpose.", "The birds eat it, and the birds keep the mice away."];
const planned = {
  title: "The first loaf", look: "Warm 0xffc27a street, blue shadows", payoff: "the birds were guards",
  kit: [{ name: "baker", call: "baker(p)", what: "white hat, red coat" }, { name: "street", call: "street(p)", what: "a paved street with a wall" }],
  shots: [
    { title: "The throw", story: "He lifts the loaf and throws it on throws.", views: [{ shows: "baker", camera: "push" }, { shows: "his face", camera: "side" }], cues: [{ id: "throws", phrase: "throws away", sound: "whoosh" }, { id: "morning", phrase: "Every single", cut: true }], labels: { place: "PARIS" } },
    { title: "The guards", story: "Birds land.", views: [{ shows: "wide", camera: "crane" }], cues: [{ id: "mice", phrase: "the mice", sound: "pop" }], labels: {} },
  ],
};
const world = "function baker(p){return person(p,{coat:0xdb3324,hat:'cap'})}\nfunction street(p){const g=group(p);tiled(g,0);B(g,0xe4aa53,0,3,-3,20,8,.4);for(let i=-4;i<=4;i++)B(g,0x134649,i*1.7,2.6,-2.75,.9,1.5,.1);batch(g);return {root:g}}\nfunction showcase(){light();street(null);const a=baker(null);return (s)=>{a.pose({lift:S(0,1,s)});look(1-s*.4,1.6,6,0,1.4)}}";
const draws = [
  "light();street(null);const a=baker(null);return (s,u,n,v)=>{a.pose({mood:n?'shock':'sly',lift:S(at.throws-.2,at.throws+.2,s)});if(n)look(.5-v,1.8,4.6,0,1.7);else{look(-1+2*v,1.6,7,0,1.3);text(L.place,S(0,.3,s),170)}}",
  "light({sky:0x122261});street(null);const a=baker(null),r=critter(null);return (s,u,n,v)=>{a.pose({x:-1,walk:u*3,yaw:.6});r.pose({x:u*2,z:1,run:1,stride:u*2});look(2-3*u,2+u,7.5,0,1.2)}",
];
const board = () => readPlan(planned, lines).shots.map(({ plan, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world }) }));

test("the style is bound to the skill: its guide, example and engine reach the writer", () => {
  const plan = readPlan(planned, lines), art = worldPrompt(plan);
  assert.match(planPrompt({ theme: "atlastoons" }, lines), /choice that initially looks ridiculous/);
  for (const file of ["engine.md", "example/redo.js"]) assert.ok(art.includes(fs.readFileSync(`prompts/atlastoons/${file}`, "utf8").trim()), file);
  assert.match(writerGuide({ theme: "atlastoons" }), /missing information/);
  assert.equal(spokenLength({ theme: "atlastoons" }).seconds, 48);
});
test("views cut on spoken words, and captions follow the voice", () => {
  const plan = readPlan(planned, lines), segs = estimateSegments(lines), [a, b] = timeScenes(plan.shots, segs);
  assert.deepEqual([a.cuts.length, b.cuts.length, a.cuts[1] === a.at.morning], [2, 1, true]);
  assert.throws(() => readPlan({ ...planned, shots: [{ ...planned.shots[0], cues: planned.shots[0].cues.slice(0, 1) }, planned.shots[1]] }, lines), /2 views need 1 cues marked cut/);
  const said = captionsOf(segs);
  assert.equal(said.map((c) => c.text).join(" "), lines.join(" "));
  assert.ok(said.every((c, i) => c.text.length <= 18 && c.end > c.start && (!i || c.start >= said[i - 1].end - 1e-6)));
});
test("scene code is checked before it runs", () => {
  assert.deepEqual(readScene(draws[0]), []);
  for (const [code, message] of [["fetch('x')", /not available/], ["label(null,'HANOI',0,0,0,1,1)", /plan's labels/], ["while(1){}", /counted/]]) assert.match(readScene(code).join(" "), message, code);
});
test("the page films a scene, keeps captions off faces and reports what is wrong", { timeout: 90000 }, async () => {
  const stage = await openStage(), segs = estimateSegments(lines), at = async (draw) => (await stage.inspect(board().map((s, i) => (i ? s : { ...s, draw })), segs, 0)).problems.join(" ");
  try {
    assert.equal(await at(draws[0]), "");
    assert.match(await at("light();return ()=>{nothing()}"), /nothing is not defined/);
    assert.match(await at("light()"), /must end with return/);
    assert.match(await at(draws[0].replace(",170)", ",430)")), /title "PARIS" covers a face/);
    assert.match(await at("light();street(null);const a=baker(null);return (s)=>{a.pose();look(0,2.2,1.3+s*.02,0,2.2)}"), /faces fill every place/);
    if (process.env.ATLAS_SHEET) await stage.sheet(process.env.ATLAS_SHEET, board(), segs, null, [0.3, 1, 2, 3, 4, 5, 6, 7, 8]);
  } finally { await stage.close(); }
});
test("the writer plans, builds, repairs and reviews, and its board passes every later gate", { timeout: 120000 }, async () => {
  const asked = [], task = { log: [] };
  let broken = true;
  const ask = async (prompt) => {
    const brief = prompt.split("# ЗАДАНИЕ ОТ СТУДИИ")[1] ?? prompt, kind = /Direct this short/.test(brief) ? "plan" : /Build the shared world/.test(brief) ? "world" : /You built this/.test(brief) ? "look" : /whole short/.test(brief) ? "review" : "scene";
    asked.push(kind);
    const js = (code) => "```js\n" + code + "\n```";
    const text = { plan: () => JSON.stringify(planned), world: () => js(world), look: () => "KEEP It reads well.", review: () => '{"redo":[{"shot":2,"notes":"Show the mice."}]}',
      scene: () => { const i = /THIS IS SCENE 2/.test(brief) ? 1 : 0; if (i && broken) { broken = false; return js("mouse(1)"); } return js(draws[i]); } }[kind]();
    return { text, model: "fixture", cost: 0.1 };
  };
  const out = await writeAtlasToons({ theme: "atlastoons", text: lines.join("\n\n") }, task, () => {}, ask);
  assert.deepEqual([asked.filter((k) => k === "plan").length, asked.filter((k) => k === "scene").length, asked.filter((k) => k === "review").length], [1, 3, 1]);
  assert.equal(inspectScene(out.code, "atlastoons").kind, "storyboard");
  assert.equal(isBoardReel("atlastoons"), true);
  const P = normalize({ theme: "atlastoons", text: out.text, code: out.code });
  assert.deepEqual([P.format, P.fps, P.voiceMode, P.music, P.intro, P.artMode], ["9:16", 30, "lumean", SCORE_TRACK, 0, "story"]);
  assert.throws(() => normalize({ theme: "atlastoons", text: out.text.replace("the mice", "the rats"), code: out.code }), /no longer says "the mice"/);
});
test("Lumean narrates, and a translation moves the cues and leaves the scenes alone", () => {
  const base = { theme: "atlastoons", text: lines.join("\n\n"), code: atlasCode(board()) };
  assert.equal(requestedVoiceMode(base), "lumean");
  assert.equal(voiceApi(base).v1, "style:atlastoons");
  assert.throws(() => normalize({ ...base, voiceMode: "chatterbox" }), /narrated by a Lumean voice/);
  const answer = JSON.stringify({ rows: [
    { text: "Este panadero tira el primer pan. Cada mañana lo hace a propósito.", cues: [{ phrase: "tira", occurrence: 1 }, { phrase: "Cada mañana", occurrence: 1 }] },
    { text: "Los pájaros se lo comen y alejan a los ratones.", cues: [{ phrase: "los ratones", occurrence: 1 }] }] });
  const out = parseVoiceTranslation(answer, base, { label: "Spanish", language: "es" }), moved = inspectScene(out.code, "atlastoons").shots;
  assert.deepEqual(moved[0].cues[1], { id: "morning", phrase: "Cada mañana", occurrence: 1, cut: true });
  assert.equal(moved[0].draw, draws[0]);
  validateAtlasToons(moved, out.text.split("\n\n"));
});
test("the score has the film's length and ends quietly", () => {
  const wav = compose({ duration: 12, starts: [0, 4, 8], words: [[0.3, 3]], seed: 3 });
  assert.equal(wav.length, 44 + 12 * 48000 * 4);
  let peak = 0; for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  assert.ok(peak > 6000 && peak <= 31000, String(peak));
  assert.ok(Math.abs(wav.readInt16LE(wav.length - 4)) < 50);
});
