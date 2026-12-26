import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kutzergast-test-"));
process.env.STUDIO_ARTWORK_CACHE = path.join(temp, "cache");
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const { changed, kutzergastCode, planPrompt, readPlan, validateKutzergast, worldPrompt, writeKutzergast } = await import("../server/board/kutzergast.js");
const { estimateSegments, openStage, readDrawing } = await import("../server/kutzergast-stage.js");
const { inspectScene, isBoardReel } = await import("../server/motion-lab/moments.js");
const { spokenLength, writerGuide } = await import("../server/topic-narration.js");
const { normalize } = await import("../server/params.js");
const { parseVoiceTranslation, voicePrompt } = await import("../server/multilingual.js");
const { NEEDS, styleRequirements } = await import("../server/requirements.js");
const { voiceApi, requestedVoiceMode } = await import("../server/voiceapi.js");
const { compose, moments } = await import("../server/score.mjs");
const { timeShots } = await import("../shared/kutzergast.ts");
const { STYLE_VOICES } = await import("../server/style-voices.js");
const { SCORE_TRACK } = await import("../server/config.js");

const lines = ["A drop falls from the tap. It is about to bounce.", "Air holds it up for a moment, and then the drop breaks."];
const planned = {
  title: "The drop", look: "Indigo #110a43 with one coral light", motif: "the drop",
  kit: [{ name: "drop", call: "drop(x,y,r)", what: "a clear drop with a coral rim" }],
  shots: [
    { title: "The fall", story: "It falls on falls and squashes on bounce.", cues: [{ id: "falls", phrase: "drop falls" }, { id: "bounce", phrase: "bounce", sound: "pop", fast: true }], labels: {} },
    { title: "The cushion", story: "Air glows, then it breaks.", enter: { kind: "dive", x: 960, y: 700 }, cues: [{ id: "breaks", phrase: "drop breaks", sound: "hit" }], labels: { gap: "AIR" } },
  ],
};
const world = "function drop(x,y,r){save(x,y);dot(0,0,r,grad(0,-r,0,r,ice,ink));ring(0,0,r,coral,4);end()}\nfunction sheet(t){space(t);drop(960,540,200)}";
const draws = [
  "space(t);const y=mix(200,800,S(at.falls,at.bounce,s));drop(960,y,120);dot(960,900,500*u+60,'#241a66',30)",
  "space(t);drop(960+sin(s*3)*30,400+u*200,140);badge(960,940,L.gap,S(0.1,0.4,s))",
];

test("the style is bound to the skill: its guides reach the plan, the drawings and the narration", () => {
  const plan = readPlan(planned, lines), prompt = planPrompt({ theme: "kutzergast" }, lines);
  for (const file of ["SKILL.md", "direction.md", "production.md"]) assert.ok(prompt.includes(fs.readFileSync(`prompts/kutzergast/${file}`, "utf8").trim()), file);
  const art = worldPrompt(plan);
  for (const file of ["engine.md", "examples/room.js", "examples/world.js"]) assert.ok(art.includes(fs.readFileSync(`prompts/kutzergast/${file}`, "utf8").trim()), file);
  assert.match(writerGuide({ theme: "kutzergast" }), /Start mid-event/);
  assert.match(writerGuide({ theme: "kutzergast" }), /First irreversible change/);
  assert.doesNotMatch(writerGuide({ theme: "kutzergast" }), /script\.txt|49-second brief/);
  assert.deepEqual([spokenLength({ theme: "kutzergast" }).seconds, spokenLength({ theme: "kutzergast" }).minBeats], [60, 9]);
});
test("a plan is timed by the narrator's exact words", () => {
  const plan = readPlan(planned, lines);
  assert.deepEqual(plan.shots[0].cues[1], { id: "bounce", phrase: "bounce", occurrence: 1, sound: "pop", fast: true });
  assert.throws(() => readPlan({ ...planned, shots: [{ ...planned.shots[0], cues: [{ id: "x1", phrase: "the moon" }] }, planned.shots[1]] }, lines), /not in the paragraph/);
  assert.throws(() => readPlan({ ...planned, shots: planned.shots.slice(1) }, lines), /exactly 2 shots/);
  const [a, b] = timeShots(plan.shots, estimateSegments(lines));
  assert.ok(a.at.falls < a.at.bounce && a.at.bounce < a.end && b.start === a.end && a.blur.length === 1);
});
test("drawing code is checked before it runs", () => {
  assert.deepEqual(readDrawing(draws[1]), []);
  assert.deepEqual(readDrawing("const top=40;dot(9,top,3,lime)"), []);
  assert.match(readDrawing("top.close()").join(" "), /not available/);
  for (const [code, message] of [["fetch('x')", /not available/], ["c.constructor", /not available/], ["dot(Math.random(),1,1,lime)", /rnd/], ["while(1){}", /counted/], ["if(s>1){", /Syntax/], ["badge(9,9,'HELLO',1)", /L\.<label>/]])
    assert.match(readDrawing(code).join(" "), message, code);
  assert.match(readDrawing("dot(1,2,3,lime)", { declares: ["drop"] }).join(" "), /Declare the function drop/);
});
test("the writer plans, draws, repairs and reviews, and its board passes every later gate", { timeout: 120000 }, async () => {
  const asked = [], task = { log: [] };
  let broken = true;
  const ask = async (prompt) => {
    const brief = prompt.split("# ЗАДАНИЕ ОТ СТУДИИ")[1] ?? prompt, kind = /Direct this film/.test(brief) ? "plan" : /Draw the shared world/.test(brief) ? "world" : /You drew this/.test(brief) ? "look" : /whole film/.test(brief) ? "review" : "shot";
    asked.push(kind);
    const js = (code) => "```js\n" + code + "\n```";
    const text = { plan: () => JSON.stringify(planned), world: () => js(world), look: () => (/THIS IS SHOT 1/.test(brief) && !/#33227a/.test(brief) ? "Warmer floor.\n<<<<<<< FIND\n"+draws[0]+"\n=======\n"+draws[0].replace("#241a66","#33227a")+"\n>>>>>>> REPLACE" : "KEEP It reads well."), review: () => '{"redo":[{"shot":2,"notes":"Make the air visible."}]}',
      shot: () => { const i = /THIS IS SHOT 2/.test(brief) ? 1 : 0; if (i && broken) { broken = false; return js("drip(1,2,3)"); } return js(draws[i]); } }[kind]();
    return { text, model: "fixture", cost: 0.1 };
  };
  const out = await writeKutzergast({ theme: "kutzergast", voiceMode: "silent", text: lines.join("\n\n") }, task, () => {}, ask);
  assert.deepEqual([asked.filter((k) => k === "plan").length, asked.filter((k) => k === "shot").length, asked.filter((k) => k === "review").length], [1, 3, 1]);
  assert.equal(inspectScene(out.code, "kutzergast").kind, "storyboard");
  assert.equal(isBoardReel("kutzergast"), true);
  assert.equal(out.shots[0].world, world);
  assert.match(out.shots[0].draw, /#33227a/); // a correction may send back only the lines that change
  assert.throws(() => changed("dot(1,2,3,lime)", "<<<<<<< FIND\nnot there\n=======\nx\n>>>>>>> REPLACE"), /did not fit/);
  const P = normalize({ theme: "kutzergast", text: out.text, code: out.code });
  assert.deepEqual([P.format, P.fps, P.voiceMode, P.music, P.intro, P.artMode], ["16:9", 30, "lumean", SCORE_TRACK, 0, "story"]);
  assert.throws(() => normalize({ theme: "kutzergast", text: out.text.replace("bounce", "splash"), code: out.code }), /no longer says "bounce"/);
});
test("a label over a face and code that throws are caught in the page", { timeout: 60000 }, async () => {
  const stage = await openStage(), segs = estimateSegments(lines), shots = readPlan(planned, lines).shots;
  try {
    const at = (draw) => stage.inspect([{ ...shots[0], world, draw: draws[0] }, { ...shots[1], draw }], segs, 1);
    assert.match((await at("space(t);save(960+u*50,540);dot(0,0,200,coral);face(0,0,150);end();badge(960,540,L.gap,1)")).problems.join(" "), /covers a face/);
    // Whatever is drawn over a face is caught, however briefly; light over the whole face and marked features are fine.
    const head = "space(t);save(960+u*50,540);dot(0,0,200,coral);dot(-60,-30,26,ink);dot(60,-30,26,ink);face(0,0,170);";
    assert.match((await at(head + "end();dot(mix(300,1700,S(d*.5,d*.5+.3,s)),540,70,ice)")).problems.join(" "), /covers a face, \d+% of it/);
    assert.deepEqual((await at(head + "end();dot(300+u*200,300,90,ice);save();fade(.4);rect(0,0,W,H,cream);end()")).problems.filter((x) => /face/.test(x)), []);
    assert.deepEqual((await at(head + "dot(-60,-30,20,lime);face(0,0,170);end()")).problems.filter((x) => /face/.test(x)), []);
    assert.match((await at("space(t);nothing(1)")).problems.join(" "), /nothing is not defined/);
  } finally { await stage.close(); }
});
test("a Deep Dive film is always narrated by Lumean, or by a recording, or not at all", async () => {
  const base = { theme: "kutzergast", text: lines.join("\n\n"), code: kutzergastCode(readPlan(planned, lines).shots.map(({ plan, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world }) }))) };
  assert.equal(requestedVoiceMode(base), "lumean");
  assert.equal(voiceApi(base).v1, "style:kutzergast");
  assert.equal(voiceApi({ ...base, voiceMode: "lumean", lumeanTemplate: "abc" }).v1, "abc");
  assert.equal(STYLE_VOICES.kutzergast.voice, "j9jfwdrw7BRfcR43Qohk");
  for (const voiceMode of ["chatterbox", "tts", "eleven"]) assert.throws(() => normalize({ ...base, voiceMode }), /narrated by a Lumean voice/);
  assert.equal(normalize({ ...base, voiceMode: "silent" }).muteVoice, true);
  assert.ok(NEEDS.kutzergast);
  assert.ok((await styleRequirements("kutzergast", {})).checked.some((c) => c.id === "lumean"));
  assert.ok(!(await styleRequirements("kutzergast", { voiceMode: "silent" })).checked.some((c) => c.id === "lumean"));
});
test("a translation moves the cues and leaves the drawings alone", () => {
  const shots = readPlan(planned, lines).shots.map(({ plan, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world }) })), source = { theme: "kutzergast", text: lines.join("\n\n"), code: kutzergastCode(shots) };
  assert.match(voicePrompt(source, { label: "Spanish", language: "es" }), /"phrase":"drop breaks"/);
  const answer = JSON.stringify({ rows: [
    { text: "Una gota cae del grifo. Está a punto de rebotar.", cues: [{ phrase: "gota cae", occurrence: 1 }, { phrase: "rebotar", occurrence: 1 }] },
    { text: "El aire la sostiene un momento, y luego la gota se rompe.", cues: [{ phrase: "se rompe", occurrence: 1 }] },
  ] });
  const out = parseVoiceTranslation(answer, source, { label: "Spanish", language: "es" }), moved = inspectScene(out.code, "kutzergast").shots;
  assert.deepEqual(moved[1].cues, [{ id: "breaks", phrase: "se rompe", occurrence: 1, sound: "hit" }]);
  assert.equal(moved[1].draw, draws[1]);
  validateKutzergast(moved, out.text.split("\n\n"));
});
test("the score is stereo, follows the cuts and fades out", () => {
  const spec = { duration: 8, starts: [0, 2, 4, 6], words: [[0.3, 1.8]], seed: 3 }, wav = compose(spec);
  assert.equal(wav.length, 44 + 8 * 48000 * 4);
  let peak = 0; for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  assert.ok(peak > 6000 && peak < 32000, String(peak));
  assert.ok(Math.abs(wav.readInt16LE(wav.length - 4)) < 50);
  const m = moments({ duration: 60, starts: [0, 6, 13, 20, 27, 34, 41, 48, 54] });
  assert.ok(m.impact < m.resolve && m.resolve < m.swell && m.swell < 60);
});
