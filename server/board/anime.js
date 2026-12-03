// The model writes short visual beats. Only the studio template becomes executable scene code.
import { splitText } from "../pipeline/segments.js";

import { animeMoves, moveId, storyboardMoves } from "../anime-moves.js";

import { animePack } from "../anime.js";
import { availableTargets, validateDirections, canContinue } from "../../shared/anime-directions.ts";
import support from "../../shared/motion-support.json" with { type: "json" };
import { approvals, rulePrompt, selectBoard, treatmentOf } from "../motion-lab/rules.js";

const { poses, studies, muscles, playback } = support.anime;
const clean = (s) => typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "";

// Supplied audio can still align word for word after paragraph breaks are introduced.
export const paragraphs = (text, keepBeats) => keepBeats ? splitText(text, true) : splitText(text, true).flatMap(p =>
  p.split(/(?<=[.!?…])\s+|(?<=[。！？])(?=\S)/u).map(s => s.trim()).filter(Boolean));

export function animePrompt(params, rules = approvals({...params, theme:"anime"})) {
  const { text, animeTopic, keepBeats, voiceMode, part, sourceLanguage, idea, plot, plotMode, extra, animeCharacter } = params;
  const topic = Boolean(animeTopic && !part);
  if (topic && voiceMode === "file") throw new Error("Enter the transcript of your uploaded voiceover in the narration field.");
  if (!clean(text) || text.length > (topic ? 1500 : 20000)) throw new Error("Enter a topic (up to 1500 characters) or a script (up to 20000 characters).");
  const cached = params.artworkChoices ?? Object.entries(animeMoves(animeCharacter)).map(([id, move]) => [id, move.description, move.landmarks ? studies : []]);
  const { cels, moves: registered } = animePack(animeCharacter);
  const tracked = Object.fromEntries(Object.entries(registered).filter(([,move])=>move.landmarks).map(([id,move])=>[id,Object.keys(move.landmarks)]));
  const targets = Object.fromEntries(poses.map(pose => [pose, availableTargets(pose, cels)]));
  return `Storyboard an original anime/cartoon explainer. Return one JSON object {"scenes":[...]}.
${topic ? "Write 4–7 concise beats of original narration for a 20–40 second explainer on the supplied topic. Use the language of the topic unless a source language is specified. Hook in the first beat with a bold claim, a common mistake or a surprising concrete example (no greetings, no \"today we'll learn\"). Then the twist: what most people get wrong and why. Explain one mechanism with energy, and end on a payoff the viewer can try right away. Avoid invented statistics, citations and promises." : "Create exactly one scene for each supplied narration segment, in the same order. The studio already has the narration. Preserve its facts and illustrate what is said."}
Each scene: {"pose":"host","heading":"short headline","cue":"word","highlight":"core","diagram":["first stage","second stage"]${topic ? ',"narration":"one short spoken beat"' : ""}}.
Choose pose from ${poses.join(", ")}. Host speaks to camera. Point introduces a concept. Press pushes a wall. Plank holds still. Pushup alternates high and low. For pushup, set optional lowerOn and riseOn to exact spoken words marking the downward and upward phases, in time order. Use exercise poses only for matching actions; use host, point and diagrams on other topics.
An additional pose "movement" plays an illustrated three-keyframe action. Set asset to a lowercase English kebab-case ID, and playback to "down" (start to end), "up" (reverse), "start", "end", or "loop". Reuse the same asset ID for different phases, shots, languages and topics. For down/up actions, optionally set motionOn and motionEnd to exact spoken words to align the start and completion with narration. For registered biomechanics assets, optionally choose one supported study to show a hip path, joint-angle diagram, shin, load path, hamstring or finish line. Set kicker only for a short subject name on the opening. Available assets (id, design, supported studies): ${JSON.stringify(cached)}.
Reuse suitable registered artwork. When the narration calls for a subject or action that the existing art cannot show, you must request it once in top-level "assets":[{"id":"...","description":"precise three-pose sequence, view, equipment and essential form","kind":"movement"}]. Include only new assets used by a shot. Use kind="sequence" for multi-object actions and changing diagrams, including sound traveling to or returning from a wall. Each panel includes all spatial anchors. Use kind="movement" for character exercises with handheld equipment. Use kind="illustration" for a necessary static object, anatomy cutaway or teaching visual; display it with pose="movement" and playback="start". Use the presenter for spoken explanation and programmatic labels for diagrams. An action central to the story needs artwork showing that action.
Open on the visual puzzle or action. Change pose, scale or phase at each reveal; avoid the same pose in consecutive shots unless continuing the shot. Prefer a single relevant visual accent at a time.
Heading: 1–5 words, max 42 characters, in the narration language. Cue: one exact word spoken at the emphasis. Impact: OPTIONAL manga sound effect shown on the cue (1–2 words, max 12 characters, e.g. \"BAM!\", \"SNAP!\", \"WRONG!\", localized to the narration language); use it on the hook and the biggest reveal only, at most 2 shots, and only with a cue. Highlight: OPTIONAL, only for a body region actually discussed (${muscles.join(", ")}). Diagram: OPTIONAL, 2–3 short labels in causal or chronological order, max 22 characters each. Show a meaningful relationship from the script. For a two-item comparison use diagramType="compare". Otherwise the diagram is a sequence. When possible use the spoken words as labels. Vary shots, including a diagram when it explains the topic. Avoid consecutive identical poses when another fits.
Direct the viewer's attention during a shot when the words identify a detail, direction, distance, or timed hold. Start wide for the movement. Use directions only where they explain it. Each row can include directions:[{"on":"fist","kind":"close","target":"gap"},{"on":"fist","kind":"measure","target":"gap","label":"1 FIST"},{"on":"elbows","kind":"circle","target":"elbow","label":"ELBOWS IN"}]. Use the narration language for every label. Choose exact single spoken words in THIS row. occurrence and untilOccurrence count repeated words from 1. An optional until word ends a graphic. Otherwise it lasts until clear or the next shot cut. Simultaneous graphics can stack. An arrow ends at its target; pointing can be down (default), up, left or right. A timer starts at zero on its word. A close camera stays until the next close or wide. clear removes graphics only. When the lesson continues on the same drawing across sentences, repeat the same pose/asset/playback with continueShot:true in subsequent rows. A directed pushup starts high; lowerOn lowers and holds, including through continued rows, riseOn raises. Keep diagram and study layout consistent through a continuation. Use clear and wide on a hold before adding a timer. Available targets by built-in pose: ${JSON.stringify(targets)}. For generated art use figure or an existing named landmark listed here: ${JSON.stringify(tracked)}. Never guess joint locations. A measure needs the gap target. Do not create new pictures for effects these directions can show.
${rulePrompt(rules)}
Source language: ${sourceLanguage || "match input"}. Author notes: ${String(idea || "").slice(0, 1500)}
Visual plan: ${plotMode === "off" ? "" : String(plot || "").slice(0, 6000)}
${extra || ""}
${topic ? "Topic" : "Narration segments"} (JSON data): ${JSON.stringify(topic ? text.trim() : paragraphs(text, keepBeats))}`;
}

const label = (value, max) => {
  const s = clean(value);
  if (s.length > max) throw new Error(`Shorten the on-screen label "${s.slice(0, 30)}" to ${max} characters.`);
  return s;
};

export function parseAnimeBoard(answer, params, rules = approvals({...params, theme:"anime"}), draftId, skippedRules) {
  const raw = String(answer).trim();
  const data = JSON.parse(raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw);
  let rows = data?.scenes;
  const topic = params.animeTopic && !params.part;
  const lines = topic ? [] : paragraphs(params.text, params.keepBeats);
  if (!Array.isArray(rows) || !rows.length || (topic ? rows.length > 10 : rows.length !== lines.length))
    throw new Error(topic ? "Return 1–10 narrated scenes." : `Expected ${lines.length} scenes, one per narration segment.`);
  const selected = selectBoard(data, topic ? rows.map(s => s?.narration) : lines, rules, skippedRules);
  rows = data.scenes;
  const moves = storyboardMoves(params.animeCharacter,"anime",draftId);
  const requested = data.assets ?? [];
  if (!Array.isArray(requested) || requested.length > rows.length) throw new Error("Request only assets used in the storyboard.");
  const assets = [];
  const ids = new Set();
  for (const item of requested) {
    if (!moveId(item?.id) || ids.has(item.id)) throw new Error("Invalid or duplicated movement ID.");
    ids.add(item.id);
    if (Object.hasOwn(moves, item.id)) throw Error("Existing asset ID "+item.id+". Reuse it directly or request a distinct ID for a new design.");
    const description = label(item.description, 900);
    if (!description) throw new Error("Describe all three movement keyframes.");
    const kind = item.kind ?? "movement";
    if (!["illustration", "movement","sequence"].includes(kind)) throw new Error("Choose an illustration or movement.");
    assets.push({ id: item.id, description, kind });
  }
  let cels;
  const shots = rows.map((r, i) => {
    if (!r || (!poses.includes(r.pose) && r.pose !== "movement")) throw new Error(`Choose a supported pose for scene ${i + 1}.`);
    if (topic) {
      const speech = label(r.narration, 320);
      if (!speech) throw new Error(`Scene ${i + 1} needs narration.`);
      lines.push(speech);
    }
    const heading = label(r.heading, 42);
    if (!heading) throw new Error(`Scene ${i + 1} needs a headline.`);
    const shot = { pose: r.pose, heading };
    if (r.pose === "movement") {
      if (!moveId(r.asset) || !(Object.hasOwn(moves, r.asset) || ids.has(r.asset))) throw new Error("Select or request the movement asset.");
      shot.asset = r.asset;
      const kind=moves[r.asset] ? (moves[r.asset].frames===1?"illustration":"movement") : assets.find(a=>a.id===r.asset)?.kind;
      if (kind==="illustration" && r.playback && r.playback!=="start") throw Error("A static illustration needs start playback.");
      if (r.highlight) throw Error("Generated Anime artwork needs a dedicated teaching illustration for a specific highlight.");
      if (r.study && !moves[r.asset]?.landmarks) throw Error("This artwork has no registered study landmarks.");
      for (const key of ["motionOn", "motionEnd"]) {
        const word = clean(r[key]);
        if (word && word.length <= 60 && lines[i].toLowerCase().includes(word.toLowerCase())) shot[key] = word;
      }
      if (moves[r.asset]?.landmarks && studies.includes(r.study)) shot.study = r.study;
      if (i === 0 && r.kicker) shot.kicker = label(r.kicker, 32);
      shot.playback = kind==="illustration"?"start":playback.includes(r.playback) ? r.playback : "loop";
    }
    const cue = label(r.cue, 80);
    if (cue && lines[i].toLowerCase().includes(cue.toLowerCase())) shot.cue = cue;
    const impact = label(r.impact, 12);
    if (impact && shot.cue) shot.impact = impact;
    if (r.pose === "pushup") {
      for (const key of ["lowerOn", "riseOn"]) {
        const word = clean(r[key]);
        if (word && !/\s/.test(word) && lines[i].toLowerCase().includes(word.toLowerCase())) shot[key] = word;
      }
    }
    if (muscles.includes(r.highlight)) shot.highlight = r.highlight;
    if (r.diagram != null && (!Array.isArray(r.diagram) || r.diagram.length > 3)) throw new Error("A diagram takes two or three labels.");
    const steps = (r.diagram || []).map(s => label(s, 22)).filter(Boolean);
    if (steps.length >= 2) shot.diagram = steps;
    if (steps.length === 2 && r.diagramType === "compare") shot.diagramType = "compare";
    if (r.directions != null) {
      if (shot.pose!=="movement") cels ??= animePack(params.animeCharacter).cels;
      const allowed = availableTargets(shot.pose, cels??{}, moves[shot.asset]?.landmarks);
      shot.directions = validateDirections(r.directions, lines[i], allowed);
    }
    if (r.continueShot === true) shot.continueShot = true;
    const treatment = selected[i] && treatmentOf(r, "anime");
    if (treatment) shot.treatment = treatment;
    return shot;
  });
  shots.forEach((shot,i) => {
    if (shot.continueShot && !canContinue(shots[i-1],shot)) throw Error("Continue only from a compatible preceding shot with the same pose and framing.");
  });
  const code = 'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\n' +
    'import { AnimeExplainer, type AnimeShot } from "../src/anime";\n\n' +
    'const shots: AnimeShot[] = ' + JSON.stringify(shots, null, 2) + ';\n\n' +
    'export const Scene: FC<BaseProps> = (props) => <AnimeExplainer {...props} shots={shots} />;\n';
  if (assets.some(a => !shots.some(s => s.asset === a.id))) throw new Error("Remove unused movement requests.");
  return { code, text: lines.join("\n\n"), assets, shots, matches:lines.map((_,i)=>selected[i]?.when || selected[i]?.phrase || null) };
}
