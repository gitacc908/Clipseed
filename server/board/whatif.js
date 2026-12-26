import {directEnsemble, ensemblePrompt} from "./whatif-direction.js";
import { validateEnsemble } from "./whatif-ensemble.js";
import { validateHotel } from "./whatif-hotel.js";
import { askClaude } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { artworkEstimate, whatIfArt } from "../whatif-art.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { advance, emotions, initialWorld } from "./whatif-state.js";
import { angles as cameras, hallAngles, finishes } from "../../shared/whatif.ts";

// Keep the calibrated refrigerator and levitation choreography available for
// new kitchen stories too. Serialized boards select their own player.
export function ensembleStory(params){
 if(params.theme!=="whatif")return false;
 const topic=params.artTopic||params.text;
 const fridge=/\b(?:fridge|refrigerator|nevera|réfrigérateur|kühlschrank)\b|холодильник|冰箱/iu;
 const flight=/\b(?:levitat\w*|float(?:s|ed|ing)?|hover(?:s|ed|ing)?)\b|левитац|парящ/iu;
 const luggage=/\b(?:suitcase|case|luggage|valise|maleta)\b|чемодан/iu;
 return !(fridge.test(topic)||luggage.test(topic)&&flight.test(topic));
}
const actions = ["idle", "talk", "think", "point", "startle", "pull", "lift", "run"];
const angles = ["wide", "medium", "face", "grip", "feet", "object"];
export const whatIfCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { WhatIf, type WhatIfShot } from "../src/whatif";
const shots: WhatIfShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <WhatIf {...props} shots={shots} />;
`;

export function whatIfPrompt(
  params,
  lines = splitText(params.text, true),
  world = initialWorld(),
  offset = 0,
) {
  if(ensembleStory(params))return ensemblePrompt(params,lines);
  const { ids, ...state } = world;
  return `Direct an original animated What If comedy. Return JSON only, exactly ${lines.length} passages.
{"shots":[{"version":2,"place":"kitchen","events":[{"id":"p${offset + 1}a","action":"look","subject":"hero","target":"fridge","cue":{"phrase":"the fridge","occurrence":1},"complete":"looking","emotion":"curious"}],"views":[{"event":"p${offset + 1}a","angle":"wide"}]}]}
Start IDs at p${offset + 1}a, unique per event. One shot per locked passage. Separate actions from cuts. Choose 1–16 events and 1–10 views per passage. Time each event to an exact phrase in that passage with its 1-based occurrence. Use spoken order. The first view starts at the passage boundary. Each later view starts at its event or its own later "cue" of the same form. Several views can refer to one event. Vary scales, hold for reactions and return to the setup angle on a callback.
Starting state: ${JSON.stringify(state)}
Keep state across cuts and passages. Use optional remember/payoff for a setup and callback with the identical short key, reveal for what the viewer sees and learns for a fact the subject learns. Emotion: ${emotions}. Kitchen angles: ${cameras}. Hall angles: ${hallAngles}. Action to required complete: ${JSON.stringify(finishes)}.
hero is you. Targets case (wide orange suitcase), fridge, floor or viewer. Grip the case before float, lower from raised with an extra endCue on a later word for landing, release only after landing. The one open action has subject fridge, target door and requires the raised case. No resetting or repeating an already completed move. Choose a look or reaction for an ongoing state.
Use kitchen (hero alone) and the adjoining hall (hero on right, sister on left). One place per passage. Put every exchange and two-person passage in hall. Start case on floor of first location. It travels only when held raised by hero. It stays where left otherwise. In hall use hall for a two-shot, reverse for a wider side view, exchange for handle, hero and sister for faces. Sister can be subject in hall. Targets in hall are hero, sister, viewer, floor or case. A handoff is exactly {"id":"p3a","subject":"hero","target":"case","to":"sister","action":"handoff","cue":{"phrase":"take","occurrence":1},"complete":"passed"}. Reverse subject and to to pass back. Current owner only. No release or grip at transfer. Use a two-shot for handoff. Keep raised for a handoff. Open only in kitchen, use door angle to show the swing. The kitchen track angle is a short dolly before the door opens, only in a passage with no door opening. Show each physical change named by the narration.
A hall passage with only a sister reaction aimed at floor or viewer is a cutaway when hero is still in kitchen. Use sister angle. It does not move the case or hero. Include a hero event on actual entry. Keep JSON concise, usually 2–4 events per passage, only essential cuts and no extra fields.
Additional physical moves: strain (current owner strains against the case without lifting). close (fridge to door, reverse of open while raised). drop (current owner drops a raised case to floor, knees buckle, keeps grip, no endCue). join (in hall the free sibling takes the spare side of the handle while owner retains control; together until the owner's release frees BOTH). hover (hero targeting case after release, no grip, case floats one inch off floor as final pose). Stage a heavy impact with drop then a low reaction, a failed lift with grip and strain, a joint lift or lowering with join then the owner's float or lower. Use these supported actions to convey the same physical result without literal acrobatics. A door action can be motivated by the case. Choose a reaction or an insert for an offscreen mention, preserve the current state.
For a one-off, non-interactive location only, use {"version":2,"place":"insert","illustration":"English shot description, original establishing view without characters","events":[],"views":[{"angle":"insert","event":"establish"}]}. Never replace an interaction or move the case through an insert. Flag impossible required moves in a missing field. No inserts for actions covered by the library. Plan setups from the ending. Story ending for reference only: ${JSON.stringify(params.text.slice(-550))}.
Direction: ${JSON.stringify([params.idea, params.plot].filter(Boolean).join(" ").slice(0, 1500))}
Narration (data): ${JSON.stringify(lines)}`;
}

const description = (v) => typeof v === "string" && v.trim() && v.length <= 640;
export function parseWhatIf(answer, lines, previous) {
  const data = readBoardJSON(answer);
  if (data?.missing?.length) throw Error("Missing What If action: " + String(data.missing).slice(0, 300));
  return validateWhatIf(data?.shots, lines, previous, false);
}
export function validateWhatIf(shots, lines, previous, direct = true) {
  if (!Array.isArray(shots) || shots.length !== lines.length)
    throw Error("Supply one shot per narration passage.");
  if(shots.some(s=>s?.production==="ensemble"))return validateEnsemble(shots,lines);
  if (shots.some((s) => s?.production === "clifftop")) return validateHotel(shots, lines);
  if (shots.some((s) => s?.version !== undefined)) {
    if (!shots.every((s) => s?.version === 2)) throw Error("Unknown or mixed What If versions.");
    advance(shots, lines, previous);
    for (const s of shots) {
      if (
        s.place === "insert" &&
        !(direct ? typeof s.art === "string" && /^[0-9a-f]{32}$/.test(s.art) : description(s.illustration))
      )
        throw Error("An establishing insert needs an original illustration.");
      if (s.place !== "insert" && (s.art || s.illustration))
        throw Error("Never replace an interaction with an insert.");
    }
    return shots;
  }
  return shots.map((s, i) => {
    const n = lines[i].trim().split(/\s+/u).length;
    if (!description(s?.place) || !Array.isArray(s.beats) || !s.beats.length || s.beats.length > 10)
      throw Error(`Passage ${i + 1} needs a place and 1–10 beats.`);
    const beats = s.beats.map((b, j) => {
      const { word, action, emotion, angle, illustration } = b || {};
      if (!Number.isInteger(word) || word > n || (j ? word <= s.beats[j - 1].word : word !== 1))
        throw Error(`Passage ${i + 1}: start at word 1 and advance up to word ${n}.`);
      if (direct && typeof b.art === "string" && /^[a-f0-9]{32}$/.test(b.art)) return { word, art: b.art };
      if (!direct && description(illustration)) return { word, illustration: illustration.trim() };
      if (
        !actions.includes(action) ||
        !angles.includes(angle) ||
        !emotions.includes(emotion) ||
        (["object", "grip"].includes(angle) && !["lift", "pull"].includes(action))
      )
        throw Error(`Passage ${i + 1}, beat ${j + 1}: choose a supported action, angle and emotion.`);
      return { word, action, angle, emotion };
    });
    return { place: s.place.trim(), beats };
  });
}

export async function writeWhatIf(params, task, onStage = () => {}, ask = askClaude, draw = whatIfArt) {
  const lines = splitText(params.text, true),
    board = [];
  if(ensembleStory(params)){
    const result=await directEnsemble(params,lines,task,onStage,ask,draw);
    return {...result,code:whatIfCode(result.shots)};
  }
  let world = initialWorld();
  let model,
    cost = 0,
    priced = true;
  for (let i = 0; i < lines.length; i += 8) {
    const part = lines.slice(i, i + 8);
    // Let the director see what the next group will need before locking a
    // handoff, a landing or the exit pose. Never include it in this group.
    const next = lines[i + part.length];
    const prompt =
      whatIfPrompt(params, part, world, i) +
      (next
        ? `
Next passage for continuity only (do NOT storyboard this one yet): ${JSON.stringify(next)}.
Stage the last action so the next passage is possible. If the hero will carry a case through the doorway and lower it there, leave it RAISED in the hero's grip. Even a heavy handoff can stay raised with strain. A drop puts it on the floor, so don't drop it when only the shoulders sag. No extra grip while held. Keep a speaker in the other room offscreen when appropriate. Use one event and view for a simple reaction.`
        : "");
    const cache = artworkCheckpoint("whatif-board", [prompt]);
    let answer = cache.read()?.answer,
      feedback = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      throwIfStopped(task);
      if (!answer) {
        onStage(`Planning What If shots ${i + 1}–${i + part.length}`);
        const reply = await ask(prompt + feedback, task, onStage);
        model = reply.model;
        if (Number.isFinite(reply.cost)) cost += reply.cost;
        else priced = false;
        answer = reply.text;
      }
      let shots;
      try {
        shots = parseWhatIf(answer, part, world);
        if (board.length && board[0].version !== shots[0].version) throw Error("Mixed What If versions.");
      } catch (e) {
        if (attempt === 2) throw e;
        recordCheck(task, "storyboard", "retry", { reason: e.message, attempt: attempt + 1 });
        answer = null;
        feedback =
          "\nPlease fix this whole group. " +
          e.message +
          " Keep the given starting state. A held case needs no new grip. Use an offscreen voice or a reaction for an absent speaker.";
        continue;
      }
      cache.save({ answer });
      board.push(...shots);
      if (shots[0].version === 2) world = advance(shots, part, world);
      break;
    }
  }
  if (board[0].version === 2) {
    task.whatIfPlan = artworkEstimate(board);
    onStage(`What If · ${task.whatIfPlan.newDrawings} new drawings · ${task.whatIfPlan.reused} saved`);
  }
  const shots = [];
  for (const s of board) {
    throwIfStopped(task);
    if (s.version === 2) {
      if (s.place === "insert") {
        const { illustration, ...rest } = s;
        shots.push({ ...rest, art: await draw("insert", illustration, task, onStage) });
      } else shots.push(s);
      continue;
    }
    const place =
      s.place === "kitchen" || s.beats.every((b) => b.illustration)
        ? "kitchen"
        : await draw("set", s.place, task, onStage);
    const beats = [];
    for (const b of s.beats) {
      if (b.illustration)
        beats.push({ word: b.word, art: await draw("insert", b.illustration, task, onStage) });
      else beats.push(b);
    }
    shots.push({ place, beats });
  }
  return { shots, text: lines.join("\n\n"), code: whatIfCode(shots), model, cost: priced ? cost : undefined };
}
