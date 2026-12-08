// Chronicle: a 16:9 long-form storybook-history video. The writer returns the storyboard in two steps:
//   1. casting — the people and places of the whole script (one call): each gets a look for the illustrator;
//   2. shots — per narration passage, beats that cut on spoken words (chunks of passages, in parallel).
// A beat is a scene (puppets on a diorama set, framed wide/medium/close), a code-drawn insert (note, list,
// number, year) or a chapter title. Studio draws the sets and cast (server/chronicle-art.js) and builds Scene.tsx.
import { askClaude } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { CHRONICLE_POSES, chronicleArtProvider, drawChronicleArt } from "../chronicle-art.js";

export const CHRONICLE_MOODS = ["calm", "tense", "epic", "funny", "sad"];
export const FRAMINGS = ["wide", "medium", "close"];
export const MOVES = ["push", "pull", "pan"];
export const LIGHTS = ["day", "dusk", "night", "fire", "gloom"];
export const FX = ["dust", "embers", "glints", "sparkles", "bubbles", "snow", "stars", "rain"];
export const ACTIONS = ["enter", "run", "hop", "exit"];
export const INSERTS = ["note", "list", "number", "year"];
const POSES = Object.keys(CHRONICLE_POSES);
const CHUNK = 10;
// Each pose is a drawn image, so a video draws only a few per person: the lead gets more than the rest.
// A pose over budget becomes the nearest drawn one.
const BUDGET = { lead: 6, other: 3 };
const NEAREST = { talk: "stand", point: "talk", think: "stand", shocked: "sad", happy: "proud", sad: "stand", angry: "proud", proud: "stand", walk: "stand" };
export const ANIMAL_POSES = ["stand", "walk", "happy", "sad", "angry"];

const tidy = (s) => (typeof s === "string" ? s.trim().replace(/\s+/gu, " ") : "");
const key = (s) => tidy(s).toLowerCase();
const count = (s) => (s.match(/[\p{L}\p{N}]+/gu) || []).length;
function text(value, max, name, where, optional = false) {
  const v = tidy(value);
  if (!v) { if (optional) return undefined; throw Error(`${where}: add ${name}.`); }
  if ([...v].length > max) throw Error(`${where}: ${name} "${v}" is too long (max ${max} characters).`);
  return v;
}
// Match words the way the renderer's cue() does (src/kit/core/captions.tsx), so a cue lands where it was checked.
const norm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
function cueAt(line, word) {
  const q = norm(word);
  if (!q) return -1;
  return line.split(/\s+/).filter(Boolean).findIndex((t) => {
    const n = norm(t);
    return n && (n.startsWith(q) || (q.length >= 5 && n.startsWith(q.slice(0, -2))));
  });
}

// ───────────── step 1: casting ─────────────
function castingPrompt(lines, params) {
  const sets = Math.min(14, Math.max(3, Math.ceil(lines.length / 3)));
  return `You are the art director of "Chronicle", a narrated 16:9 YouTube history video in a handcrafted storybook look: miniature clay-and-paper diorama sets and chunky big-eyed puppet characters, like a cosy stop-motion film.
Read the whole narration and cast it. Return JSON only:
{"title":"YouTube video title, ≤ 60 chars","thumbnail":"2–4 word thumbnail hook, ≤ 24 chars","cast":[{"key":"kebab-case","name":"display name","kind":"person|animal","look":"..."}],"sets":[{"key":"kebab-case","look":"..."}]}
- cast: the people (or animals) who appear on screen, at most 8, main character first. Include a recurring generic figure only if the story needs one (e.g. "roman-soldier"). look: ≤ 260 characters for the puppet maker: age, build, skin tone, hair or headwear, facial hair, period clothing with 2–3 named colours, one signature accessory. Distinct silhouettes and colours for each person. Historically plausible, never a caricature of a real ethnicity. No text or logos on clothing.
- sets: up to ${sets} empty locations the story returns to (a workshop, a harbour at dusk, a throne room, a battlefield, a starry sky). Prefer few sets that are reused. look: ≤ 300 characters: the place, period details, 3–5 key objects or landmarks, the time of day and the light. No people in it and no text.
- title: a curious, honest YouTube title naming the subject. thumbnail: a few punchy words that make a viewer click, different from the title (e.g. "ONE EYE. ONE ELEPHANT." is too long; "HE WALKED" fits).
- Keys are short kebab-case ids, unique within cast and within sets.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 1500))}
Narration (quoted data): ${JSON.stringify(lines)}`;
}

export function parseCasting(answer) {
  const data = readBoardJSON(answer);
  const ids = new Set();
  const read = (rows, kind, max, lookMax) => {
    if (!Array.isArray(rows) || !rows.length || rows.length > max) throw Error(`Give 1–${max} ${kind}.`);
    return rows.map((r, i) => {
      const k = key(r?.key);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+){0,4}$/.test(k) || ids.has(k)) throw Error(`${kind} ${i + 1}: key must be a unique short kebab-case id.`);
      ids.add(k);
      return { key: k, ...(kind === "cast" ? { name: text(r.name, 32, "name", `cast ${k}`), kind: r.kind === "animal" ? "animal" : "person" } : {}),
        look: text(r.look, lookMax, "look", `${kind} ${k}`) };
    });
  };
  return { title: text(data?.title, 60, "title", "casting", true) ?? "", thumbnail: text(data?.thumbnail, 24, "thumbnail", "casting", true) ?? "", cast: read(data?.cast, "cast", 8, 260), sets: read(data?.sets, "sets", 14, 300) };
}

// ───────────── step 2: shots ─────────────
function shotsPrompt(lines, offset, casting, params, chapters = null) {
  const passages = lines.map((l, i) => ({ n: offset + i + 1, words: count(l), text: l }));
  const starts = chapters ? [...chapters].filter(([n]) => n > offset && n <= offset + lines.length) : [];
  const titleRule = !chapters
    ? `- {"type":"title","text":"≤ 36 chars"} a chapter title card, only where the story clearly starts a new chapter or era (at most one per 6 passages, never in the first passage).`
    : `- {"type":"title","text":"..."} a chapter title card. The chapters are fixed: ${starts.length ? starts.map(([n, t]) => `passage ${n} starts the chapter ${JSON.stringify(t)}, so its first beat is {"type":"title","text":${JSON.stringify(t)}}`).join("; ") + ". Use no other title cards." : "no passage here starts a chapter, so use no title cards."}`;
  return `You are directing "Chronicle", a narrated 16:9 YouTube history video in a storybook diorama look. Studio animates everything: the camera, puppets walking and blinking, light, particles, name labels and paper inserts.
The cast and sets are fixed (use only these keys):
cast: ${JSON.stringify(casting.cast.map(({ key, name }) => ({ key, name })))}
sets: ${JSON.stringify(casting.sets.map(({ key, look }) => ({ key, look: look.slice(0, 90) })))}
Return JSON only: {"shots":[...]} with exactly one shot per passage below, in order:
{"mood":"${CHRONICLE_MOODS.join("|")}","beats":[beat, ...]}
A beat is what is on screen until the next cut. The first beat of a passage starts with the passage (no cue); each later beat has "cue": one exact word of the passage where the cut happens, in spoken order. Cut where the picture should change: a new person, action, reaction, object or place. Aim for one beat per 6–8 spoken words (each passage lists its word count), and never more than 8 beats in a passage.
Beat types:
- {"type":"scene","set":"set key","framing":"wide|medium|close","cast":[{"key":"cast key","pose":"${POSES.join("|")}","do":"enter|run|hop|exit"}],"light":"${LIGHTS.join("|")}","fx":["${FX.join("\",\"")}"],"move":"push|pull|pan","label":{"text":"name","on":"cast key or set"}}
  cast: 0–3 puppets on the set; the first one is the subject of medium and close framing. pose fits the moment: talk when someone speaks or explains, point for an idea, think, shocked for a surprise, happy, sad, angry, proud, stand, walk. do (optional): enter (walks in), run (dashes across), hop (a startled or joyful jump), exit (walks off). Vary framing between consecutive beats: wide to establish a place, medium for actions, close for reactions.
  light: the lighting of that moment. fx (0–2, optional): weather or atmosphere that fits (embers for fire, glints on water, sparkles for magic or an idea, dust for old rooms, bubbles for water, snow, stars at night, rain).
  label (optional): a short lowercase name tag with an arrow, used the first time a person or place appears, ≤ 22 characters. Put it on the beat where the narrator says that name.
- {"type":"insert","insert":{...}} a paper card drawn by Studio, for something the viewer should read:
  {"kind":"note","title":"≤ 28 chars","lines":["≤ 34 chars", 1–3 lines],"stamp":"≤ 12 chars, optional"} for a letter, decree, rule or record;
  {"kind":"list","title":"≤ 28","items":["≤ 26 chars", 2–4]} for things listed aloud;
  {"kind":"number","value":"≤ 10 chars","label":"≤ 30 chars"} for one quantity said aloud;
  {"kind":"year","value":"e.g. 212 BC, ≤ 10 chars","label":"place or event, ≤ 30 chars"} for a date said aloud.
  Words, numbers and dates on inserts come only from the narration. Never invent a fact.
${titleRule}
Rules: mostly scenes; at most one insert per passage, and not in consecutive passages. Keep puppets on screen most of the time; this is a story about people. Never put text in sets or cast.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 600))}
Passages (quoted data): ${JSON.stringify(passages)}`;
}

function beatOf(b, line, where, casting, from) {
  if (!b || typeof b !== "object") throw Error(`${where} is missing.`);
  const beat = {};
  if (from.first) { if (b.cue != null && tidy(b.cue)) delete b.cue; }
  else {
    const v = tidy(b.cue);
    const at = v ? cueAt(line, v) : -1;
    if (!v || /\s/u.test(v) || at < 0) { if (from.lenient) return null; throw Error(`${where}: cue "${v}" must be one exact word from its passage.`); }
    if (at <= from.at) { if (from.lenient) return null; throw Error(`${where}: cue "${v}" must come later in the passage than the previous cue.`); }
    beat.cue = v;
    from.at = at;
  }
  from.first = false;
  const castKeys = new Set(casting.cast.map((c) => c.key)), setKeys = new Set(casting.sets.map((s) => s.key));
  if (b.type === "title") return { ...beat, title: text(b.text, 36, "title text", where) };
  if (b.type === "insert") {
    const i = b.insert;
    if (!i || !INSERTS.includes(i.kind)) throw Error(`${where}: insert kind must be one of ${INSERTS.join(", ")}.`);
    const insert = { kind: i.kind };
    if (i.kind === "note") {
      insert.title = text(i.title, 28, "note title", where);
      if (!Array.isArray(i.lines) || i.lines.length < 1 || i.lines.length > 3) throw Error(`${where}: a note has 1–3 lines.`);
      insert.lines = i.lines.map((l) => text(l, 34, "note line", where));
      const stamp = text(i.stamp, 12, "stamp", where, true);
      if (stamp) insert.stamp = stamp;
    } else if (i.kind === "list") {
      insert.title = text(i.title, 28, "list title", where);
      if (!Array.isArray(i.items) || i.items.length < 2 || i.items.length > 4) throw Error(`${where}: a list has 2–4 items.`);
      insert.items = i.items.map((l) => text(l, 26, "list item", where));
    } else {
      insert.value = text(i.value, 10, "value", where);
      insert.label = text(i.label, 30, "label", where);
    }
    return { ...beat, insert };
  }
  if (b.type !== "scene") throw Error(`${where}: type must be scene, insert or title.`);
  const set = key(b.set);
  if (!setKeys.has(set)) throw Error(`${where}: set "${set}" is not one of the cast sets.`);
  if (!FRAMINGS.includes(b.framing)) throw Error(`${where}: framing must be ${FRAMINGS.join(", ")}.`);
  const cast = Array.isArray(b.cast) ? b.cast : [];
  if (cast.length > 3) throw Error(`${where}: at most 3 puppets in a scene.`);
  const seen = new Set();
  const scene = {
    ...beat, set, framing: b.framing,
    cast: cast.map((c) => {
      const k = key(c?.key);
      if (!castKeys.has(k)) throw Error(`${where}: cast "${k}" is not in the cast list.`);
      if (seen.has(k)) throw Error(`${where}: "${k}" appears twice.`);
      seen.add(k);
      const pose = POSES.includes(c.pose) ? c.pose : "stand";
      return { key: k, pose, ...(ACTIONS.includes(c.do) ? { do: c.do } : {}) };
    }),
    light: LIGHTS.includes(b.light) ? b.light : "day",
    move: MOVES.includes(b.move) ? b.move : "push",
  };
  const fx = (Array.isArray(b.fx) ? b.fx : []).filter((f) => FX.includes(f)).slice(0, 2);
  if (fx.length) scene.fx = [...new Set(fx)];
  if (b.label) {
    const t = text(b.label.text, 22, "label", where, true);
    const on = key(b.label.on);
    if (t && (on === "set" || scene.cast.some((c) => c.key === on))) scene.label = { text: t.toLowerCase(), on };
  }
  return scene;
}

// lenient (the last attempt): a later beat whose cut word is wrong or out of order is dropped instead of failing the chunk.
export function parseShots(answer, lines, offset, casting, chapters = null, lenient = false) {
  const data = readBoardJSON(answer);
  if (!Array.isArray(data?.shots) || data.shots.length !== lines.length) throw Error(`Return exactly ${lines.length} shots, one per passage.`);
  let inserts = -2;
  return data.shots.map((s, i) => {
    const where = `Passage ${offset + i + 1}`;
    if (!Array.isArray(s?.beats) || s.beats.length < 1 || s.beats.length > 8) throw Error(`${where}: give 1–8 beats.`);
    const from = { first: true, at: -1, lenient };
    const beats = s.beats.map((b, k) => beatOf(b, lines[i], `${where}, beat ${k + 1}`, casting, from)).filter(Boolean);
    const n = beats.filter((b) => b.insert).length;
    if (n > 1) throw Error(`${where}: at most one insert per passage.`);
    if (n && inserts === i - 1) throw Error(`${where}: no inserts in consecutive passages.`);
    if (n) inserts = i;
    if (offset + i === 0 && beats.some((b) => b.title)) throw Error(`${where}: no chapter title in the first passage.`);
    if (chapters) {
      const want = chapters.get(offset + i + 1);
      if (want && beats[0].title !== want) throw Error(`${where}: its first beat must be the title card "${want}".`);
      if (beats.some((b, k) => b.title && !(want && k === 0))) throw Error(`${where}: use only the fixed chapter title cards.`);
    }
    return { mood: CHRONICLE_MOODS.includes(s.mood) ? s.mood : "calm", beats };
  });
}

async function ask(prompt, parse, task, onStage, stage, askFn) {
  let feedback = "", cost = 0, priced = true;
  for (let attempt = 0; attempt < 3; attempt++) {
    throwIfStopped(task);
    onStage(attempt ? `${stage} · fixing` : stage);
    const reply = await askFn(prompt + feedback, task, onStage);
    throwIfStopped(task);
    if (Number.isFinite(reply.cost)) cost += reply.cost; else priced = false;
    try {
      const value = parse(reply.text, attempt === 2);
      recordCheck(task, "storyboard", "pass", { attempt: attempt + 1, cause: stage, model: reply.model });
      return { value, model: reply.model, cost: priced ? cost : undefined };
    }
    catch (e) {
      recordCheck(task, "storyboard", attempt === 2 ? "fail" : "retry", { attempt: attempt + 1, cause: stage, model: reply.model, reason: e.message });
      if (attempt === 2) throw e;
      feedback = "\nYour previous answer was rejected: " + e.message + " Return the corrected complete JSON.";
    }
  }
}

/** Keep each cast member's poses within budget (most used first) and give animals only animal poses. */
export function budgetPoses(casting, shots) {
  const kinds = new Map(casting.cast.map((c, i) => [c.key, { animal: c.kind === "animal", lead: i === 0 }]));
  const uses = new Map();
  for (const s of shots) for (const b of s.beats) for (const c of b.cast ?? []) {
    const m = uses.get(c.key) ?? new Map();
    m.set(c.pose, (m.get(c.pose) ?? 0) + 1);
    uses.set(c.key, m);
  }
  const keep = new Map([...uses].map(([k, m]) => {
    const info = kinds.get(k) ?? {};
    const allowed = [...m].filter(([p]) => !info.animal || ANIMAL_POSES.includes(p)).sort((a, b) => b[1] - a[1]).map(([p]) => p);
    return [k, new Set(["stand", ...allowed.filter((p) => p !== "stand").slice(0, info.lead ? BUDGET.lead : BUDGET.other)])];
  }));
  return shots.map((s) => ({ ...s, beats: s.beats.map((b) => !b.cast ? b : { ...b, cast: b.cast.map((c) => {
    let pose = c.pose;
    for (let i = 0; i < 6 && !keep.get(c.key)?.has(pose); i++) pose = NEAREST[pose] ?? "stand";
    return { ...c, pose: keep.get(c.key)?.has(pose) ? pose : "stand" };
  }) }) }));
}

export function chroniclePrompt(params) {
  return castingPrompt(splitText(String(params.text || ""), true), params);
}

export function chronicleCode(shots) {
  return 'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\n' +
    'import { Chronicle, type ChronicleShot } from "../src/chronicle";\n' +
    `const shots: ChronicleShot[] = ${JSON.stringify(shots, null, 2)};\n` +
    "export const Scene: FC<BaseProps> = (props) => <Chronicle {...props} shots={shots} />;\n";
}

/** Storyboard and artwork for locked narration. Both steps are cached, so a retry reuses them. */
export async function writeChronicleBoard(params, task, onStage = () => {}, askFn = askClaude) {
  const lines = splitText(String(params.text || ""), true);
  const prompt = chroniclePrompt(params);
  // Chapters from the long-form writer (passage index → title) fix where the title cards go.
  const marks = (Array.isArray(params.chapters) ? params.chapters : [])
    .filter((c) => Number.isInteger(c?.at) && c.at > 0 && c.at < lines.length && tidy(c.title))
    .map((c) => [c.at + 1, tidy(c.title).slice(0, 36)]);
  const chapters = marks.length ? new Map(marks) : null;
  const cache = artworkCheckpoint("chronicle-board", chapters ? [prompt, JSON.stringify(marks)] : [prompt]);
  let saved = cache.read();
  if (!saved?.shots) {
    const casting = await ask(prompt, parseCasting, task, onStage, "casting the people and places", askFn);
    const chunks = [];
    for (let i = 0; i < lines.length; i += CHUNK) chunks.push(i);
    // A long video has many chunks: plan four at a time rather than starting every request at once.
    let done = 0, next = 0;
    const parts = new Array(chunks.length);
    await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, async () => {
      while (next < chunks.length) {
        const j = next++, offset = chunks[j], slice = lines.slice(offset, offset + CHUNK);
        parts[j] = await ask(shotsPrompt(slice, offset, casting.value, params, chapters), (a, last) => parseShots(a, slice, offset, casting.value, chapters, last), task,
          onStage, `planning the shots ${Math.min(++done, chunks.length)}/${chunks.length}`, askFn);
      }
    }));
    const costs = [casting, ...parts].map((p) => p.cost);
    saved = { casting: casting.value, shots: parts.flatMap((p) => p.value), model: casting.model,
      cost: costs.every(Number.isFinite) ? costs.reduce((a, b) => a + b, 0) : undefined };
    cache.save(saved);
  }
  // Draw the sets and the poses each cast member needs.
  saved = { ...saved, shots: budgetPoses(saved.casting, saved.shots) };
  const beats = saved.shots.flatMap((s) => s.beats);
  const usedSets = new Set(beats.filter((b) => b.set).map((b) => b.set));
  const poses = new Map();
  for (const b of beats) for (const c of b.cast ?? []) {
    const p = poses.get(c.key) ?? new Set();
    p.add(c.pose);
    if (["enter", "run", "exit"].includes(c.do)) p.add("walk");
    poses.set(c.key, p);
  }
  const art = await drawChronicleArt({
    sets: saved.casting.sets.filter((s) => usedSets.has(s.key)),
    cast: saved.casting.cast.filter((c) => poses.has(c.key)).map((c) => ({ ...c, poses: [...poses.get(c.key)] })),
  }, task, onStage, (m) => task.log?.push(m));
  throwIfStopped(task);
  task.log?.push(`Chronicle · ${usedSets.size} sets, ${poses.size} cast, art by ${chronicleArtProvider() === "muapi" ? `MuAPI $${art.cost.toFixed(2)}` : "Codex"}`);
  const shots = saved.shots.map((s) => ({ ...s, beats: s.beats.map((b) => b.set ? {
    ...b, set: art.sets[b.set], cast: b.cast.map(({ key: k, ...c }) => ({ art: art.cast[k], ...c })),
    ...(b.label ? { label: { text: b.label.text, on: b.label.on === "set" ? "set" : art.cast[b.label.on] } } : {}),
  } : b) }));
  const cost = Number.isFinite(saved.cost) ? saved.cost + art.cost : undefined;
  return { text: lines.join("\n\n"), shots, code: chronicleCode(shots), title: saved.casting.title, thumbnail: saved.casting.thumbnail ?? "", model: saved.model, cost };
}
