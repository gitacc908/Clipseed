// Deep Dive storyboards (style id kutzergast). The kutzergast skill (prompts/kutzergast) directs: its guides, its engine reference, its
// worked examples and its benchmark frames go to the writer. The writer plans one film, draws the shared world, then
// draws every shot in code. Each drawing runs in a real page and is looked at before it is accepted.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LEAD, ROOT, VOICE_UPLOADS } from "../config.js";
import { applyBlocks, askClaude } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { recordedSegments, splitText } from "../pipeline/segments.js";
import { requestedVoiceMode, voiceApi } from "../voiceapi.js";
import { lumeanText } from "../lumean.js";
import { alignParagraphs, readTimingWords } from "../voicefile.js";
import { stripMarks } from "../bilingual.js";
import { audioDuration } from "../proc.js";
import { readBoardJSON } from "./artwork-repair.js";
import { HOLD, estimateSegments, openStage, readDrawing } from "../kutzergast-stage.js";
import { findCue } from "../../shared/ifyou.ts";
import { cueOffset } from "../../shared/whatif.ts";
import { AMBIENCES, ENTRANCES, SOUNDS, timeShots } from "../../shared/kutzergast.ts";

// The limits are what the writer is asked for. Code somewhat over them is kept: writing it again takes longer than it is worth.
const PARALLEL = 6, WORLD_LIMIT = 30000, DRAW_LIMIT = 16000, OVER = 1.5, TRIES = 4;
const SKILL = path.join(ROOT, "prompts", "kutzergast");
export const BENCHMARK = path.join(SKILL, "benchmark.jpg");
const skill = (file) => fs.readFileSync(path.join(SKILL, file), "utf8").trim();
/** One "## …" section of a skill guide. */
export const skillSection = (file, heading) => skill(file).split(/\n(?=## )/).find((s) => s.startsWith("## " + heading)) ?? "";

export const kutzergastCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { Kutzergast, type KutzShot } from "../src/kutzergast";
const shots: KutzShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <Kutzergast {...props} shots={shots} />;
`;

// ───────────── what the skill's rules become inside Studio ─────────────
const TASK = "\n\n---\n\n# ЗАДАНИЕ ОТ СТУДИИ\n\n"; // server/claude.js sends everything above this line as the cached system prompt
const studio = `# How Studio runs the skill
Studio does the project work the skill describes by hand: it records the voice, times each shot to it, mixes the score and effects, renders and checks the MP4. Ignore the commands for node, ffmpeg, files, voice.cjs, mix.cjs and production.json. Your part is the direction and the drawings.
- One narration paragraph is one shot. A shot lasts as long as its paragraph takes to say, so nothing may be timed by a fixed film second.
- A shot is the body of draw(t, s, u, d, at, L). t: film seconds (use it for ambient motion that must not jump at a cut). s: seconds since this shot began. u: 0 to 1 through the shot. d: the shot's length in seconds. at.<cue>: the second in this shot when the narrator says that cue's words. L.<label>: the text of a planned on-screen label. Tie every event to at.<cue> plus or minus a small offset, and scale slower moves with u or d.
- When the next shot arrives with a move, this shot stays visible up to 0.6 s past its end: keep its motion going.
- Studio adds the grain, the transition between shots, motion blur around cues marked fast, and the sound of each cue.

# Drawing functions (the skill's main.js; nothing else exists)
The stage is 1920×1080, x right, y down, centre (960,540), angles in radians.
save(x=0,y=0,angle=0,scaleX=1,scaleY=scaleX) … end(): move the origin, always paired. fade(alpha): multiplies opacity until end().
dot(x,y,rx,fill,ry=rx,angle=0), ring(x,y,rx,colour,width=2,ry=rx,angle=0), arc(x,y,rx,from,to,colour,width=2,ry=rx,angle=0), rect(x,y,w,h,fill,cornerRadius=0), poly([x1,y1,x2,y2,…],colour,strokeWidth=0), path(svgPathString,colour,strokeWidth=0). Width 0 fills the shape.
el(x,y,rx,ry,angle) starts an ellipse path for fill(colour), pen(colour,width) or c.clip(). c is the 2D canvas context (inside save/end you may clip or set lineDash, shadow, globalCompositeOperation; never set its transform directly).
grad(x1,y1,x2,y2,...colours), radial(x,y,r,...colours): evenly spaced gradient fills. glow(x,y,r,'#rrggbb',strength=1): soft light. shine(x,y,r,colour): four-point sparkle.
badge(x,y,text,u,colour=lime,size=46): a pill label centred on x,y that shows as u goes 0 to 1. tag(x,y,time,from,to,text,dx,dy,colour=ice): a leader line from a point to a pill, shown from..to in the same clock as time. text(string,x,baseline,size,colour,align='center',weight=900).
face(x,y,rx,ry=rx): draws nothing. Call it once inside the head's own transform, right after the head is drawn, around the whole face. Studio refuses a shot where anything drawn later lands on it: a label, rain, debris, a light streak, a wave, a hand or a prop. Draw those behind the head or send them around it. After something that belongs to the face itself (a tear, a reflection in the eye), call face(...) again.
space(t,drift=0,zoom=1): star field over the whole frame. ball(type,x,y,r,rotation,tilt): lit sphere, 0 Earth, 1 rocky and cratered, 2 blue bands. asteroid(x,y,r,angle,seed,palette 0–3): faceted rock. singularity(x,y,r,t,strength,angle).
layer(w=1920,h=1080) makes an offscreen canvas, into(canvas,fn) draws on it, overlay(alpha,fn) draws a group at one opacity.
S(a,b,x) smooth 0→1 between a and b (reverse a and b to go 1→0), lin(a,b,x) linear, ramp(x,in0,in1,out0,out1) up then down, bell(x,centre,width) a brief pulse, out(u) ease-out, mix(a,b,u), mod(x,n), sat(x,lo=0,hi=1), rnd(integerSeed) → a function giving repeatable numbers 0..1.
sin cos abs sqrt pow exp floor max min round atan2 hypot pi tau W H Math (no random). Colours: lime #dcfc5d, ice #80ffff, ink #110a43, cream #fff5ce, coral #ff624a.
No browser objects, timers, dates, imports, async, while loops, or state kept between frames. Create seeded values inside the function, in a fixed order. Balance { and } everywhere, comments included.

# The bar
The attached benchmark sheet shows six frames of the skill's own film. Its subjects and drawings are taken: never reuse or relabel them. Match how much is drawn: a dark, saturated world with one strong light direction; every form built from a base gradient, a hard-edged shadow shape, a bright rim and clustered details; three or more depth planes moving at different speeds; big readable silhouettes; secondary motion everywhere; warm subject on cool darks or the reverse. Flat icons on an empty background, lone circles, thin outlines and centred diagrams fail.`;
const direct = () => [studio, skill("direction.md"), skill("engine.md")].join("\n\n");
const drawing = () => [direct(), "# Worked examples from the skill\nStudy how much is drawn per object, how joints, contact and depth are handled, and how timing is layered. They use absolute film times and other subjects, so take the craft and none of the content.",
  "## A desk scene with a character rig, room.js\n```js\n" + skill("examples/room.js") + "\n```",
  "## Matched camera moves, a fall and a cutaway, world.js\n```js\n" + skill("examples/world.js") + "\n```"].join("\n\n");

const direction = (params) => {
  const note = [params.idea, params.plot].filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 3000);
  return note ? "\nThe author's direction: " + JSON.stringify(note) : "";
};
const numbered = (lines) => lines.map((l, i) => `${i + 1}. ${l}`).join("\n");

// ───────────── 1. the film plan ─────────────
export function planPrompt(params, lines) {
  return [studio, skill("SKILL.md"), skill("direction.md"), skill("production.md")].join("\n\n") + TASK +
`Direct this film: ${lines.length} shots, one per narration paragraph. Read the whole narration first, then design one visual world made for this subject.
Return JSON only:
{"title":"2–5 words","look":"palette with hex values, light direction, how forms are shaded, what the space feels like","kit":[{"name":"diver","call":"diver(x,y,scale,{lean,look,blink,arm})","what":"every detail that keeps it recognisable: proportions, colours, light, moving parts"}],"motif":"the opening object and how it returns changed at the end","shots":[{"title":"2–5 words","opens":"the picture at the first frame: what is where on screen","story":"the two or three distinct changes in order, and the word each lands on","closes":"the picture at the last frame, with the screen position the eye is on","camera":"the move and why","depth":"what is behind, at and in front of the subject, and how each plane moves","enter":{"kind":"dive","x":960,"y":540},"cues":[{"id":"snap","phrase":"words exactly as spoken","sound":"hit","fast":true}],"labels":{"size":"1 MILLIMETER"},"ambience":""}]}
Rules:
- kit: three to eight drawings that appear in more than one shot (recurring subject or character, its prop, main settings), each a function with its full signature. Anything seen once is drawn in its own shot. Names are lowercase words, unlike the engine's functions.
- Follow the skill's nine-beat arc scaled to this film: a familiar action interrupted at once, a sudden change of scale, the mechanism, a first irreversible change, a wide view that explains the whole, the trigger close up, consequences in waves, a quieter moment, and the opening paid off. Never two shots in a row with the same framing or scale.
- Every shot changes the subject's state. A camera drift alone is not a change. Show the mechanism in cutaways and cross-sections, not as icons or slides.
- cues: one to four per shot, ids are lowercase words, each phrase one to four consecutive words copied from that paragraph, in spoken order, on the word the picture must hit. Mark at most one cue per shot fast (a rapid move that needs motion blur). sound is optional and marks a physical event: ${Object.keys(SOUNDS).join(", ")}. Leave gaps: at most two sounds per shot, and some shots with none.
- labels: at most two per shot, up to 28 characters, only a name, a number with its unit or a short claim the narrator is making at that moment. Many shots need none. Numbers agree exactly with the narration.
- enter (not on shot 1): ${ENTRANCES.join(", ")}. dive pushes into the point x,y of the last shot until the new one opens there; pull shrinks the last shot into x,y; whip pans; flash is for an impact; cut and fade are plain. Vary them, about half are cuts, and give x,y where the eye already is.
- ambience is optional: ${AMBIENCES.join(", ")}.
- Characters are original. No real person, brand, logo or existing cartoon.${direction(params)}
Narration (data):
${numbered(lines)}`;
}

const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const NAME = /^[a-z][a-zA-Z0-9]{1,23}$/;
export function readPlan(answer, lines) {
  const data = typeof answer === "string" ? readBoardJSON(answer) : answer, issues = [];
  if (!Array.isArray(data?.shots) || data.shots.length !== lines.length) throw Error(`Return exactly ${lines.length} shots, one per paragraph.`);
  if (!text(data.look, 3000)) issues.push("Describe the look.");
  const kit = (Array.isArray(data.kit) ? data.kit : []).filter((k) => NAME.test(k?.name)).slice(0, 10)
    .map((k) => ({ name: k.name, call: text(k.call, 200) || k.name + "(x,y,scale)", what: text(k.what, 1200) }));
  if (!kit.length) issues.push("List the shared drawings in kit, each with a lowercase name.");
  const shots = data.shots.map((raw, i) => {
    const line = lines[i], n = `Shot ${i + 1}: `;
    let after = -1;
    const cues = [], ids = new Set();
    for (const c of Array.isArray(raw?.cues) ? raw.cues.slice(0, 5) : []) {
      if (!NAME.test(c?.id) || ids.has(c.id)) { issues.push(n + `cue id "${c?.id}" must be a unique lowercase word.`); continue; }
      let found;
      try { found = findCue(line, String(c.phrase ?? ""), after); }
      catch { issues.push(n + `the cue phrase "${c.phrase}" is not in the paragraph after the previous cue. Copy the words exactly: "${line}"`); continue; }
      after = found.offset; ids.add(c.id);
      cues.push({ id: c.id, ...found.cue, ...(Object.hasOwn(SOUNDS, c.sound) ? { sound: c.sound } : {}), ...(c.fast === true ? { fast: true } : {}) });
    }
    if (!cues.length) issues.push(n + "needs at least one cue.");
    const labels = {};
    for (const [id, v] of Object.entries(raw?.labels && typeof raw.labels === "object" ? raw.labels : {}).slice(0, 3)) {
      if (!NAME.test(id) || !text(v, 80)) continue;
      if (text(v, 80).length > 32) issues.push(n + `label "${text(v, 80)}" is longer than 28 characters.`);
      labels[id] = text(v, 32);
    }
    const story = text(raw?.story, 1500);
    if (!story) issues.push(n + "describe the story of the shot.");
    const kind = i && ENTRANCES.includes(raw?.enter?.kind) ? raw.enter.kind : "cut", at = (v, max) => (Number.isFinite(v) ? Math.round(Math.min(max, Math.max(0, v))) : undefined);
    const x = at(raw?.enter?.x, 1920), y = at(raw?.enter?.y, 1080);
    return {
      title: text(raw?.title, 60) || `Shot ${i + 1}`, story, cues, labels,
      ...(kind !== "cut" ? { enter: { kind, ...(x !== undefined && y !== undefined ? { x, y } : {}) } } : {}),
      ...(AMBIENCES.includes(raw?.ambience) ? { ambience: raw.ambience } : {}),
      plan: { opens: text(raw?.opens, 800), closes: text(raw?.closes, 800), camera: text(raw?.camera, 500), depth: text(raw?.depth, 800) },
    };
  });
  if (issues.length) throw Error(issues.slice(0, 12).join("\n"));
  return { title: text(data.title, 80), look: text(data.look, 3000), motif: text(data.motif, 800), kit, shots };
}

// ───────────── 2. the shared world ─────────────
export const worldPrompt = (plan) => drawing() + TASK +
`Draw the shared world of the film "${plan.title}": the functions every shot will call. They set the quality of the whole film, so give them the detail of the benchmark.
Look: ${plan.look}
Motif: ${plan.motif}
Functions to declare, with these names and signatures:
${plan.kit.map((k) => `- ${k.call} [name ${k.name}]: ${k.what}`).join("\n")}
How the shots use them: ${plan.shots.map((s, i) => `${i + 1}. ${s.story}`).join(" ")}
- Declare plain functions (and constants for the palette). Each function draws around its own origin, pairs every save with end, and takes its pose and time as arguments with sensible defaults, so a shot can act with it: eyes that look and blink, limbs that reach, parts that open, bend, break or glow. Settings fill the frame with margin (x −300 to 2220, y −300 to 1380) so a camera can move, and take a camera offset for parallax.
- Any function that draws a head calls face(...) inside the head's transform right after the head's features.
- Also declare sheet(t): one full 1920×1080 frame that shows every function at once, large, at two poses where it has poses, over the film's own setting. Studio looks at it.
- Up to ${WORLD_LIMIT} characters. Put no words in the drawings.
Return one \`\`\`js block with the declarations and nothing else.`;

// ───────────── 3. one shot ─────────────
function shotBrief(plan, lines, segments, i) {
  const s = plan.shots[i], timed = timeShots(plan.shots, segments)[i], row = (k) => plan.shots[k] && `Shot ${k + 1} "${plan.shots[k].title}": opens: ${plan.shots[k].plan.opens} | story: ${plan.shots[k].story} | closes: ${plan.shots[k].plan.closes}`;
  return `Film: "${plan.title}". Look: ${plan.look}
Motif: ${plan.motif}
${i ? "Before: " + row(i - 1) + "\n" : ""}THIS IS SHOT ${i + 1} of ${lines.length}, "${s.title}".
Narration: "${lines[i]}"
Opens: ${s.plan.opens}
Story: ${s.story}
Closes: ${s.plan.closes}
Camera: ${s.plan.camera}
Depth: ${s.plan.depth}
Arrives by: ${s.enter ? JSON.stringify(s.enter) : "cut"}
${plan.shots[i + 1] ? "After: " + row(i + 1) + "\nThe next shot arrives by: " + (plan.shots[i + 1].enter ? JSON.stringify(plan.shots[i + 1].enter) : "cut") + "\n" : "This is the last shot. The picture holds about two seconds after the voice ends: let the final image land and keep breathing.\n"}Length about ${(timed.end - timed.start).toFixed(1)} s (d). Cues at about: ${s.cues.map((c) => `at.${c.id} = ${timed.at[c.id].toFixed(2)} on "${c.phrase}"${c.fast ? " (fast)" : ""}${c.sound ? ` (sound: ${c.sound})` : ""}`).join("; ")}. A translated or repeated recording shifts these, so always use the names.
Labels: ${Object.keys(s.labels).length ? Object.entries(s.labels).map(([k, v]) => `L.${k} = "${v}"`).join("; ") : "none, so put no words on screen"}.`;
}
export const shotPrompt = (plan, lines, segments, i, world) => drawing() +
`\n\n# The world of this film\nThese functions exist in every shot. Call them; do not redeclare or restyle them.\n\`\`\`js\n${world}\n\`\`\`` + TASK +
shotBrief(plan, lines, segments, i) + `
Draw it. Fill the whole frame at every moment, from the first to the last. Stage the changes on the cues with anticipation before and consequences after. Layer background, subject and foreground at their own speeds. Add what this shot alone needs in full detail: cutaways, surfaces, particles with a cause. Finish with light and rim. Leave room for each label, show it when its words are spoken, keep it inside x 60–1860 and y 60–1020 and off every face for as long as it is up. All words on screen come from L.
Up to ${DRAW_LIMIT} characters, and about 250 ms of drawing a frame at most (a few hundred small shapes are fine, tens of thousands are not).
Return one \`\`\`js block with only the body of draw(t,s,u,d,at,L).`;

// A drawing is long, so a correction sends back only the lines that change (server/claude.js applies them).
const CHANGES = `Return only what changes, as one or more blocks. Copy the FIND lines exactly from your code, enough of them to occur once:\n<<<<<<< FIND\n(lines of the current code)\n=======\n(what replaces them)\n>>>>>>> REPLACE
If most of the code changes, return the complete code in one \`\`\`js block instead.`;
export const lookPrompt = (what, brief, code, notes, final) => drawing() + TASK +
`${brief}

You drew this and Studio rendered it: the first attached picture is your ${what}, with the time in each corner; the second is the skill's benchmark sheet.
Your code:
\`\`\`js
${code}
\`\`\`
${notes ? `The director's notes, which must be answered: ${notes}\n` : ""}Look at the pictures as a demanding art director at phone size. Check in order: is the subject instantly readable and in the right place; does the story visibly happen, on time; are there broken or detached limbs, props that float without a cause, shapes cut by the frame edge, holes in the background; is any face covered or crowded; can every label be read against what is behind it; is each frame as rich, lit and layered as the benchmark, or do parts look empty, flat or like a diagram.
${final ? "" : "A first drawing almost always has something worth fixing. "}If nothing on that list needs work, answer KEEP and one sentence. Otherwise fix the most visible problems and keep what works. ${CHANGES}`;

const fenced = (answer) => String(answer).match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/i)?.[1]?.trim();
/** The code after an answer: replacement blocks applied to `code`, or a complete new version. Undefined when it has neither. */
export function changed(code, answer) {
  if (!code || !/^<{7} ?FIND/m.test(answer)) return fenced(answer);
  try { return applyBlocks(code, answer).trim(); } catch (e) { throw Error(`A replacement block did not fit the current code (${e.message}). Return the complete code in one js block.`); }
}

export function reviewPrompt(plan, lines) {
  return [studio, skill("direction.md")].join("\n\n") + TASK + `The first attached picture is the whole film "${plan.title}" in order, three frames per shot (start, middle, end), each stamped with its film time; the second is the skill's benchmark sheet.
${plan.shots.map((s, i) => `${i + 1}. "${lines[i]}" → ${s.story}`).join("\n")}
Compare the opening, the middle and the ending with the benchmark. Name the shots that let the film down: the subject changes design, the event in the narration is not visible, the frame is sparse or confusing, two neighbours look the same, a face is covered, a label is unreadable or wrong. Up to ${Math.max(2, Math.round(lines.length / 4))}, the worst first, and none if the film holds.
Return JSON only: {"redo":[{"shot":3,"notes":"what is wrong and what to draw instead, concretely"}]}`;
}

// ───────────── the finished board ─────────────
export function validateKutzergast(shots, lines) {
  if (!Array.isArray(shots) || shots.length !== lines.length) throw Error("Use a Deep Dive storyboard with one shot per paragraph.");
  if (shots[0].world !== undefined) { const p = readDrawing(shots[0].world, { limit: WORLD_LIMIT * OVER }); if (p.length) throw Error("Shared drawings: " + p[0]); }
  shots.forEach((s, i) => {
    const p = readDrawing(s.draw, { limit: DRAW_LIMIT * OVER });
    if (p.length) throw Error(`Shot ${i + 1}: ${p[0]}`);
    if (!Array.isArray(s.cues) || typeof s.labels !== "object") throw Error(`Shot ${i + 1} is incomplete.`);
    for (const c of s.cues) try { cueOffset(lines[i], c); } catch { throw Error(`Shot ${i + 1}: the narration no longer says "${c.phrase}". Write the storyboard again for the changed text.`); }
  });
  return shots;
}

async function inBatches(items, size, fn) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}
/**
 * "Record before drawing" (the skill): the narrator reads the finished script first and the shots are drawn to those
 * timings. The render finds the same recording again, so it is ordered and paid for once.
 */
async function record(params, lines, task, onStage) {
  if (requestedVoiceMode(params) !== "lumean") return estimateSegments(lines);
  onStage("Recording the narration");
  const spoken = lines.map(stripMarks), voice = voiceApi({ ...params, voiceMode: "lumean" });
  const { audio, timing } = await voice.file(lumeanText(spoken), voice.v1, (l) => task?.log?.push(l), () => !!task?.cancelled, {});
  throwIfStopped(task);
  if (!timing) return estimateSegments(lines);
  const said = alignParagraphs(spoken, readTimingWords(path.join(VOICE_UPLOADS, timing)));
  return recordedSegments(lines, said, LEAD, 0, (await audioDuration(path.join(VOICE_UPLOADS, audio))) + LEAD + HOLD);
}
export const kutzergastPrompt = (params) => planPrompt(params, splitText(params.text, true));

export async function writeKutzergast(params, task, onStage = () => {}, ask = askClaude, stageOf = openStage) {
  const lines = splitText(params.text, true), segments = await record(params, lines, task, onStage);
  let model, cost = 0, priced = true;
  const say = async (prompt, images = []) => {
    throwIfStopped(task);
    const reply = await ask(prompt, task, () => {}, images.length ? { images, needsClaude: true } : undefined);
    throwIfStopped(task);
    model = reply.model;
    if (Number.isFinite(reply.cost)) cost += reply.cost; else priced = false;
    return reply.text;
  };

  onStage("Directing the film");
  const planned = planPrompt(params, lines), planCache = artworkCheckpoint("kutzergast-plan", [planned]);
  let plan = planCache.read()?.plan;
  for (let attempt = 1, feedback = ""; !plan; attempt++) {
    const answer = await say(planned + feedback, [BENCHMARK]);
    try { plan = readPlan(answer, lines); planCache.save({ plan }); }
    catch (e) {
      recordCheck(task, "storyboard", attempt >= 3 ? "fail" : "retry", { reason: e.message, attempt });
      if (attempt >= 3) throw e;
      feedback = `\nYour previous answer: ${answer.slice(0, 60000)}\nCorrect these problems and return the complete JSON again: ${e.message}`;
    }
  }

  const stage = await stageOf(), folder = fs.mkdtempSync(path.join(os.tmpdir(), "kutzergast-"));
  const board = (world, i, draw) => plan.shots.map((s, k) => ({ ...s, draw: k === i ? draw : "", ...(k ? {} : { world }) }));
  /** What is wrong with a piece of code: rules first, then the drawing itself. "hard" problems may not ship. */
  const test = async (shots, segs, i, code, rules, soft = false) => {
    const broken = readDrawing(code, rules);
    if (broken.length) return { hard: broken, problems: broken };
    let seen;
    try { seen = await stage.inspect(shots, segs, i); } catch (e) { return { hard: [e.message], problems: [e.message] }; }
    const hard = seen.problems.filter((p) => /throws|without|covers? a face|two different pictures|slow|takes \d+ ms/.test(p));
    return { hard, problems: soft ? hard : seen.problems, ms: seen.ms };
  };
  /** Ask for code until it passes, then let the writer look at it. Returns the best code that passed. */
  const produce = async ({ name, first, start, check, picture, brief, looks, notes = "" }) => {
    let code = start, passed, prompt = first, feedback = "";
    const fix = (problems) => `\nYour previous code:\n\`\`\`js\n${code.slice(0, 60000)}\n\`\`\`\nStudio ran it and found these problems. Fix them.\n- ${problems.join("\n- ")}\n${CHANGES}`;
    // A drawing kept from an earlier run answers to today's checks too.
    if (start) { const { problems } = await check(start); if (problems.length) feedback = fix(problems); else passed = start; }
    for (let attempt = 1; !passed; attempt++) {
      const answer = await say(prompt + feedback, [BENCHMARK]);
      let result;
      try {
        const next = changed(code, answer);
        if (!next) throw Error("Return the code in one ```js block.");
        code = next; result = await check(code);
      } catch (e) { throwIfStopped(task); result = { hard: [e.message], problems: [e.message] }; }
      if (!result.problems.length || (attempt >= TRIES && !result.hard.length)) { passed = code; if (result.problems.length) recordCheck(task, "storyboard", "flag", { reason: `${name}: ${result.problems.join(" ")}` }); break; }
      recordCheck(task, "storyboard", attempt >= TRIES ? "fail" : "retry", { reason: `${name}: ${result.problems.join(" ")}`, attempt });
      if (attempt >= TRIES) throw Error(`${name} could not be drawn: ${result.problems[0]}`);
      code ??= answer;
      feedback = fix(result.problems);
    }
    for (let look = 1; look <= looks; look++) {
      let answer = await say(lookPrompt(name, brief, passed, look === 1 ? notes : "", look > 1), [await picture(passed, look), BENCHMARK]);
      const read = async (base, text) => {
        try { const next = changed(base, text); return next ? { code: next, ...(await check(next)) } : null; }
        catch (e) { throwIfStopped(task); return { code: base, problems: [e.message] }; }
      };
      let result = await read(passed, answer);
      if (!result) break;
      if (result.problems.length) {
        answer = await say(lookPrompt(name, brief, passed, look === 1 ? notes : "", look > 1) + `\nYou have already changed it to this:\n\`\`\`js\n${result.code.slice(0, 60000)}\n\`\`\`\nStudio ran that and found: ${result.problems.join(" ")}\nFix these in the changed version. ${CHANGES}`, [await picture(passed, look), BENCHMARK]);
        result = (await read(result.code, answer)) ?? result;
      }
      if (result.problems.length) { recordCheck(task, "storyboard", "note", { reason: `${name}: kept the earlier drawing, the revision had problems. ${result.problems[0]}` }); break; }
      passed = result.code;
    }
    return passed;
  };

  try {
    onStage("Drawing the film's world");
    const worldAsk = worldPrompt(plan), worldCache = artworkCheckpoint("kutzergast-world", [worldAsk]);
    let world = worldCache.read()?.code;
    if (!world) {
      const segs = estimateSegments(["The world of the film, drawn once."]);
      const shots = (code) => [{ title: "World", story: "", cues: [], labels: {}, world: code, draw: "sheet(t)" }];
      world = await produce({ name: "world sheet", first: worldAsk, brief: `The shared drawings of the film "${plan.title}". Look: ${plan.look}\n${plan.kit.map((k) => `- ${k.call}: ${k.what}`).join("\n")}\nThe code declares these functions and sheet(t), which shows them all.`, looks: 2,
        check: (code) => test(shots(code), segs, 0, code, { limit: WORLD_LIMIT * OVER, declares: [...plan.kit.map((k) => k.name), "sheet"] }, true),
        picture: (code, look) => stage.sheet(path.join(folder, `world-${look}.jpg`), shots(code), segs, 0, [0.3, 1.4], 1) });
      worldCache.save({ code: world });
    }
    let done = 0;
    const count = () => onStage(`Drawing the shots · ${done}/${lines.length}`);
    count();
    const drawShot = async (i, start, notes, looks) => {
      const d = segments[i].end - segments[i].start, name = `shot ${i + 1}`, brief = shotBrief(plan, lines, segments, i) + "\nThe world functions available: " + plan.kit.map((k) => k.call).join("; ");
      return produce({ name, start, notes, looks, brief, first: shotPrompt(plan, lines, segments, i, world),
        check: (code) => test(board(world, i, code), segments, i, code, { limit: DRAW_LIMIT * OVER }),
        picture: (code, look) => stage.sheet(path.join(folder, `shot-${i + 1}-${notes ? "redo" : "look"}-${look}.jpg`), board(world, i, code), segments, i, [0.02, 0.14, 0.27, 0.4, 0.52, 0.65, 0.77, 0.89, 0.98].map((k) => k * d), 3) });
    };
    const caches = lines.map((_, i) => artworkCheckpoint("kutzergast-shot", [shotPrompt(plan, lines, segments, i, world)]));
    const draws = await inBatches(lines, PARALLEL, async (_, i) => {
      const kept = caches[i].read()?.code, code = await drawShot(i, kept, "", kept ? 0 : 2);
      if (kept !== code) caches[i].save({ code });
      done++; count();
      return code;
    });

    const film = () => plan.shots.map(({ plan: _, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world }) }));
    // The whole film once, in order: the shots were drawn side by side, so this is the first look at how they cut together.
    onStage("Reviewing the whole film");
    const reviewCache = artworkCheckpoint("kutzergast-review", [draws, world]);
    let redo = reviewCache.read()?.redo;
    if (!redo) {
      try {
        const times = segments.flatMap((s) => [0.2, 0.55, 0.92].map((k) => s.start + (s.end - s.start) * k)), pages = [];
        for (let k = 0; k < times.length; k += 36) pages.push(await stage.sheet(path.join(folder, `film-${k}.jpg`), film(), segments, null, times.slice(k, k + 36), 6));
        const answer = readBoardJSON(await say(reviewPrompt(plan, lines) + (pages.length > 1 ? `\nThe film fills the first ${pages.length} pictures.` : ""), [...pages.slice(0, 4), BENCHMARK]));
        redo = (Array.isArray(answer?.redo) ? answer.redo : []).filter((r) => Number.isInteger(r?.shot) && r.shot >= 1 && r.shot <= lines.length && text(r.notes, 1500)).slice(0, Math.max(2, Math.round(lines.length / 4)));
        reviewCache.save({ redo });
      } catch (e) { throwIfStopped(task); redo = []; recordCheck(task, "storyboard", "flag", { reason: "The film review did not finish: " + e.message }); }
    }
    let again = 0;
    await inBatches(redo, PARALLEL, async ({ shot, notes }) => {
      onStage(`Redrawing after the film review · ${++again}/${redo.length}`);
      recordCheck(task, "storyboard", "retry", { reason: `Shot ${shot}: ${text(notes, 300)}` });
      try { draws[shot - 1] = await drawShot(shot - 1, draws[shot - 1], text(notes, 1500), 1); caches[shot - 1].save({ code: draws[shot - 1] }); }
      catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: `Shot ${shot} kept its first drawing: ${e.message}` }); }
    });
    if (redo.length) artworkCheckpoint("kutzergast-review", [draws, world]).save({ redo: [] }); // reviewed once: making it again changes nothing
    const shots = validateKutzergast(film(), lines);
    return { shots, title: plan.title, text: lines.join("\n\n"), code: kutzergastCode(shots), model, cost: priced ? cost : undefined };
  } finally {
    await stage.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
