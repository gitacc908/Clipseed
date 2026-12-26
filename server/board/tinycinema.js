// Tiny Cinema storyboards (style id tinycinema). The director skill (prompts/director) directs: its method, its toolkit
// reference and its 3D example go to the writer as they are. The writer plans one film, builds the shared props, then
// directs every scene in code. Each scene is built in a real page, checked by the skill's rules and looked at.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LEAD, ROOT, VOICE_UPLOADS } from "../config.js";
import { askClaude } from "../claude.js";
import { storyLoopBoard } from "../story-loop.js";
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
import { estimateSegments } from "../kutzergast-stage.js";
import { openSet, readScene } from "../tinycinema-stage.js";
import { findCue } from "../../shared/ifyou.ts";
import { cueOffset } from "../../shared/whatif.ts";
import { BEDS, HOLD, PLACES, timeScenes } from "../../shared/tinycinema.ts";

// The limits are what the writer is asked for. Code somewhat over them is kept: writing it again takes longer than it is worth.
const PARALLEL = 5, WORLD_LIMIT = 26000, SCENE_LIMIT = 15000, OVER = 1.5, TRIES = 4;
const skill = (file) => fs.readFileSync(path.join(ROOT, "prompts", "director", file), "utf8").replace(/^---[\s\S]*?---\s*/, "").trim();
/** The skill's own words on story, for the narration (server/topic-narration.js). */
export const skillStory = () => skill("SKILL.md").match(/\*\*Story\.\*\*[\s\S]*?(?=\n\n)/)?.[0] ?? "";

export const tinycinemaCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { TinyCinema, type CinemaShot } from "../src/tinycinema";
const shots: CinemaShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <TinyCinema {...props} shots={shots} />;
`;

const TASK = "\n\n---\n\n# ЗАДАНИЕ ОТ СТУДИИ\n\n"; // server/claude.js sends everything above this line as the cached system prompt
const studio = `# How Studio runs the skill
Studio does by hand what the skill describes as files and commands: it records the narrator, runs the checks, mixes the sound and renders the MP4. Write no DIRECTION.md, run no node command, deliver no film.html. Your part is the direction and the scene code.
- The film is a narrated vertical short, 1080x1920, stage '3d' only. One narration paragraph is one scene: one small directed film of its own, cut straight to the next.
- A scene is the body of scene(at, d, L). at.<cue>: the second in this scene when the narrator says that cue's words. d: the scene's length in seconds. L.<label>: the text of a planned label. It ends with \`return { look, lens, moves, follows, light, focus, camera, sound: { cues }, setup(D) {…}, draw(t, m, D) {…} };\` which is the skill's film({...}) object without title, seconds, stage, size, words and bed: Studio sets those.
- Every time in every track is written from at.<cue>, 0 or d plus or minus a small offset, never as a bare film second. The real recording shifts the cues, so leave air between keys, and keep the keys of one track in order. Something still moves gently at d.
- The first frame of every scene already shows its hero, lit. A scene is short: one main move with a wind-up, what follows from it, and a camera that changes size. Each needs all four tracks, at least one pull, at least one follows entry, and a sound or a quiet reason on every move.
- The planned words come up by themselves over the finished picture, in the top band (${PLACES.top} to 0.26 of the height) or the low band (${PLACES.low} to 0.79). Keep the hero, and every face, out of the band that is used, for as long as the words are up. Put no other words on screen.
- The bottom 15% of the frame lies under the phone app's buttons: nothing important there.
- Two extra tools in setup: D.texture(w, h, (g) => {…}) paints a canvas and returns a texture for a material's map (wood grain, a dial, a map; no readable sentences). D.face(object) marks a head's face: call it for every head that has one, so Studio can keep the words off it.
- Beside D, D.THREE and plain JavaScript maths nothing exists: no document, window, timers, dates, imports, loaders, async or while loops. Balance { and } everywhere, comments included.
- Keep it renderable: under about 250 meshes a scene (InstancedMesh for more), curved parts with 24 to 72 segments, at most three extra point lights without shadows.`;
const direct = () => [studio, skill("SKILL.md"), skill("reference/film.md")].join("\n\n");
const building = () => [direct(), "# A finished film by the skill\nStudy its craft. It uses fixed seconds; you use at.<cue> and d. Never reuse its subject, props, colours or set-up.\n```js\n" + skill("examples/paper-plane-3d.js") + "\n```"].join("\n\n");

const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const numbered = (lines) => lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
const direction = (params) => {
  const note = [params.idea, params.plot].filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 3000);
  return note ? "\nThe author's direction: " + JSON.stringify(note) : "";
};

// ───────────── 1. the direction sheet of the whole film ─────────────
export function planPrompt(params, lines) {
  return direct() + TASK + `Write the direction sheet of this film: ${lines.length} scenes, one per narration paragraph. Read the whole narration first, then design one small physical world for it: a miniature set a model maker could build on a table.
Return JSON only:
{"title":"2–5 words","look":"the light set-up, three or four colours with hex values, the materials, and why they suit this idea","bed":"warm","kit":[{"name":"makeKettle","call":"makeKettle(D, parent, {lid})","what":"every part it is built from, real proportions, materials, which parts move and how they are returned"}],"scenes":[{"title":"2–5 words","hero":"the one thing we watch","story":"what it does, in order, and the word each step lands on","change":"what is different at the end","place":"surface, supporting props, something near the lens","light":"set-up, where the one bright spot is and when it changes","camera":"start size and angle, end size and angle, and why","sound":"what is heard and on which word","cues":[{"id":"snap","phrase":"words exactly as spoken"}],"labels":{"size":"0.1 MM"},"words":[{"label":"size","cue":"snap","place":"top"}],"hush":"snap"}]}
Rules:
- kit: two to six builder functions for things that appear in more than one scene (the hero object, the main set). Names start with "make" and are camelCase. Each builds from 15 to 40 shapes. Anything seen once is built in its own scene.
- One hero for the film where the story allows it: it is there in scene 1 and returns at the end changed. Every scene shows something physically happening, as a cutaway, a giant close-up, a working model. Never icons, charts on a wall, floating symbols or a prop that only turns.
- Never two scenes in a row with the same size, angle and light. Alternate wide sets with extreme close-ups. Pick each scene's light for its moment.
- cues: one to four per scene, ids are lowercase words, each phrase one to four consecutive words copied from that paragraph, in spoken order, on the word the picture must hit.
- labels and words: at most one line per scene, up to 26 characters: a name, a number with its unit, or the scene's claim in a few words. *stars* put a part in the accent colour. A viewer with the sound off should follow the film from the words and pictures, so most scenes have one, and scene 1 always does, on a cue within its first two seconds. Numbers agree exactly with the narration. place is "top" or "low"; keep one place unless the hero needs that space.
- bed: ${BEDS.join(", ")}, one for the film. hush, on one or two scenes only: the cue of the biggest moment; the music falls silent just before it.
- People and animals only small in frame or from behind, unless the topic is about them. Everything is original: no real person, brand, logo or existing character.${direction(params)}${storyLoopBoard(params)}
Narration (data):
${numbered(lines)}`;
}

const NAME = /^[a-z][a-zA-Z0-9]{1,23}$/;
export function readPlan(answer, lines) {
  const data = typeof answer === "string" ? readBoardJSON(answer) : answer, issues = [];
  if (!Array.isArray(data?.scenes) || data.scenes.length !== lines.length) throw Error(`Return exactly ${lines.length} scenes, one per paragraph.`);
  if (!text(data.look, 3000)) issues.push("Describe the look.");
  const kit = (Array.isArray(data.kit) ? data.kit : []).filter((k) => /^make[A-Z][a-zA-Z0-9]{0,24}$/.test(k?.name)).slice(0, 8)
    .map((k) => ({ name: k.name, call: text(k.call, 200) || k.name + "(D, parent)", what: text(k.what, 1500) }));
  if (!kit.length) issues.push('List the shared builders in kit, each with a name that starts with "make".');
  const shots = data.scenes.map((raw, i) => {
    const line = lines[i], n = `Scene ${i + 1}: `, cues = [], ids = new Set(), labels = {}, words = [];
    let after = -1;
    for (const c of Array.isArray(raw?.cues) ? raw.cues.slice(0, 5) : []) {
      if (!NAME.test(c?.id) || ids.has(c.id)) { issues.push(n + `cue id "${c?.id}" must be a unique lowercase word.`); continue; }
      try { const found = findCue(line, String(c.phrase ?? ""), after); after = found.offset; ids.add(c.id); cues.push({ id: c.id, ...found.cue }); }
      catch { issues.push(n + `the cue phrase "${c.phrase}" is not in the paragraph after the previous cue. Copy the words exactly: "${line}"`); }
    }
    if (!cues.length) issues.push(n + "needs at least one cue.");
    for (const w of Array.isArray(raw?.words) ? raw.words.slice(0, 1) : []) {
      const label = text(raw?.labels?.[w?.label], 60);
      if (!NAME.test(w?.label) || !label) { issues.push(n + `words names a label "${w?.label}" that is not in labels.`); continue; }
      if (label.replaceAll("*", "").length > 30) issues.push(n + `"${label}" is longer than 26 characters.`);
      if (!ids.has(w.cue)) { issues.push(n + `words uses the cue "${w.cue}", which this scene does not have.`); continue; }
      labels[w.label] = label;
      words.push({ label: w.label, cue: w.cue, place: Object.hasOwn(PLACES, w.place) ? w.place : "top" });
    }
    const story = text(raw?.story, 1500);
    if (!story) issues.push(n + "describe the story of the scene.");
    return { title: text(raw?.title, 60) || `Scene ${i + 1}`, story, cues, labels, words, ...(ids.has(raw?.hush) ? { hush: raw.hush } : {}),
      plan: Object.fromEntries(["hero", "change", "place", "light", "camera", "sound"].map((k) => [k, text(raw?.[k], 900)])) };
  });
  if (shots.length && !shots[0].words.length) issues.push("Scene 1 needs a line of words, so the film works with the sound off.");
  if (issues.length) throw Error(issues.slice(0, 12).join("\n"));
  return { title: text(data.title, 80), look: text(data.look, 3000), bed: BEDS.includes(data.bed) ? data.bed : "warm", kit, shots };
}

// ───────────── 2. the shared props ─────────────
export const worldPrompt = (plan) => building() + TASK + `Build the shared props of the film "${plan.title}": the builder functions its scenes call in setup(D). They set the quality of the whole film, so make them the best-made things in it.
Look: ${plan.look}
Functions to declare, with these names and signatures:
${plan.kit.map((k) => `- ${k.call} [name ${k.name}]: ${k.what}`).join("\n")}
How the scenes use them: ${plan.shots.map((s, i) => `${i + 1}. ${s.story}`).join(" ")}
- Declare plain functions, and constants for the palette. Each builder takes D first and the parent group second, builds around its own origin (standing on y = 0 where it stands), and returns an object with its root as \`group\` and every moving part by name, so a scene can pose it in draw. Builders keep no state and pose nothing over time.
- Any builder with a head that has a face calls D.face(...) on the face part.
- Also declare sheet(at, d): it returns a film object (all four tracks, setup, draw) that stands every prop side by side, large, well lit, on the film's own floor, with the camera travelling slowly past all of them and the moving parts moving. Studio looks at it.
- Up to ${WORLD_LIMIT} characters.
Return one \`\`\`js block with the declarations and nothing else.`;

// ───────────── 3. one scene ─────────────
function sceneBrief(plan, lines, segments, i) {
  const s = plan.shots[i], timed = timeScenes(plan.shots, segments)[i], near = (k) => plan.shots[k] && `Scene ${k + 1} "${plan.shots[k].title}": ${plan.shots[k].story} Camera: ${plan.shots[k].plan.camera}`;
  const w = s.words[0];
  return `Film: "${plan.title}". Look: ${plan.look}
${i ? "Before: " + near(i - 1) + "\n" : ""}THIS IS SCENE ${i + 1} of ${lines.length}, "${s.title}".
Narration: "${lines[i]}"
Hero: ${s.plan.hero}
Story: ${s.story}
Change: ${s.plan.change}
Place: ${s.plan.place}
Light: ${s.plan.light}
Camera: ${s.plan.camera}
Sound: ${s.plan.sound}
${plan.shots[i + 1] ? "After: " + near(i + 1) + "\n" : "This is the last scene. The picture holds about two seconds after the voice ends: finish on an image people would keep.\n"}Length about ${(timed.end - timed.start).toFixed(1)} s (d). Cues at about: ${s.cues.map((c) => `at.${c.id} = ${timed.at[c.id].toFixed(2)} on "${c.phrase}"`).join("; ")}. The real recording will shift these, so use the names.
Words on screen: ${w ? `"${s.labels[w.label]}" in the ${w.place} band from at.${w.cue} to the end` : "none"}.`;
}
export const scenePrompt = (plan, lines, segments, i, world) => building() +
`\n\n# The shared props of this film\nThese declarations exist in every scene. Call the builders in setup; do not redeclare or restyle them.\n\`\`\`js\n${world}\n\`\`\`` + TASK +
sceneBrief(plan, lines, segments, i) + `
Direct and build it. Decide movement, light, camera and sound first, then write the code. Land the story's steps on the cues. Give the parts this scene alone needs full detail, a surface to stand on, two or three supporting props out of focus, something near the lens, and dust in the light.
Up to ${SCENE_LIMIT} characters. Return one \`\`\`js block with only the body of scene(at, d, L).`;

export const lookPrompt = (what, brief, code, notes, final) => building() + TASK + `${brief}

You built this and Studio filmed it. The attached picture is your ${what}, in order, with the second in each corner.
Your code:
\`\`\`js
${code}
\`\`\`
${notes ? `The director's notes, which must be answered: ${notes}\n` : ""}Judge it like a director at phone size, by the skill's questions. Cover the words: can a stranger say what it is and what happened? Is anything floating, cut through, hidden, facing the wrong way? Is all of the hero in frame when we meet it, filling a good part of it? Do the pictures show a clear before, move and after? Are the words clear of the hero and of every face? Name the three cheapest-looking things in it.
${final ? "" : "A first build almost always has something worth fixing. "}If nothing needs work, answer KEEP and one sentence. Otherwise fix the most visible problems, keep what works, and return the complete corrected code in one \`\`\`js block.`;

const fenced = (answer) => String(answer).match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/i)?.[1]?.trim();

export function reviewPrompt(plan, lines) {
  return direct() + TASK + `The attached picture is the whole film "${plan.title}" in order, three frames per scene (start, middle, end), each stamped with its film time.
${plan.shots.map((s, i) => `${i + 1}. "${lines[i]}" → ${s.story}`).join("\n")}
Name the scenes that let the film down: the event in the narration cannot be seen, the hero is unreadable, tiny or changes design, the set is empty or dark, two neighbours look the same, words sit on the hero or a face. Up to ${Math.max(2, Math.round(lines.length / 3))}, the worst first, and none if the film holds.
Return JSON only: {"redo":[{"scene":3,"notes":"what is wrong and what to build instead, concretely"}]}`;
}

// ───────────── the finished board ─────────────
export function validateTinyCinema(shots, lines) {
  if (!Array.isArray(shots) || shots.length !== lines.length) throw Error("Use a Tiny Cinema storyboard with one scene per paragraph.");
  if (shots[0].world !== undefined) { const p = readScene(shots[0].world, { limit: WORLD_LIMIT * OVER }); if (p.length) throw Error("Shared props: " + p[0]); }
  shots.forEach((s, i) => {
    const p = readScene(s.draw, { limit: SCENE_LIMIT * OVER });
    if (p.length) throw Error(`Scene ${i + 1}: ${p[0]}`);
    if (!Array.isArray(s.cues) || typeof s.labels !== "object") throw Error(`Scene ${i + 1} is incomplete.`);
    const ids = s.cues.map((c) => c.id);
    if ((s.words ?? []).some((w) => !ids.includes(w.cue) || !s.labels[w.label] || !Object.hasOwn(PLACES, w.place)) || (s.hush !== undefined && !ids.includes(s.hush))) throw Error(`Scene ${i + 1}: its words or its silence name something the scene does not have.`);
    for (const c of s.cues) try { cueOffset(lines[i], c); } catch { throw Error(`Scene ${i + 1}: the narration no longer says "${c.phrase}". Write the storyboard again for the changed text.`); }
  });
  return shots;
}

async function inBatches(items, size, fn) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}
/** The narrator reads the finished script first, so scenes are directed to real word times. The render reuses the recording. */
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
export const tinycinemaPrompt = (params) => planPrompt(params, splitText(params.text, true));

export async function writeTinyCinema(params, task, onStage = () => {}, ask = askClaude, setOf = openSet) {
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

  onStage("Writing the direction sheet");
  const planned = planPrompt(params, lines), planCache = artworkCheckpoint("tinycinema-plan", [planned]);
  let plan = planCache.read()?.plan;
  for (let attempt = 1, feedback = ""; !plan; attempt++) {
    const answer = await say(planned + feedback);
    try { plan = readPlan(answer, lines); planCache.save({ plan }); }
    catch (e) {
      recordCheck(task, "storyboard", attempt >= 3 ? "fail" : "retry", { reason: e.message, attempt });
      if (attempt >= 3) throw e;
      feedback = `\nYour previous answer: ${answer.slice(0, 60000)}\nCorrect these problems and return the complete JSON again: ${e.message}`;
    }
  }

  const set = await setOf(), folder = fs.mkdtempSync(path.join(os.tmpdir(), "tinycinema-"));
  const board = (world, i, draw) => plan.shots.map((s, k) => ({ ...s, draw: k === i ? draw : "", ...(k ? {} : { world }) }));
  /** What is wrong with a piece of code: rules first, then the built scene. "hard" problems may not ship. */
  const test = async (shots, segs, i, code, rules, soft = false) => {
    const broken = readScene(code, rules);
    if (broken.length) return { hard: broken, problems: broken };
    let seen;
    try { seen = await set.inspect(shots, segs, i); } catch (e) { return { hard: [e.message], problems: [e.message] }; }
    const hard = seen.problems.filter((p) => /throws|cover a face|two different pictures|nothing to see/.test(p));
    return { hard, problems: soft ? hard : seen.problems };
  };
  /** Ask for code until it passes, then let the writer look at it. Returns the best code that passed. */
  const produce = async ({ name, first, start, check, picture, brief, looks, notes = "" }) => {
    const missing = { hard: ["Return the code in one ```js block."], problems: ["Return the code in one ```js block."] };
    let passed = start, feedback = "";
    for (let attempt = 1; !passed; attempt++) {
      const answer = await say(first + feedback), code = fenced(answer), result = code ? await check(code) : missing;
      if (!result.problems.length || (attempt >= TRIES && !result.hard.length)) {
        passed = code;
        if (result.problems.length) recordCheck(task, "storyboard", "flag", { reason: `${name}: ${result.problems.join(" ")}` });
        break;
      }
      recordCheck(task, "storyboard", attempt >= TRIES ? "fail" : "retry", { reason: `${name}: ${result.problems.join(" ")}`, attempt });
      if (attempt >= TRIES) throw Error(`${name} could not be built: ${result.hard[0]}`);
      feedback = `\nYour previous code:\n\`\`\`js\n${(code ?? answer).slice(0, 60000)}\n\`\`\`\nStudio built it and found these problems. Fix them and return the complete code again:\n- ${result.problems.join("\n- ")}`;
    }
    for (let look = 1; look <= looks; look++) {
      const prompt = lookPrompt(name, brief, passed, look === 1 ? notes : "", look > 1), shown = await picture(passed, look);
      let better = fenced(await say(prompt, [shown]));
      if (!better) break;
      let result = await check(better);
      if (result.problems.length) {
        better = fenced(await say(prompt + `\nYou answered with this code:\n\`\`\`js\n${better.slice(0, 60000)}\n\`\`\`\nStudio built it and found: ${result.problems.join(" ")}\nReturn the complete code with these fixed.`, [shown])) ?? better;
        result = await check(better);
      }
      if (result.problems.length) { recordCheck(task, "storyboard", "note", { reason: `${name}: kept the earlier build, the revision had problems. ${result.problems[0]}` }); break; }
      passed = better;
    }
    return passed;
  };

  try {
    onStage("Building the film's props");
    const worldAsk = worldPrompt(plan), worldCache = artworkCheckpoint("tinycinema-world", [worldAsk]);
    let world = worldCache.read()?.code;
    if (!world) {
      const segs = estimateSegments(["These are the props of the film, standing side by side, seen once before the scenes are built."]), long = segs[0].end;
      const shots = (code) => [{ title: "Props", story: "", cues: [], labels: {}, words: [], world: code, draw: "return sheet(at, d);" }];
      world = await produce({ name: "prop sheet", first: worldAsk, looks: 2, brief: `The shared props of the film "${plan.title}". Look: ${plan.look}\n${plan.kit.map((k) => `- ${k.call}: ${k.what}`).join("\n")}\nThe code declares these builders and sheet(at, d), which stands them side by side.`,
        check: (code) => test(shots(code), segs, 0, code, { limit: WORLD_LIMIT * OVER, declares: [...plan.kit.map((k) => k.name), "sheet"] }, true),
        picture: (code, look) => set.sheet(path.join(folder, `props-${look}.jpg`), shots(code), segs, 0, [0.03, 0.22, 0.41, 0.6, 0.79, 0.97].map((k) => k * long), 3) });
      worldCache.save({ code: world });
    }
    let done = 0;
    const count = () => onStage(`Directing the scenes · ${done}/${lines.length}`);
    count();
    const buildScene = async (i, start, notes, looks) => {
      const d = segments[i].end - segments[i].start;
      return produce({ name: `scene ${i + 1}`, start, notes, looks, first: scenePrompt(plan, lines, segments, i, world),
        brief: sceneBrief(plan, lines, segments, i) + `\nThe shared props:\n\`\`\`js\n${world}\n\`\`\``,
        check: (code) => test(board(world, i, code), segments, i, code, { limit: SCENE_LIMIT * OVER }),
        picture: (code, look) => set.sheet(path.join(folder, `scene-${i + 1}-${notes ? "redo" : "look"}-${look}.jpg`), board(world, i, code), segments, i, [0, 0.11, 0.22, 0.33, 0.44, 0.55, 0.66, 0.77, 0.88, 0.985].map((k) => k * d), 5) });
    };
    const caches = lines.map((_, i) => artworkCheckpoint("tinycinema-scene", [scenePrompt(plan, lines, segments, i, world)]));
    const draws = await inBatches(lines, PARALLEL, async (_, i) => {
      const kept = caches[i].read()?.code, code = kept ?? (await buildScene(i, undefined, "", 2));
      if (!kept) caches[i].save({ code });
      done++; count();
      return code;
    });

    const film = () => plan.shots.map(({ plan: _, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world, bed: plan.bed }) }));
    // The whole film once, in order: the scenes were built side by side, so this is the first look at how they cut together.
    onStage("Reviewing the whole film");
    const reviewCache = artworkCheckpoint("tinycinema-review", [draws, world]);
    let redo = reviewCache.read()?.redo;
    if (!redo) {
      try {
        const times = segments.flatMap((s) => [0.04, 0.55, 0.95].map((k) => s.start + (s.end - s.start) * k));
        const answer = readBoardJSON(await say(reviewPrompt(plan, lines), [await set.sheet(path.join(folder, "film.jpg"), film(), segments, null, times, 9)]));
        redo = (Array.isArray(answer?.redo) ? answer.redo : []).filter((r) => Number.isInteger(r?.scene) && r.scene >= 1 && r.scene <= lines.length && text(r.notes, 1500)).slice(0, Math.max(2, Math.round(lines.length / 3)));
        reviewCache.save({ redo });
      } catch (e) { throwIfStopped(task); redo = []; recordCheck(task, "storyboard", "flag", { reason: "The film review did not finish: " + e.message }); }
    }
    let again = 0;
    await inBatches(redo, PARALLEL, async ({ scene, notes }) => {
      onStage(`Rebuilding after the film review · ${++again}/${redo.length}`);
      recordCheck(task, "storyboard", "retry", { reason: `Scene ${scene}: ${text(notes, 300)}` });
      try { draws[scene - 1] = await buildScene(scene - 1, draws[scene - 1], text(notes, 1500), 1); caches[scene - 1].save({ code: draws[scene - 1] }); }
      catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: `Scene ${scene} kept its first build: ${e.message}` }); }
    });
    const shots = validateTinyCinema(film(), lines);
    return { shots, title: plan.title, text: lines.join("\n\n"), code: tinycinemaCode(shots), model, cost: priced ? cost : undefined };
  } finally {
    await set.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
