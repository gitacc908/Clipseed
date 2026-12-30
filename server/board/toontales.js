import { toonEdit } from "../toontales-edit.js";
// Toon Tales storyboards (style id toontales). Story first, then the recording, then staging to the real word times.
// Claude casts the film and stages each scene as data; Studio plays the scenes, measures what can be seen, moves the camera
// itself where that is enough, and shows the writer its own frames.
import { planLife, synopsis } from "../lifearc/continuity.js";
import { lifeRecording } from "../lifearc/timing.js";
import { directionNote, lifeGuide, visualDirection } from "../lifearc/guides.js";
import { commission, tailor, installedActions, checkSuspension, lifePlan, lifeView, lifeEffects, poseKeys, validateLife } from "../lifearc/design.js";
import { voiceApi } from "../voiceapi.js";
import { ensureTiming } from "../voicetiming.js";
import { lumeanText } from "../lumean.js";
import { stripMarks } from "../bilingual.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LEAD, ROOT, VOICE_UPLOADS } from "../config.js";
import { askClaude, getModelChoice } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { recordedSegments, splitText } from "../pipeline/segments.js";
import { requestedVoiceMode } from "../voiceapi.js";
import { styleTemplate } from "../style-voices.js";
import { alignParagraphs, readTimingWords } from "../voicefile.js";
import { audioDuration } from "../proc.js";
import { readBoardJSON } from "./artwork-repair.js";
import { estimateSegments, readDrawing } from "../kutzergast-stage.js";
import { openToonStage } from "../toontales-stage.js";
import { castVoices, toonVoiceFile } from "../toontales-voice.js";
import { findCue } from "../../shared/ifyou.ts";
import { cueOffset } from "../../shared/whatif.ts";
import { PLACES, spotsOf } from "../../shared/toontales-places.ts";
import * as K from "../../shared/toontales.ts";

const { HOLD, quotes, scenesOf, timeToon } = K, TASK = "\n\n---\n\n# ЗАДАНИЕ ОТ СТУДИИ\n\n", PARALLEL = 4, TRIES = 4, CODE_LIMIT = 5000;
const guide = (name) => fs.readFileSync(path.join(ROOT, "prompts", "toontales", name + ".md"), "utf8").trim();
export const toonStory = () => guide("story"), toonStoryEdit = () => guide("story-edit");
export const toontalesCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { ToonTales, type ToonShot } from "../src/toontales";
const shots: ToonShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <ToonTales {...props} shots={shots} />;
`;
const fill = (text, values) => text.replace(/\{\{([A-Z]+)\}\}/g, (_, k) => (Array.isArray(values[k]) ? values[k].join(", ") : values[k] ?? K[k]?.join?.(", ") ?? ""));
const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const num = (v, a, b) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(b, Math.max(a, Number(v))) : undefined);
const one = (list, v) => (list.includes(v) ? v : undefined), colour = (v) => (/^#[0-9a-f]{6}$/i.test(String(v ?? "")) ? String(v).toLowerCase() : undefined);
const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
const ID = /^[a-z][a-z0-9_]{0,23}$/;
const note = (params) => { const n = [params.idea, params.plot].filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 3000); return n ? "\nThe author's direction: " + JSON.stringify(n) : ""; };

// ───────────── 1. cast, sets, props, and what happens where ─────────────
export const filmPrompt = (params, lines) => fill(params.theme === "lifearc" ? lifeGuide("film") : guide("film"), { MAXSETS: String(Math.max(2, Math.min(params.theme === "lifearc" && lines.length > 32 ? 12 : 9, Math.ceil(lines.length / 3)))), PIECES: K.PIECE_NAMES, ITEMS: K.ITEM_NAMES,
  PLACES: Object.entries(PLACES).map(([n, p]) => `- ${n}: ${p.about}. Spots: ${spotsOf(p).join(", ")}`).join("\n") }) + TASK +
`Prepare this film: ${lines.length} paragraphs. Read all of it first. Return JSON only:
{"title":"2–5 words","motif":"the running object and phrase, and what they mean at the start and at the end","cast":{"nora":{"species":"person","age":9,"gender":"female","skin":"#…","hair":{"style":"braids","color":"#…"},"top":{"kind":"sweater","color":"#…"},"bottom":{"color":"#…","skirt":true},"extras":["glasses"],"voice":{…}}},"sets":{"shop":{"kit":"shop"${params.theme === "lifearc" ? ', "scenery":"description"' : ""},"colors":{"wall":"#…"},"sign":"…","goods":"clocks"}},"props":{"watch":{"kit":"watch"${params.theme === "lifearc" ? ', "model":"design and movement"' : ""},"color":"#…"}},"paragraphs":[{"says":["nora"],"set":"shop","time":"day","pause":0.5,"score":"playful","beat":"…"}]}${note(params)}${params.theme === "lifearc" ? directionNote(params.lifeDirection) : ""}
Narration (data):
${lines.map((l, i) => `${i + 1}. ${l}${quotes(l).length ? `   [${quotes(l).length} quoted: ${quotes(l).map((q) => JSON.stringify(q)).join(", ")}]` : ""}`).join("\n")}`;

function readCode(p, name, issues) {
  if (typeof p.code !== "string") return undefined; const bad = readDrawing(p.code, { limit: CODE_LIMIT }); if (bad.length) { issues.push(`Prop "${name}": ${bad.slice(0, 3).join(" ")}`); return undefined; } return p.code;
}
/** → { film, sheet }: the film's cast, sets and props, and one plan line per paragraph. */
export function readFilm(answer, lines, life = false) {
  const d = typeof answer === "string" ? readBoardJSON(answer) : answer, issues = [], cast = {}, sets = {}, props = {};
  for (const [id, c] of Object.entries(d?.cast ?? {})) {
    if (!ID.test(id) || Object.hasOwn(Object.prototype, id)) { issues.push(`The cast id "${id}" must be a short lowercase word.`); continue; }
    const hair = c.hair && one(K.HAIR, c.hair.style), v = c.voice;
    cast[id] = tidy({ species: one([...K.SPECIES, ...K.PETS], c.species) ?? "person", age: num(c.age, 3, 100) ?? 30, gender: one(["male", "female"], c.gender), height: num(c.height, 0.8, 1.2), build: num(c.build, 0.8, 1.5), skin: colour(c.skin), hair: hair && { style: hair, color: colour(c.hair.color) ?? "#3a2a20" }, hat: one(K.HATS, c.hat), hatColor: colour(c.hatColor),
      top: { kind: one(K.TOPS, c.top?.kind) ?? "shirt", ...tidy({ color: colour(c.top?.color), accent: colour(c.top?.accent) }) }, bottom: tidy({ color: colour(c.bottom?.color), skirt: c.bottom?.skirt === true || undefined }), shoes: colour(c.shoes), extras: (Array.isArray(c.extras) ? c.extras : []).filter((e) => K.EXTRAS.includes(e)).slice(0, 4), scarfColor: colour(c.scarfColor),
      voice: v && { gender: one(["male", "female"], v.gender) ?? "male", age: one(["child", "young", "middle_aged", "old"], v.age) ?? "middle_aged", feel: text(v.feel, 160), search: (Array.isArray(v.search) ? v.search : [v.search]).map((s) => text(s, 30)).filter(Boolean).slice(0, 2) } });
  }
  for (const [id, s] of Object.entries(d?.sets ?? {})) {
    if (!ID.test(id) || Object.hasOwn(Object.prototype, id)) { issues.push(`The set id "${id}" must be a short lowercase word.`); continue; } if (!Object.hasOwn(PLACES, s?.kit)) { issues.push(`Set "${id}": kit must be one of ${Object.keys(PLACES).join(", ")}.`); continue; }
    sets[id] = tidy({ kit: s.kit, colors: tidy({ wall: colour(s.colors?.wall), floor: colour(s.colors?.floor), door: colour(s.colors?.door) }), sign: text(s.sign, 16), goods: one(K.GOODS, s.goods), remove: (Array.isArray(s.remove) ? s.remove : []).filter((r) => typeof r === "string").slice(0, life ? 32 : 8),
      add: (Array.isArray(s.add) ? s.add : []).filter((a) => K.PIECE_NAMES.includes(a?.piece)).slice(0, 5).map((a) => tidy({ piece: a.piece, id: ID.test(a.id) && !Object.hasOwn(Object.prototype, a.id) ? a.id : a.piece, x: num(a.x, -4, 4) ?? 2, z: num(a.z, -2.8, 2) ?? -2, turn: num(a.turn, -6.3, 6.3), color: colour(a.color), text: text(a.text, 16) })) });
  }
  let built = 0;
  for (const [id, p] of Object.entries(d?.props ?? {})) {
    if (!ID.test(id) || Object.hasOwn(Object.prototype, id)) { issues.push(`The prop id "${id}" must be a short lowercase word.`); continue; } const code = readCode(p, id, issues);
    if (!code && !K.ITEM_NAMES.includes(p?.kit)) { if (typeof p?.code !== "string") issues.push(`Prop "${id}": there is no kit "${p?.kit}". Use a name from the list or build it with code.`); continue; } if (code && ++built > 4) { issues.push("Build at most three props in code."); continue; }
    props[id] = tidy({ kit: code ? undefined : p.kit, color: colour(p.color), scale: num(p.scale, 0.5, 2.2), text: text(p.text, 16), code, size: code && (num(p.size, 0.1, 1) ?? 0.3), held: code && (one(["cup", "stick", "flat", "big"], p.held) ?? "cup") });
  }
  if (!Object.keys(cast).length) issues.push("Give the film a cast."); for (const id of Object.keys(props)) if (cast[id] || sets[id]) issues.push(`"${id}" names two things. Use different ids.`);
  const rows = Array.isArray(d?.paragraphs) ? d.paragraphs : []; if (rows.length !== lines.length) issues.push(`Return exactly ${lines.length} paragraphs, one per paragraph of the narration.`);
  const sheet = lines.map((l, i) => {
    const r = rows[i] ?? {}, want = quotes(l), says = (Array.isArray(r.says) ? r.says : []).map(String), n = `Paragraph ${i + 1}: `; if (rows[i] && says.length !== want.length) issues.push(n + `it has ${want.length} quoted passage(s), so says needs ${want.length} id(s): ${want.map((q) => JSON.stringify(q)).join(", ")}`);
    for (const w of says) if (w !== "narrator" && !Object.hasOwn(cast, w)) issues.push(n + `"${w}" speaks but is not in the cast.`); else if (w !== "narrator" && !cast[w].voice) issues.push(`"${w}" speaks, so give them a voice.`); if (rows[i] && !Object.hasOwn(sets, r.set)) issues.push(n + `there is no set "${r.set}".`); if (rows[i] && !text(r.beat, 700)) issues.push(n + "write the beat.");
    return tidy({ says, set: r.set, time: one(K.TIMES, r.time) ?? "day", weather: one(K.WEATHER, r.weather), look: one(K.LOOKS, r.look), pause: num(r.pause, 0, 2.4) || undefined, score: one(K.SCORES, r.score), beat: text(r.beat, 700) });
  }).map((s, i) => ({ ...s, says: s.says ?? [], ...(i ? {} : { score: s.score ?? "playful" }) }));
  if (issues.length) throw Error([...new Set(issues)].slice(0, 14).join("\n")); const plan = { film: { title: text(d.title, 80) || "Toon Tale", motif: text(d.motif, 500), cast, sets, props }, sheet };
  return life ? lifePlan(plan, d) : plan;
}

// ───────────── 2. staging one scene ─────────────
const stagingGuide = ({film}) => fill(guide("staging").replace("a Toon Tales film", film.life ? "a Life Arc film" : "a Toon Tales film"), { ACTIONS: Object.entries(K.ACTIONS).map(([n, d]) => `${n} (${d})`).join("; ") }) + (film.life ? "\n\n" + lifeGuide("staging") + directionNote(film.lifeDirection, "the staging and camera") : "");
const person = (id, c) => `${id}: ${c.ink?.identity ?? c.species}, ${c.age}, ${[c.hair?.style && c.hair.style + " hair", c.hat, c.top?.kind, ...(c.extras ?? [])].filter(Boolean).join(", ")}`;
function brief(ctx, scene) {
  const { film, sheet, lines, segments, duration, maps } = ctx, set = sheet[scene[0]].set, map = maps[set], timed = timeToon(sheet.map((s) => ({ ...s, cues: [], acts: [], views: [], title: "", story: "" })), segments, duration), spots = Object.entries(map.spots).filter(([, s]) => Math.abs(s.x) < 7.6);
  return `Film: "${film.title}". ${film.motif}
Cast: ${Object.entries(film.cast).map(([id, c]) => person(id, c)).join(" | ")}
Props: ${Object.entries(film.props).map(([id, p]) => `${id} (${p.model ? "commissioned model: " + p.model + (p.joints ? " Controls " + Object.entries(p.joints).map(([id, j]) => id + "=" + j.channel).join(" ") : "") : p.kit ?? "built for this film"})`).join(", ") || "none"}
The whole story, one beat a paragraph: ${synopsis(sheet, lines, film.life ? scene : [0, lines.length])}

THIS SCENE: paragraphs ${scene.map((i) => i + 1).join(", ")}, set "${set}" (${PLACES[film.sets[set].kit].about}), ${sheet[scene[0]].time}${sheet[scene[0]].look ? `, ${sheet[scene[0]].look}` : ""}.
${film.sets[set].install?.length ? "Installed in this set, also spots: " + JSON.stringify(film.sets[set].install) + "\n" : ""}Spots (x left −, right +; z toward the camera +): ${spots.map(([n, s]) => `${n} (${s.x}, ${s.z}${s.seats ? `, ${s.seats} seat${s.seats > 1 ? "s" : ""}` : ""}${s.bed ? ", bed" : ""})`).join("; ")}
Surfaces for props: ${map.tops.join(", ") || "only the floor"}. Can be opened or used: ${map.uses.join(", ") || "nothing"}.
${scene.map((i) => { const t = timed[i], words = segments[i].words ?? [], said = quotes(lines[i]); return `Paragraph ${i + 1}, ${(t.end - t.start).toFixed(1)} s: "${lines[i]}"
  What we see: ${sheet[i].beat}${said.length ? `\n  Speaking: ${said.map((q, k) => `${sheet[i].says[k]} says "${q}"`).join("; ")}` : ""}
  Words at seconds: ${words.map((w) => `${w.w} ${(w.start - t.start).toFixed(1)}`).join(" · ")}`; }).join("\n")}`;
}
export const stagingPrompt = (ctx, scene) => stagingGuide(ctx) + TASK + brief(ctx, scene) + `\nStage it: ${scene.length} shot${scene.length > 1 ? "s" : ""}. JSON only.`;

const clean = (s) => String(s ?? "").toLowerCase().replace(/^(the|a|next to|beside|near|at|in front of|by|to|on|into|onto|toward|towards)\s+/g, "").replace(/^the\s+/, "").trim();
/** Shots of one scene from the writer's answer. issues must be fixed; wishes are fixed when there is another try anyway. */
export function readStaging(answer, ctx, scene, current) {
  let d = typeof answer === "string" ? readBoardJSON(answer) : answer;
  // a correction names only the paragraphs it changes
  if (current && d?.shots && !Array.isArray(d.shots) && typeof d.shots === "object") { const odd = Object.keys(d.shots).filter((n) => !scene.includes(Number(n) - 1)); if (odd.length || !Object.keys(d.shots).length) throw Error(`Name the changed paragraphs by their numbers: ${scene.map((i) => i + 1).join(", ")}.`); d = { shots: scene.map((i, k) => d.shots[String(i + 1)] ?? current[k]) }; }
  const { film, sheet, lines, segments, duration } = ctx, issues = [], wishes = [], raw = Array.isArray(d) ? d : d?.shots; if (!Array.isArray(raw) || raw.length !== scene.length) throw Error(`Return exactly ${scene.length} shots.`);
  const map = ctx.maps[sheet[scene[0]].set], names = Object.keys(map.spots), known = (v) => { const n = clean(v), u = n.replace(/\s+/g, "_"); return film.cast[n] || film.props[n] || /^(floor|ground|front|camera)$/.test(n) || names.includes(n) || names.includes(u) || names.some((q) => q.includes(u) || (u.length > 3 && u.includes(q))) || /^behind /.test(n) && names.some((q) => n.includes(q)); };
  const place = (v, n) => { const t = text(v, 60); if (!t) return undefined; if (known(t)) return t; issues.push(`${n}"${t}" is not a spot of this set, a person or a prop. Spots: ${names.join(", ")}.`); return undefined; };
  const shots = scene.map((i, k) => {
    const r = raw[k] ?? {}, line = lines[i], n = `Shot ${k + 1} (paragraph ${i + 1}): `, cues = [], ids = new Set(["start", "end"]); let after = -1;
    for (const c of Array.isArray(r.cues) ? r.cues.slice(0, 14) : []) { const id = String(c?.id ?? "").toLowerCase().replace(/[^a-z0-9_]/g, ""); if (!id || ids.has(id)) { if (!id || !["start", "end"].includes(id)) issues.push(n + `the cue id "${c?.id}" must be a single word used once.`); continue; } let f; try { f = findCue(line, String(c.phrase ?? ""), after); after = f.offset; } catch { try { f = findCue(line, String(c.phrase ?? ""), -1); } catch { issues.push(n + `the cue "${c.phrase}" is not in the paragraph. Copy the words exactly: "${line}"`); continue; } } ids.add(id); cues.push({ id, ...f.cue }); }
    const on = (v, what) => { const id = String(v ?? "start").toLowerCase().replace(/[^a-z0-9_]/g, ""); if (ids.has(id)) return id; issues.push(n + `${what} starts on "${v}", which is not a cue of this shot.`); return "start"; }, who = (v, what) => { if (film.cast[v]) return v; issues.push(n + `${what} names "${v}", who is not in the cast.`); };
    const cast = (Array.isArray(r.cast) ? r.cast : []).filter((c) => who(c?.who, "cast")).map((c) => tidy({ who: c.who, at: place(c.at, n) ?? "center", face: c.face ? place(c.face, n) : undefined, mood: one(K.MOODS, c.mood), holds: film.props[c.holds] ? c.holds : undefined, pose: one(["sit", "lie", "kneel"], c.pose) }));
    const props = (Array.isArray(r.props) ? r.props : []).filter((p) => film.props[p?.what] || issues.push(n + `there is no prop "${p?.what}".`) < 0).map((p) => ({ what: p.what, at: place(p.at, n) ?? "floor",
      ...(film.life && p.hang !== undefined ? { hang: p.hang } : {}),
      ...(film.life && p.copies !== undefined ? { copies: p.copies } : {}), ...(film.life && !k && film.props[p.what]?.parts && p.platform ? { platform: num(p.platform, 1.2, 4.8) } : {}) }));
    const acts = (Array.isArray(r.acts) ? r.acts : []).slice(0, 40).flatMap((a) => { const w = who(a?.who, "an act"); if (!w) return []; if (!Object.hasOwn(K.ACTIONS, a.do)) { issues.push(n + `"${a.do}" is not an action. Use the list.`); return []; } if (a.what && !film.props[a.what] && !["open", "close", "use", "push", "pull", "play"].includes(a.do)) { issues.push(n + `"${a.do}" names the prop "${a.what}", which does not exist.`); return []; }
      return [tidy({ on: on(a.on, `"${a.do}"`), after: num(a.after, -2, 6) || undefined, who: w, do: a.do, to: a.to ? place(a.to, n) : undefined, what: text(a.what, 40), mood: one(K.MOODS, a.mood) })]; });
    const views = (Array.isArray(r.views) ? r.views : []).slice(0, 16).map((v) => tidy({ ...(film.life ? lifeView(v, film, line, issues) : {}), on: on(v.on, "a view"), size: one(K.SIZES, v.size) ?? "medium", of: (Array.isArray(v.of) ? v.of : [v.of]).filter(Boolean).map((o) => (o === "all" ? "all" : place(o, n))).filter(Boolean).slice(0, 5), angle: one(K.ANGLES, v.angle), move: one(K.MOVES, v.move), enter: one(K.ENTERS, v.enter), light: one(K.LIGHTS, v.light), fix: num(v.fix, 0, 9), closer: num(v.closer, -4, 3) })).map((v) => ({ ...v, of: v.of ?? ["all"] }));
    if (!views.length) issues.push(n + "it has no views."); else { const t0 = timeToon([{ cues }], [{ ...segments[i] }], segments[i].end)[0]; views.sort((a, b) => t0.at[a.on] - t0.at[b.on]); if (views[0].on !== "start") views[0].on = "start"; }
    const t = timeToon(sheet.map((s) => ({ ...s, cues: [] })), segments, duration)[i], long = t.end - t.start; if (acts.length < long / 2.6 && (!film.life || cast.length || acts.length)) wishes.push(n + `only ${acts.length} acts in ${long.toFixed(1)} seconds. Give the cast more to do.`); if (views.length < long / (film.life ? 3.25 : 4.6)) wishes.push(n + `only ${views.length} views in ${long.toFixed(1)} seconds.`);
    for (let j = 1; j < views.length; j++) if (views[j].size === views[j - 1].size && views[j].of[0] === views[j - 1].of[0]) wishes.push(n + `views ${j} and ${j + 1} show ${views[j].of[0]} at the same size. Change one.`);
    if (!k && !cast.length && acts.some((a) => a.do !== "enter")) issues.push(n + "the first shot of a scene needs its cast: who is there and where.");
    if (film.life && acts.some((a) => ["hide_face", "cover_ears", "facepalm"].includes(a.do))) issues.push(n + "Keep the face clear.");
    if (film.life) {
      for (const p of props) if (p.copies !== undefined && (!K.repeatable(film.props[p.what]) ||
          !Number.isInteger(p.copies) || p.copies < 1 || p.copies > 6 || !map.tops.includes(clean(p.at))))
        issues.push(n + "Use copies from 1 to 6 only on a listed surface for ordinary table settings.");
      for (const p of props) {
        const error = checkSuspension(p, film, film.sets[sheet[i].set]);
        if (error) issues.push(n + error);
      }
      const problem = installedActions({ cast, props, acts }, film.sets[sheet[i].set]);
      if (problem) issues.push(n + problem);
      if (!k && !r.poses?.length && long > 3 && cast.length) wishes.push(n + "Direct an individual hand or body performance in poses.");
      if (views.some((v) => v.study) && !r.effects?.length) wishes.push(n + "Give the study an effect key on a word.");
    }
    return tidy({ reset: sheet[i].reset, keepViews: current?.[k]?.keepViews, poses: film.life ? poseKeys(r.poses, film, ids, issues) : undefined, effects: film.life ? lifeEffects(r.effects, film, ids, issues) : undefined, chapter: sheet[i].chapter, title: text(r.title, 60) || `Shot ${i + 1}`, story: sheet[i].beat, set: sheet[i].set, cues, cast, props, acts, views, says: sheet[i].says, pause: sheet[i].pause, look: sheet[i].look, score: sheet[i].score, time: sheet[i].time, weather: sheet[i].weather, hush: r.hush && ids.has(r.hush) && !["start", "end"].includes(r.hush) ? r.hush : undefined, gag: !film.life && r.gag === true || undefined });
  }).map((s, k) => ({ ...s, cues: s.cues ?? [], acts: s.acts ?? [], views: s.views ?? [], says: sheet[scene[k]].says }));
  return { shots, issues: [...new Set(issues)], wishes };
}
export const lookPrompt = (ctx, scene, shots, problems, notes, final) => stagingGuide(ctx) + TASK + brief(ctx, scene) + `

You staged this scene and Studio played it. The attached pictures sample the selected views early and late, each stamped with film seconds and "paragraph.view size".
Your staging:
${JSON.stringify({ shots: shots.map(({ title, cues, cast, props, acts, poses, effects, views, hush, gag }) => tidy({ title, cues, cast, props, acts, poses, effects, views, hush, gag })) })}
${problems.length ? `Studio measured these problems. Fix each one, by another view, another place for someone, or other timing:\n- ${problems.map((p) => p.text).join("\n- ")}\n` : ""}${notes ? `The director's notes after seeing the whole film, which must be answered: ${notes}\n` : ""}Look at every picture as a viewer who cannot hear the film. Can you tell what is happening and what each person feels? Is the event in the words really shown, on its word? Does the one who speaks or decides have a clear, large face? Is anyone standing idle, facing away for no reason, crowded into someone else, or doing something that does not fit? Do sizes and angles vary, and does the place get used?
${final ? "" : "A first staging almost always has something worth fixing: name the two weakest views to yourself and improve them. "}If nothing needs work, answer KEEP. Otherwise return JSON only, with just the paragraphs you change, each one complete: {"shots":{"${scene[0] + 1}":{…the whole corrected shot…}}}. Paragraphs you leave out stay exactly as they are. People and props stay where a shot leaves them: if you change where someone ends up, correct the next paragraph too.`;
export const reviewPrompt = (ctx, shots) => stagingGuide(ctx) + TASK + `The attached pictures are the whole film "${ctx.film.title}" in order, sampled from opening through closing, stamped with film seconds and "paragraph.view size". ${ctx.film.motif}
${shots.map((s, i) => `${i + 1}. "${ctx.lines[i]}" → ${s.story}`).join("\n")}
Judge it as a film: does the first picture make you want to know more? Can the story be followed without sound? Does the running object return and matter? Is the ending the strongest picture? Name the weakest paragraphs: what happens cannot be seen, the same kind of picture several times in a row, a dead stretch, a wrong feeling, a crowded or empty picture. At most ${Math.max(2, Math.ceil(shots.length / 3))}, the worst first; none if the film holds.
Return JSON only: {"redo":[{"paragraph":3,"notes":"what is wrong and what to show instead, concretely"}]}`;

// ───────────── the finished board ─────────────
export function validateToonTales(shots, lines) {
  if (!Array.isArray(shots) || shots.length !== lines.length) throw Error("Use a Toon Tales storyboard with one shot per paragraph."); const film = shots[0]?.film; if (!film?.cast || !film.sets || !film.props) throw Error("The storyboard has lost its cast and sets.");
  for (const [id, p] of Object.entries(film.props)) if (p.code !== undefined) { const bad = readDrawing(p.code, { limit: CODE_LIMIT }); if (bad.length) throw Error(`Prop ${id}: ${bad[0]}`); } else if (!K.ITEM_NAMES.includes(p.kit)) throw Error(`Prop ${id}: unknown kit.`); if (film.pieces) throw Error("Sets are built from the kit only.");
  shots.forEach((s, i) => {
    const n = `Shot ${i + 1}: `; if (!Object.hasOwn(PLACES, film.sets[s.set]?.kit)) throw Error(n + "its set does not exist."); if (![s.cues, s.acts, s.views, s.says].every(Array.isArray)) throw Error(n + "it is incomplete."); if (s.says.length !== quotes(lines[i]).length) throw Error(n + "the quoted lines of the text changed. Write the storyboard again.");
    const ids = new Set(["start", "end", ...s.cues.map((c) => c.id)]); for (const c of s.cues) try { cueOffset(lines[i], c); } catch { throw Error(n + `the narration no longer says "${c.phrase}". Write the storyboard again for the changed text.`); }
    for (const w of [...s.says.filter((w) => w !== "narrator"), ...s.acts.map((a) => a.who), ...(s.cast ?? []).map((c) => c.who)]) if (!film.cast[w]) throw Error(n + `"${w}" is not in the cast.`); for (const a of s.acts) if (!Object.hasOwn(K.ACTIONS, a.do) || !ids.has(a.on)) throw Error(n + `the act "${a.do}" on "${a.on}" cannot be played.`); for (const v of s.views) if (!K.SIZES.includes(v.size) || !ids.has(v.on) || !Array.isArray(v.of)) throw Error(n + "a view is broken.");
  });
  if (film.life) validateLife(shots, lines);
  return shots;
}
/** What the render needs beside the code: who says what in which voice, the music and its silences. */
export const toonSound = (shots) => ({ cast: Object.fromEntries(Object.entries(shots[0].film.cast).filter(([, c]) => c.voice).map(([id, c]) => [id, { voice: c.voice }])), says: shots.map((s) => s.says), pauses: shots.map((s) => s.pause ?? 0), shots: shots.map(({ set, cues, hush, score }) => ({ set, cues, ...(hush ? { hush } : {}), ...(score ? { score } : {}) })) });
export const toonData = (film, shots, segments, duration) => ({ shots: shots.map(({ film: _, ...s }, i) => (i ? s : { ...s, film })), segments, duration });

/** Keep the ending in a long review. Scene reviews run separately, using two frames per view. */
export function reviewTimes(times, limit) {
  if (times.length <= limit) return times;
  if (limit === 1) return [times.at(-1)];
  return Array.from({ length: limit }, (_, i) => times[Math.round(i * (times.length - 1) / (limit - 1))]);
}
const worst = (list) => list.reduce((n, p) => n + ({ error: 50, data: 4, noface: 3, covered: 3, cropped: 2, clash: 3, still: 1 }[p.kind] ?? 1), 0);
/** Other pictures of the same moment, tried in this order before anybody is asked to write again. */
const OTHER = [(v) => ({ ...v, angle: undefined, fix: (v.fix ?? 0) + 1 }), (v) => ({ ...v, angle: undefined, fix: 0, size: { over: "close", two: "full", full: "medium", medium: "close", wide: "full", close: "medium", face: "close" }[v.size] ?? v.size }), (v) => ({ ...v, angle: "front", fix: 0, size: "medium", of: v.of.slice(0, 1) }), (v) => ({ ...v, angle: undefined, fix: 0, size: "wide", of: ["all"] })];
export async function settleCameras(shots, check, only) {
  let best = shots, seen = await check(best); const camera = (p) => ["covered", "noface", "cropped", "label"].includes(p.kind) && p.view >= 0 && only.includes(p.shot);
  for (const other of OTHER) {
    const bad = seen.filter(camera); if (!bad.length) break; const next = best.map((s, i) => (bad.some((p) => p.shot === i) ? { ...s, views: s.views.map((v, j) => (bad.some((p) => p.shot === i && p.view === j) ? JSON.parse(JSON.stringify(other(shots[i].views[j]))) : v)) } : s)), after = await check(next);
    const kept = best.map((s, i) => ({ ...s, views: s.views.map((v, j) => { const had = bad.some((p) => p.shot === i && p.view === j), still = after.some((p) => camera(p) && p.shot === i && p.view === j); return had && !still ? next[i].views[j] : v; }) })), final = await check(kept); if (worst(final) < worst(seen)) { best = kept; seen = final; }
  } return { shots: best, problems: seen };
}
/** Studio's shot page: one paragraph staged again to the owner's note. Every other shot stays exactly as it was. */
export async function restageShot({ shots, lines, segments, duration }, n, notes, task, ask = askClaude, stageOf = openToonStage) {
  const film = shots[0].film, sheet = shots.map((s) => ({ ...s, beat: s.story })), scene = scenesOf(shots).find((g) => g.includes(n)), use = getModelChoice() === "codex" ? "opus" : undefined;
  const stage = await stageOf({ task }), folder = fs.mkdtempSync(path.join(os.tmpdir(), "toontales-"));
  try {
    const ctx = { film, sheet, lines, segments, duration, maps: await stage.map(film) }, bare = shots.map(({ film: _, ...s }) => s), check = async (all) => (await stage.inspect(toonData(film, all, segments, duration), scene)).problems.filter((p) => p.shot === n);
    const { cuts } = await stage.inspect(toonData(film, bare, segments, duration), scene), at = cuts.filter((c) => c.shot === n).flatMap((c) => [c.t + c.d * 0.28, c.t + c.d * 0.85]).slice(0, 24), shown = [await stage.sheet(path.join(folder, "now.jpg"), toonData(film, bare, segments, duration), at, 4, 440)];
    const k = scene.indexOf(n), asked = lookPrompt(ctx, scene, scene.map((i) => bare[i]), await check(bare), `Only paragraph ${n + 1} is changed: ${notes}`, true) + `\nThe pictures show paragraph ${n + 1}. Return only that paragraph.`; let feedback = "";
    for (let attempt = 1; ; attempt++) {
      throwIfStopped(task); const { text: answer } = await ask(asked + feedback, task, () => {}, { needsClaude: true, images: shown, ...(use ? { use } : {}) }); throwIfStopped(task); let bad;
      try { const read = readStaging(answer, ctx, scene, scene.map((i) => bare[i])); bad = read.issues; if (!bad.length) { const next = bare.map((s, i) => (i === n ? { ...read.shots[k], ...(s.displayLine ? { displayLine: s.displayLine } : {}) } : s)), r = await settleCameras(next, check, [n]); return { shots: validateToonTales(toonData(film, r.shots, segments, duration).shots, lines), problems: r.problems }; } } catch (e) { throwIfStopped(task); bad = [e.message]; }
      if (attempt >= 3) throw Error(bad[0]); feedback = `\nYour previous answer:\n${answer.slice(0, 40000)}\nCorrect these problems and return the complete JSON again:\n- ${bad.join("\n- ")}`;
    }
  } finally { await stage.close(); fs.rmSync(folder, { recursive: true, force: true }); }
}
async function inBatches(items, size, fn) { const out = []; let next = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } })); return out; }

export const toontalesPrompt = (params) => filmPrompt(params, splitText(params.text, true));
export async function writeToonTales(params, task, onStage = () => {}, ask = askClaude, stageOf = openToonStage) {
  const lines = splitText(params.text, true), language = params.outputLanguage || params.sourceLanguage || "en"; let model, cost = 0, priced = true;
  // Scripts, storyboards and reviews run on Claude, whatever draws the pictures.
  const use = getModelChoice() === "codex" ? "opus" : undefined;
  const say = async (prompt, images = []) => { throwIfStopped(task); const r = await ask(prompt, task, () => {}, { needsClaude: true, ...(use ? { use } : {}), ...(images.length ? { images } : {}) }); throwIfStopped(task); model = r.model; if (Number.isFinite(r.cost)) cost += r.cost; else priced = false; return r.text; };

  onStage("Casting the film");
  const asked = filmPrompt(params, lines), planCache = artworkCheckpoint("toontales-film", [asked]); let plan = planCache.read()?.plan;
  if (!plan && params.theme === "lifearc" && lines.length > 32) {
    plan = await planLife({ lines, chapters: params.chapters, direction: params.lifeDirection, prompt: asked, readFilm, say, task, stage: onStage });
    planCache.save({ plan });
  }
  for (let attempt = 1, feedback = ""; !plan; attempt++) { const answer = await say(asked + feedback); try { plan = readFilm(answer, lines, params.theme === "lifearc"); planCache.save({ plan }); } catch (e) { recordCheck(task, "storyboard", attempt >= TRIES ? "fail" : "retry", { reason: e.message, attempt }); if (attempt >= TRIES) throw e; feedback = `\nYour previous answer: ${answer.slice(0, 60000)}\nCorrect these problems and return the complete JSON again:\n${e.message}`; } }
  const { film, sheet } = plan;
  if (film.life) {
    const direction = visualDirection(params.lifeDirection);
    if (direction) film.lifeDirection = direction;
    // A deliberate cut lets the director re-establish a very long scene
    // and bounds the size of a single staging and revision response.
    for (const group of scenesOf(sheet)) {
      for (let i = 6; i < group.length; i += 6) sheet[group[i]].reset = true;
    }
    onStage("Tailoring the cast");
    await tailor(film, lines, sheet, say, task);
    await commission(film, say, task, onStage);
  }

  // the voices, then the recording everything is staged to
  let segments, duration; const speakers = [...new Set(sheet.flatMap((s) => s.says))].filter((w) => w !== "narrator");
  const mode = requestedVoiceMode(params);
  const recorded = film.life && mode === "file" && params.voiceAudio && params.voiceTiming;
  const edit = await toonEdit(params, lines);
  if (edit) {
    ({ segments, duration } = edit);
    onStage("Staging to the supplied cut times");
  } else if (film.life && (mode === "chatterbox" || recorded)) {
    onStage(recorded ? "Aligning the recorded voices" : "Recording and aligning the storyteller");
    const log = (message) => task?.log?.push(message);
    let rec, timing;
    if (recorded) {
      const uploaded = (name, format) => {
        if (typeof name !== "string" || path.basename(name) !== name || !format.test(name) ||
            !fs.statSync(path.join(VOICE_UPLOADS, name), { throwIfNoEntry: false })?.isFile())
          throw Error("Choose a valid uploaded recording and word timing file.");
        return name;
      };
      rec = { audio: uploaded(params.voiceAudio, /\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i) };
      timing = uploaded(params.voiceTiming, /\.json$/i);
    } else {
      const voice = voiceApi(params);
      rec = await voice.file(lumeanText(lines.map(stripMarks)), voice.v1, log, () => !!task?.cancelled, { signal: task?.controller?.signal });
      throwIfStopped(task);
      timing = await ensureTiming(rec.audio, stripMarks(params.text), task, log);
    }
    const words = readTimingWords(path.join(VOICE_UPLOADS, timing));
    const aligned = lifeRecording(path.join(VOICE_UPLOADS, rec.audio), lines.map(stripMarks), words, log)
      ?? alignParagraphs(lines.map(stripMarks), words);
    if (aligned.some((p) => p.skipped)) throw Error("The recording is missing a paragraph. Record the storyboard again.");
    duration = (await audioDuration(path.join(VOICE_UPLOADS, rec.audio))) + LEAD + HOLD;
    segments = recordedSegments(lines, aligned, LEAD, 0, duration);
  } else if (!film.life && requestedVoiceMode(params) === "lumean") {
    if (speakers.length) { onStage("Choosing the voices"); const cache = artworkCheckpoint("toontales-voices", [speakers.map((w) => [w, film.cast[w].voice, film.cast[w].age]), language]); let voices = cache.read()?.voices;
      if (!voices) { voices = await castVoices(film.cast, speakers, language, async (list) => readBoardJSON(await say(`You cast voices for a narrated 3D cartoon, "${film.title}". ${film.motif}${TASK}The narrator is a warm, grounded man. Pick one voice for each speaking character from that character's own options. They must be clearly different from the narrator and from each other, and fit age and nature first: a child must sound like a child (a high, small, playful voice), an old person old. Prefer a voice made for characters or stories to an advertising voice, and a neutral accent unless the story asks for one.\n${list.map((l) => `${l.who}, ${l.age} years old, ${l.want.gender}: ${l.want.feel}\n${l.options.map((o) => `  - ${o.id}: ${o.name} (${o.gender}, ${o.age}, ${o.accent}) ${o.desc}`).join("\n")}`).join("\n")}\nstability 0.25–0.8 (lower is livelier), speed 0.85–1.15.\nReturn JSON only: {"<id of the character>":{"voice":"<id of the voice>","stability":0.4,"speed":1.0}}`)), task); cache.save({ voices }); }
      for (const w of speakers) if (voices[w]) film.cast[w].voice = { ...film.cast[w].voice, ...voices[w] }; }
    onStage("Recording the voices"); const r = await toonVoiceFile({ paras: lines, says: sheet.map((s) => s.says), pauses: sheet.map((s) => s.pause ?? 0), cast: film.cast, narrator: params.lumeanTemplate || (await styleTemplate("toontales")) }, (l) => task?.log?.push(l), () => !!task?.cancelled); throwIfStopped(task);
    duration = (await audioDuration(path.join(VOICE_UPLOADS, r.audio))) + LEAD + HOLD; segments = recordedSegments(lines, alignParagraphs(lines, readTimingWords(path.join(VOICE_UPLOADS, r.timing))), LEAD, 0, duration);
  } else { segments = estimateSegments(lines); duration = segments.at(-1).end; }

  onStage("Building the sets"); const stage = await stageOf({ task }), folder = fs.mkdtempSync(path.join(os.tmpdir(), "toontales-"));
  try {
    const ctx = { film, sheet, lines, segments, duration, maps: await stage.map(film) }, scenes = scenesOf(sheet), empty = sheet.map((s) => ({ ...s, title: "", story: s.beat, cues: [], acts: [], views: [] })), done = [...empty]; let count = 0; const tell = () => onStage(`Staging the scenes · ${count}/${scenes.length}`);
    const playing = (scene, shots) => toonData(film, empty.map((s, i) => (scene.includes(i) ? shots[scene.indexOf(i)] : s)), segments, duration), checker = (scene) => async (all) => (await stage.inspect(toonData(film, all, segments, duration), scene)).problems.filter((p) => scene.includes(p.shot));
    const settle = async (scene, shots) => { const r = await settleCameras(empty.map((s, i) => (scene.includes(i) ? shots[scene.indexOf(i)] : s)), checker(scene), scene); return { shots: scene.map((i) => r.shots[i]), problems: r.problems }; };
    const pictures = async (scene, shots, name, frames = 2) => { const data = playing(scene, shots), { cuts } = await stage.inspect(data, scene), samples = cuts.filter((c) => scene.includes(c.shot)).flatMap((c) => (frames === 2 ? [c.t + c.d * 0.28, c.t + c.d * 0.85] : [c.t + c.d * 0.6])), per = 20, at = film.life ? reviewTimes(samples, 4 * per) : samples; return Promise.all(Array.from({ length: Math.min(4, Math.ceil(at.length / per)) }, (_, i) => stage.sheet(path.join(folder, `${name}-${i}.jpg`), data, at.slice(i * per, i * per + per), 4, 440))); };
    const improve = async (scene, start, notes, looks) => {
      let now = start; const name = scene.map((i) => i + 1).join("-");
      for (let look = 1; look <= looks; look++) {
        const prompt = lookPrompt(ctx, scene, now.shots, now.problems, look === 1 ? notes : "", look > 1), shown = await pictures(scene, now.shots, `scene-${name}-${notes ? "redo" : "look"}-${look}`); let answer = await say(prompt, shown); if (/^\W*KEEP\b/.test(answer.trim()) && !now.problems.length) break; let read;
        for (let t = 0; t < 2; t++) { try { read = readStaging(answer, ctx, scene, now.shots); if (!read.issues.length) break; } catch (e) { read = { issues: [e.message] }; } if (t || /^\W*KEEP\b/.test(answer.trim())) break; answer = await say(prompt + `\nYou answered:\n${answer.slice(0, 40000)}\nFix these problems and return the changed paragraphs again:\n- ${read.issues.join("\n- ")}`, shown); }
        if (read?.issues.length) { recordCheck(task, "storyboard", "note", { reason: `Scene ${name} kept the earlier staging: ${read.issues[0]}` }); break; }
        const next = await settle(scene, read.shots); if (worst(next.problems) > worst(now.problems) + (notes || look === 1 ? 2 : 0)) { recordCheck(task, "storyboard", "note", { reason: `Scene ${name}: the new staging measured worse, kept the earlier one.` }); break; } now = next;
      } return now;
    };
    tell(); const caches = scenes.map((s) => artworkCheckpoint("toontales-scene", [stagingPrompt(ctx, s), ...(film.life ? [film.cast, film.props, film.sets[sheet[s[0]].set], "Life Arc 1"] : [])]));
    await inBatches(scenes, PARALLEL, async (scene, n) => {
      let kept = caches[n].read()?.shots; const name = `Scene ${n + 1}`;
      if (!kept) {
        const first = stagingPrompt(ctx, scene); let feedback = "", read;
        for (let attempt = 1; ; attempt++) { const answer = await say(first + feedback); let bad; try { read = readStaging(answer, ctx, scene); bad = [...read.issues, ...(attempt < 2 ? read.wishes : [])]; } catch (e) { read = null; bad = [e.message]; } if (!bad.length) break; recordCheck(task, "storyboard", attempt >= TRIES ? "fail" : "retry", { reason: `${name}: ${bad.slice(0, 4).join(" ")}`, attempt }); if (attempt >= TRIES) { if (!film.life && read && read.shots.every((s) => s.views.length)) break; throw Error(`${name} could not be staged: ${bad[0]}`); } feedback = `\nYour previous answer:\n${answer.slice(0, 40000)}\nCorrect these problems and return the complete JSON again:\n- ${bad.slice(0, 14).join("\n- ")}`; }
        const made = await improve(scene, await settle(scene, read.shots), "", 2); kept = made.shots; if (made.problems.length) recordCheck(task, "storyboard", "flag", { reason: `${name}: ${made.problems.map((p) => p.text).join(" ")}` }); caches[n].save({ shots: kept });
      } scene.forEach((i, k) => (done[i] = kept[k])); count++; tell();
    });
    onStage("Reviewing the whole film"); const reviewCache = artworkCheckpoint("toontales-review", [film, done]); let redo = reviewCache.read()?.redo;
    if (!redo) try { const all = lines.map((_, i) => i), answer = readBoardJSON(await say(reviewPrompt(ctx, done), await pictures(all, done, "film", 1))); redo = (Array.isArray(answer?.redo) ? answer.redo : []).filter((r) => Number.isInteger(r?.paragraph) && lines[r.paragraph - 1] && text(r.notes, 1500)).slice(0, Math.max(2, Math.ceil(lines.length / 3))); reviewCache.save({ redo }); } catch (e) { throwIfStopped(task); redo = []; recordCheck(task, "storyboard", "flag", { reason: "The film review did not finish: " + e.message }); }
    const again = scenes.map((s, n) => ({ s, n, notes: redo.filter((r) => s.includes(r.paragraph - 1)).map((r) => `Paragraph ${r.paragraph}: ${text(r.notes, 1500)}`).join(" ") })).filter((r) => r.notes); let k = 0;
    await inBatches(again, PARALLEL, async ({ s, n, notes }) => { onStage(`Staging again after the film review · ${++k}/${again.length}`); recordCheck(task, "storyboard", "retry", { reason: notes.slice(0, 400) }); const now = s.map((i) => done[i]); try { const made = await improve(s, { shots: now, problems: await checker(s)(done) }, notes, 1); s.forEach((i, q) => (done[i] = made.shots[q])); caches[n].save({ shots: made.shots }); } catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: `Scene ${n + 1} kept its first staging: ${e.message}` }); } });
    const shots = validateToonTales(toonData(film, done, segments, duration).shots, lines); return { shots, title: film.title, text: lines.join("\n\n"), code: toontalesCode(shots), model, cost: priced ? cost : undefined };
  } finally { await stage.close(); fs.rmSync(folder, { recursive: true, force: true }); }
}
