import { splitText } from "../pipeline/segments.js";
import { animeMoves, moveId, storyboardMoves } from "../anime-moves.js";
import { supportsJointedCurl } from "../../src/chalkgym/timeline.ts";

import support from "../../shared/motion-support.json" with { type: "json" };
import { approvals, rulePrompt, selectBoard, treatmentOf } from "../motion-lab/rules.js";

const { views, exercises, effects } = support.gym;
const MAX_ILLUSTRATIONS = 2;
export const sourceLines = params => {
  const lines = splitText(params.text, true);
  if (params.keepBeats || lines.length !== 1) return lines;
  return lines[0].split(/(?<=[.!?…])\s+|(?<=[。！？])(?=\S)/u).filter(Boolean);
};
const isTopic = params => params.gymFromTopic && !params.part;
const label = (v, max) => {
  if (v == null) return undefined;
  if (typeof v !== "string" || v.trim().length > max) throw new Error("Invalid or overlong chalkboard text.");
  return v.trim() || undefined;
};
const numbers = (v, maxLength, max, integer = true) => {
  if (!Array.isArray(v) || !v.length || v.length > maxLength ||
      !v.every(n => Number.isFinite(n) && n >= 0 && n <= max && (!integer || Number.isInteger(n)))) throw new Error("Invalid numeric series in the gym storyboard.");
  return v;
};
export function gymPrompt(params, rules = approvals({...params, theme:"chalkgym"})) {
  if (!params.text?.trim() || params.text.length > (isTopic(params) ? 1500 : 20000)) throw new Error("Enter a gym topic or narration.");
  if (isTopic(params) && params.voiceMode === "file") throw new Error("Enter the uploaded voiceover transcript.");
  const library = params.artworkChoices ?? Object.entries(animeMoves("coach", "chalkgym")).map(([id,m]) => [id,m.description]);
  return `Storyboard a polished short gym lesson in a tactile miniature weight room. Return JSON {"scenes":[...],"assets":[]}.
${isTopic(params) ? "Write original narration in 6–12 beats. Open with a specific puzzle or decision. Give a concrete worked example and return to it in the payoff. Write one narration string in each scene." : "Create exactly one scene for each supplied paragraph. The studio already has these words; preserve every paragraph."}
Each scene: {"view":"rack","title":"short teaching headline","exercise":"squat","reps":[0,3],"plates":1,"effect":"anatomy","cue":"spoken word"}. Use fields only when meaningful. title max 55, detail max 140, source max 95, unit max 18, labels max 4 short strings. Write all visible strings in the narration language. cue is an exact spoken word or phrase that triggers the reveal.
rack: articulated exercise and rolling count; reps=[start,end], counts completed reps only. Optional effect anatomy, stack (successive loads), stall (failed attempt, keep count unchanged), or ghost (show effort). log: growing chalk training log; values are completed reps in successive sessions (up to 16), each row at one lockout. labels=[row name, load column, reps column] name the rows and columns: use e.g. ["Set","Load","Reps"] for sets within one workout, since the default rows read "Session". For repeated log/rack beats optionally give marks=[exact successive spoken words] to time each new lockout. For log and graph use loads=[plate counts for each session] when a load changes; keep length equal to values. Reuse earlier entries in a continuing log. load: magnifier of a small plate sliding onto the sleeve. plates=1..5 total. graph: draw the supplied values as a chalk trend and load steps. paper: evidence card, title is a real study name/short title, detail is a supported finding, source is the supplied citation. cohort: values=[number of participants], one miniature per participant (max 100). calendar: values=[first week,last week], animate elapsed weeks. Optional sessions=number of training days per week (0–7) when specified. compare: two lifters, labels=[left,right], values=[left number,right number]. results: same two labels and measured values, unit optional, effect scan for a schematic muscle measurement or strength for a barbell, source optional. phone: optional save/review end card using a scrolling lesson on a held phone. Use only when the ending fits.
Anatomy, repetitions, plates and camera are animated by the renderer. Link shots with an actual numerical or visual change. Use one idea at a time. Invent no scientific claims, study names, measurements or sample sizes. Use paper/cohort/results for sourced material only. Illustrative training numbers must be described as examples. Never assume a squat demonstrates another exercise. Built-in exercises: squat (back squat), calf-raise (standing), hold (static standing). Additional cached exercises: ${JSON.stringify(library)}.
Narrate only actions a scene can show: the coach cannot rack or unrack the bar, walk, load or strip plates or pick equipment up, so don't make those spoken instructions the moment of a shot ("Rack it", "grab the bar").
Build the reel from the studio scenes above (rack, log, load, graph, compare, calendar and the rest): they are the style. Most beats show the coach at the rack doing or resting between the movement. Put one or two explanatory beats on the chalk board (log or graph) where a set of numbers explains the point better than a lift, such as reps after different rests or a progression over sessions; don't put every beat on the board. For a rest or a held pose with nothing counted, set reps=[0,0]: the panel then shows only the title. An illustration shows artwork as a card over the room, so use it for at most ${MAX_ILLUSTRATIONS} scenes and never for the opening scene, and only for a point no studio scene can show (an anatomical marker, a teaching diagram, a gravity arrow).
Reuse a matching built-in or cached exercise. For every required exercise missing from that library, you must request its movement in assets, each {"id":"lowercase-english-slug","description":"equipment, view and accurate start/middle/end poses"}, then use that exact ID in exercise. Use view="illustration" with exercise set to a kind="illustration" asset ID (or kind="sequence" for changing diagrams) when an exact anatomical marker, teaching diagram or gravity arrow is essential. This displays the artwork alone, with a timed reveal for a sequence. Describe the exact region or mechanism in the asset request. The detail field cannot draw an overlay on generated movements. For a rack shot with a movement strip, set phase="start", "middle", or "end" to move from the previous shot’s pose and hold. Set fromPhase for an explicit starting pose; set it equal to phase for a stationary cut. Choose the exact word when the lifter should arrive as cue. Set reps=[previous completed count,next completed count], advancing only when a whole rep finishes. A spoken count of one during a hold is not a finished rep. Set rackVisible=false for free-standing dumbbell demonstrations. Omit phase for a repeated exercise cycle. Reuse between scenes. Keep muscle highlights out of movement assets. Use the anatomy effect only on supported built-in exercises when the narration calls for it.
For a rack shot that finishes one repetition from a held position, set fromPhase="middle" or "end", reps=[previous count,previous count plus one], using an existing movement strip. Omit phase, curl, effect and marks. The renderer starts there, reaches the end of the movement and counts upon returning to the start.
${rulePrompt(rules)}
Language: ${params.sourceLanguage || "match input"}. Direction: ${String(params.idea || "").slice(0,1500)}. Visual plan: ${params.plotMode === "off" ? "" : String(params.plot || "").slice(0,6000)}. ${params.extra || ""}
${isTopic(params) ? "Topic" : "Narration paragraphs"}: ${JSON.stringify(isTopic(params) ? params.text.trim() : sourceLines(params))}`;
}
export function parseGymBoard(answer, params, rules = approvals({...params, theme:"chalkgym"}), draftId, skippedRules) {
  const raw = String(answer).trim();
  const data = JSON.parse(raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw);
  const topic = isTopic(params), lines = topic ? [] : sourceLines(params);
  if (!Array.isArray(data?.scenes) || !data.scenes.length || (topic ? data.scenes.length > 20 : data.scenes.length !== lines.length))
    throw new Error(topic ? "Provide 1–20 narrated beats." : `Expected ${lines.length} gym scenes, one per paragraph.`);
  const selected = selectBoard(data, topic ? data.scenes.map(s => s?.narration) : lines, rules, skippedRules);
  const cached = storyboardMoves("coach","chalkgym",draftId);
  const available = new Set([...exercises,...Object.keys(cached)]);
  const requested = data.assets ?? [];
  if (!Array.isArray(requested) || requested.length > data.scenes.length) throw new Error("Request only assets used in the storyboard.");
  const assets = [];
  for (const item of requested) {
    if (!moveId(item?.id)) throw new Error("Invalid exercise ID.");
    if (available.has(item.id)) throw Error("Existing exercise ID "+item.id+". Reuse it directly or request a distinct ID for a new design.");
    const description = label(item.description,900);
    if (!description) throw new Error("Choose an available exercise or describe the missing movement.");
    const kind=item.kind??"movement";
    if (!["movement","illustration","sequence"].includes(kind)) throw Error("Unknown Gym asset kind.");
    available.add(item.id); assets.push({id:item.id, description, kind});
  }
  // A reel of illustration cards loses the room, the coach and the chalk log that make the style (seen 2026-12-07:
  // a rest-time reel drawn entirely as framed pictures). Longer reels must carry the story in studio scenes.
  if (data.scenes.length >= 3) {
    const cards = data.scenes.filter(s => s?.view === "illustration").length;
    if (data.scenes[0]?.view === "illustration") throw Error("Open with a studio scene (rack, log, load or graph), not an illustration.");
    if (cards > MAX_ILLUSTRATIONS) throw Error(`Use at most ${MAX_ILLUSTRATIONS} illustration scenes (found ${cards}); show examples with the coach at the rack and the numbers on the chalk log, compare or graph.`);
  }
  const shots = data.scenes.map((r,i) => {
    if (!r || !views.includes(r.view)) throw new Error("Unknown gym scene type.");
    const title = label(r.title,55);
    if (!title) throw new Error("Give each scene a short title.");
    const shot = {view:r.view,title};
    if (topic) {
      const speech = label(r.narration,500);
      if (!speech) throw new Error("Each beat needs narration.");
      lines.push(speech);
    }
    for (const [key,max] of [["detail",140],["source",95],["unit",18],["cue",60]]) {
      const s = label(r[key],max);
      if (s && (key !== "cue" || lines[i].toLowerCase().includes(s.toLowerCase()))) shot[key]=s;
    }
    if (r.exercise != null) {
      if (!available.has(r.exercise)) throw new Error("Select or request a supported exercise.");
      shot.exercise=r.exercise;
    }
    const imageKind=cached[r.exercise] ? (cached[r.exercise].kind??(cached[r.exercise].frames===1?"illustration":"movement")) : assets.find(a=>a.id===r.exercise)?.kind;
    if ((r.view==="illustration") !== (["illustration","sequence"].includes(imageKind))) throw Error("Use an illustration asset only in an illustration shot.");
    if(r.fromPhase!=null && r.phase==null) {
      if (r.view!=="rack" || imageKind!=="movement" || !["start","middle","end"].includes(r.fromPhase) ||
          (r.curl && r.curl!=="full-rep") || r.effect || r.marks)
        throw Error("Start a counted return on a registered rack movement using fromPhase and a single rep.");
      shot.fromPhase=r.fromPhase;
    } else if(r.phase!=null){
      const phases=["start","middle","end"];
      if(r.view!=="rack" || imageKind!=="movement" || !phases.includes(r.phase) || r.curl || (r.fromPhase!=null && !phases.includes(r.fromPhase)))throw Error("Choose a supported held pose for this movement.");
      shot.phase=r.phase;
      const previous=data.scenes[i-1];
      const from=r.fromPhase ?? (previous?.view==="rack" && previous.exercise===r.exercise ? previous.phase : undefined);
      if (phases.includes(from) && from!==r.phase) shot.fromPhase=from;
    }
    if (r.view==="rack" && imageKind==="movement" && (r.rackVisible===false || (shot.phase && r.rackVisible!==true))) shot.rackVisible=false;
    if (r.effect==="anatomy" && imageKind) throw Error("Generated exercises need a separate targeted teaching illustration for anatomy.");
    if (r.effect != null && effects.includes(r.effect)) shot.effect=r.effect;
    if (!shot.effect && ["log","compare","results"].includes(r.view)) shot.neutral=true;
    if (r.sessions != null) shot.sessions=numbers([r.sessions],1,7)[0];
    if (r.plates != null) shot.plates=numbers([r.plates],1,5)[0];
    if (r.reps != null) {
      const reps=numbers(r.reps,2,100);
      if (reps.length!==2 || reps[1]<reps[0]) throw new Error("Use an ascending [start,end] rep range.");
      if (shot.phase) {
        const previous=data.scenes[i-1];
        const previousCount=previous?.reps?.[1];
        if (shot.fromPhase && previous?.exercise===shot.exercise && previous.phase===shot.fromPhase &&
            reps[0]===reps[1] && previousCount===reps[1]-1) reps[0]=previousCount;
        if (reps[1]-reps[0]>Number(Boolean(shot.fromPhase))) throw Error("A held pose counts only a single completed movement on arrival.");
      }
      shot.reps=reps;
    }
    if (shot.fromPhase && !shot.phase && (!shot.reps || shot.reps[1]-shot.reps[0]!==1))
      throw Error("A movement returning from a held position counts one repetition.");
    if (shot.phase && !shot.reps) {
      const previous=data.scenes[i-1];
      const count=previous?.exercise===shot.exercise && Number.isInteger(previous.reps?.[1]) ? previous.reps[1] : 0;
      shot.reps=[count,count];
    }
    if (r.labels != null) {
      if (!Array.isArray(r.labels) || r.labels.length>4) throw new Error("Use up to four short labels.");
      shot.labels=r.labels.map(v=>label(v,30)).filter(Boolean);
    }
    if (r.marks != null) {
      if (!Array.isArray(r.marks) || r.marks.length>16) throw new Error("Use up to sixteen spoken rep cues.");
      const marks=r.marks.map(v=>label(v,50));
      if (marks.every(v=>v && lines[i].toLowerCase().includes(v.toLowerCase()))) shot.marks=marks;
    }
    if (r.loads != null) {
      shot.loads=numbers(r.loads,16,5);
      if (shot.loads.length!==r.values?.length) throw new Error("Supply one load level per session.");
    }
    if (r.values != null) shot.values=numbers(r.values,16,5000,r.view!=="results" && r.view!=="graph");
    const count=shot.values?.length || 0;
    if (["log","graph","cohort","calendar","compare","results"].includes(r.view) && !count) throw new Error("Supply values for " + r.view);
    if (["compare","results","calendar"].includes(r.view) && count!==2) throw new Error("Supply two values for " + r.view);
    if (r.view==="calendar" && (shot.values[1]<shot.values[0] || shot.values[1]>104)) throw new Error("Use an ascending week range up to 104.");
    if (r.view==="cohort" && (count!==1 || shot.values[0]<1 || shot.values[0]>100)) throw new Error("Supply a cohort size from 1 to 100.");
    if (r.view==="paper" && !shot.source) throw new Error("An evidence card needs a citation.");
    if (selected[i]) {
      const treatment = treatmentOf(r, "chalkgym");
      if (treatment) shot.treatment = treatment;
      if (r.curl != null) {
        if (shot.view !== "rack" || shot.exercise !== "standing-dumbbell-curl" || !["half-hold","full-rep"].includes(r.curl))
          throw Error("Choose a supported dumbbell curl.");
        if (!Number.isFinite(r.finishAt) || r.finishAt < .2 || r.finishAt > .95) throw Error("Invalid curl timing.");
        shot.curl = r.curl;
        if (selected[i].shot.jointedCurl === true) {
          if (!supportsJointedCurl(cached[shot.exercise])) throw Error("The jointed curl needs its registered side-view coach.");
          shot.jointedCurl = true;
        }
        shot.finishAt = r.finishAt;
        const start = shot.reps?.[0] ?? 0;
        shot.reps = [start, start + Number(r.curl === "full-rep")];
        delete shot.marks;
        delete shot.effect;
      }
    }
    return shot;
  });
  if (assets.some(a=>!shots.some(s=>s.exercise===a.id))) throw new Error("Remove unused generated movements.");
  const code='import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\nimport { ChalkGym, type GymShot } from "../src/chalkgym";\n\nconst shots: GymShot[] = '+JSON.stringify(shots,null,2)+';\n\nexport const Scene: FC<BaseProps> = (props) => <ChalkGym {...props} shots={shots} />;\n';
  return {code,text:lines.join("\n\n"),assets,shots,matches:lines.map((_,i)=>selected[i]?.when || selected[i]?.phrase || null)};
}
