import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "tinycinema-test-"));
process.env.STUDIO_ARTWORK_CACHE = path.join(temp, "cache");
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const { planPrompt, readPlan, scenePrompt, tinycinemaCode, validateTinyCinema, writeTinyCinema } = await import("../server/board/tinycinema.js");
const { openSet, readScene } = await import("../server/tinycinema-stage.js");
const { estimateSegments } = await import("../server/kutzergast-stage.js");
const { inspectScene, isBoardReel } = await import("../server/motion-lab/moments.js");
const { spokenLength, writerGuide } = await import("../server/topic-narration.js");
const { normalize } = await import("../server/params.js");
const { parseVoiceTranslation } = await import("../server/multilingual.js");
const { SCORE_TRACK } = await import("../server/config.js");
const { hushes, timeScenes } = await import("../shared/tinycinema.ts");

const lines = ["A small red ball waits on the table, and then it drops.", "It lands in the cup, and the lamp comes on at last."];
const planned = {
  title: "The ball", look: "pool light, red #c0392b on walnut", bed: "wonder",
  kit: [{ name: "makeBall", call: "makeBall(D, parent)", what: "a red ball with a seam" }],
  scenes: [
    { title: "The drop", hero: "ball", story: "It waits, then falls on drops.", cues: [{ id: "waits", phrase: "waits" }, { id: "drops", phrase: "drops" }], labels: { name: "ONE *BALL*" }, words: [{ label: "name", cue: "waits", place: "top" }], hush: "drops" },
    { title: "The cup", hero: "ball", story: "It lands and the lamp glows.", cues: [{ id: "lands", phrase: "lands" }, { id: "lamp", phrase: "lamp" }], labels: {}, words: [] },
  ],
};
const world = `function makeBall(D, parent){const group=D.group([0,0,0],parent);const ball=D.add(new D.THREE.SphereGeometry(.42,48,32),D.mat('#e8563f',{rough:.35}),[0,.42,0],group);const tag=D.group([0,.84,0],group);D.add(D.box(.3,.05,.12,.02),'#f4e3c0',[.12,0,0],tag);return {group,ball,tag};}
function sheet(at,d){return scene(at.none||.8,d,'sheet');}
function scene(hit,d,mark){return {look:{light:'pool',floor:'#2a1c14'},lens:{blur:.4},
 moves:{'ball.y':[{t:0,v:1.1},{t:Math.max(.2,hit-1),v:1.1},{t:hit,v:0,ease:'io',pull:.12,sound:'thud'},{t:hit+1,v:.02,ease:'soft',quiet:'settling'}]},
 follows:{tag:{of:'ball.y',swing:1.6,damp:.2,gain:.8}},
 light:{key:[{t:0,v:1},{t:hit,v:1.25},{t:d,v:1}]},focus:[{t:0,on:'ball'}],
 camera:[{t:0,look:[0,.9,0],from:[-.3,.2,1],wide:3},{t:d,look:[0,.5,0],from:[.2,.25,1],wide:1.8}],
 setup(D){D.floor();const b=makeBall(D);D.b=b;D.mark('ball',b.group);D.contact(b.group,.5);D.dust(40);},
 draw(t,m,D){D.b.group.position.y=m['ball.y'];D.b.tag.rotation.z=m.tag;D.b.group.rotation.y=.1*Math.sin(t);}};}`;
const draws = ["return scene(at.drops, d);", "return scene(at.lands, d);"];

test("the style is bound to the skill: its guides reach the plan, the scenes and the narration", () => {
  const raw = (f) => fs.readFileSync(`prompts/director/${f}`, "utf8").replace(/^---[\s\S]*?---\s*/, "").trim();
  const plan = readPlan(planned, lines), scene = scenePrompt(plan, lines, estimateSegments(lines), 0, world);
  for (const file of ["SKILL.md", "reference/film.md"]) { assert.ok(planPrompt({}, lines).includes(raw(file)), file); assert.ok(scene.includes(raw(file)), file); }
  assert.ok(scene.includes(raw("examples/paper-plane-3d.js")));
  assert.match(writerGuide({ theme: "tinycinema" }), /One hero, one change, one payoff/);
  const length = spokenLength({ theme: "tinycinema" });
  assert.ok(length.seconds <= 60 && length.minBeats === 7 && length.max <= 150);
});
test("a plan is timed by the narrator's exact words", () => {
  const plan = readPlan(planned, lines), segs = estimateSegments(lines), [a, b] = timeScenes(plan.shots, segs);
  assert.ok(a.at.waits < a.at.drops && a.at.drops <= a.end && b.start === a.end);
  const [[from, to]] = hushes(plan.shots, segs);
  assert.ok(from < a.at.drops && to > a.at.drops);
  assert.throws(() => readPlan({ ...planned, scenes: [{ ...planned.scenes[0], cues: [{ id: "x1", phrase: "the moon" }] }, planned.scenes[1]] }, lines), /not in the paragraph/);
  assert.throws(() => readPlan({ ...planned, scenes: [{ ...planned.scenes[0], words: [] }, planned.scenes[1]] }, lines), /Scene 1 needs a line of words/);
});
test("scene code is read before it runs", () => {
  assert.deepEqual(readScene(world), []);
  for (const [code, message] of [["fetch('x')", /not available/], ["D.THREE.constructor", /not available/], ["Math.random()", /rnd/], ["new D.THREE.TextureLoader()", /Nothing can be loaded/], ["while(1){}", /counted/]])
    assert.match(readScene(code).join(" "), message, code);
});
test("the page finds what breaks the skill's rules", { timeout: 120000 }, async () => {
  const set = await openSet(), segs = estimateSegments(lines), shots = readPlan(planned, lines).shots;
  const at = async (draw, extra = "") => (await set.inspect([{ ...shots[0], world: world + extra, draw }, { ...shots[1], draw: draws[1] }], segs, 0)).problems.join(" ");
  try {
    assert.equal(await at(draws[0]), "");
    assert.match(await at("const f=scene(at.drops,d);f.moves['ball.y'][2].sound=undefined;f.moves['ball.y'][2].pull=0;f.follows={};const w=f.draw;f.draw=(t,m,D)=>w(t,{...m,tag:0},D);return f;"), /winds up[\s\S]*keeps moving[\s\S]*No sound/);
    assert.match(await at("const f=scene(at.drops,d),s=f.setup;f.setup=(D)=>{s(D);D.face(D.add(D.box(3,3,.1),'#ffffff',[0,2.2,0]));};return f;"), /cover a face/);
    assert.match(await at("return scene(at.nothing,d);"), /needs a time/);
    assert.match(await at("nothing(1);return {};"), /nothing is not defined/);
  } finally { await set.close(); }
});
test("the writer plans, builds, repairs and reviews, and its board passes every later gate", { timeout: 180000 }, async () => {
  const asked = []; let broken = true;
  const ask = async (prompt) => {
    const brief = prompt.split("# ЗАДАНИЕ ОТ СТУДИИ")[1], kind = /direction sheet of this film/.test(brief) ? "plan" : /Build the shared props/.test(brief) ? "world" : /You built this/.test(brief) ? "look" : /whole film/.test(brief) ? "review" : "scene";
    asked.push(kind);
    const js = (code) => "```js\n" + code + "\n```";
    return { model: "fixture", cost: 0.1, text: { plan: () => JSON.stringify(planned), world: () => js(world), look: () => "KEEP It reads.", review: () => '{"redo":[{"scene":2,"notes":"Bring the cup closer."}]}',
      scene: () => { const i = /THIS IS SCENE 2/.test(brief) ? 1 : 0; if (i && broken) { broken = false; return js("return missing(d);"); } return js(draws[i]); } }[kind]() };
  };
  const out = await writeTinyCinema({ theme: "tinycinema", voiceMode: "silent", text: lines.join("\n\n") }, { log: [] }, () => {}, ask);
  assert.deepEqual([asked.filter((k) => k === "plan").length, asked.filter((k) => k === "scene").length, asked.filter((k) => k === "review").length], [1, 3, 1]);
  assert.equal(inspectScene(out.code, "tinycinema").kind, "storyboard");
  assert.equal(isBoardReel("tinycinema"), true);
  const P = normalize({ theme: "tinycinema", text: out.text, code: out.code });
  assert.deepEqual([P.format, P.fps, P.voiceMode, P.music, P.intro, P.artMode, P.tinyCinema.bed, P.tinyCinema.shots[0].hush], ["9:16", 30, "lumean", SCORE_TRACK, 0, "story", "wonder", "drops"]);
  assert.throws(() => normalize({ theme: "tinycinema", text: out.text.replace("drops", "falls"), code: out.code }), /no longer says "drops"/);
});
test("a translation moves the cues and leaves the sets alone", () => {
  const shots = readPlan(planned, lines).shots.map(({ plan, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world, bed: "wonder" }) })), source = { theme: "tinycinema", text: lines.join("\n\n"), code: tinycinemaCode(shots) };
  const out = parseVoiceTranslation(JSON.stringify({ rows: [
    { text: "Una bola roja espera en la mesa, y entonces cae.", cues: [{ phrase: "espera", occurrence: 1 }, { phrase: "cae", occurrence: 1 }] },
    { text: "Aterriza en la taza, y la luz se enciende por fin.", cues: [{ phrase: "Aterriza", occurrence: 1 }, { phrase: "luz", occurrence: 1 }] },
  ] }), source, { label: "Spanish", language: "es" }), moved = inspectScene(out.code, "tinycinema").shots;
  assert.equal(moved[0].cues[1].phrase, "cae");
  assert.equal(moved[1].draw, draws[1]);
  validateTinyCinema(moved, out.text.split("\n\n"));
});
