import { splitText } from "../pipeline/segments.js";
import { animeMoves, moveId, storyboardMoves, DESIGN_ASK, DESIGN_MAX } from "../anime-moves.js";
import { priorRows, supportsJointedCurl, muscleMap } from "../../src/chalkgym/timeline.ts";

import support from "../../shared/motion-support.json" with { type: "json" };
import { approvals, rulePrompt, selectBoard, treatmentOf } from "../motion-lab/rules.js";

const { views, exercises, effects } = support.gym;
const MAX_ILLUSTRATIONS = 2;
// Which scene shows which kind of passage. The storyboard writer and the artwork planner follow the same text.
export const gymComposition = `Build the reel from the studio scenes above (rack, log, load, graph, compare, calendar and the rest): they are the style. Choose per passage from what it says. A passage about doing something (a lift, a rep, a rest between sets) shows the coach at the rack. A passage that names the muscles an exercise works shows them on the board's muscle map (muscles), with the coach doing the exercise beside it. A passage whose point is numbers or a comparison (sets getting shorter as the load rises, percentages, reps after different rests, a progression over sessions) shows it on the chalk board (log or graph) in that same passage, because each passage must show its own point. Most reels mix the two; a reel that is all board or all coach usually means a passage was given the wrong scene. A reel of four or more passages shows the coach doing the exercise in at least two of them: a rack shot, or a log, load, graph or muscles scene with exercise set so he lifts beside the board. For a rest or a held pose with nothing counted, set reps=[0,0]: the panel then shows only the title. An illustration shows artwork as a card over the room, so use it for at most ${MAX_ILLUSTRATIONS} scenes and never for the opening scene, and only for a point no studio scene can show (an anatomical marker, a teaching diagram, a gravity arrow). Never draw a training log, table, list of sets or flowchart as artwork: the card is small and its writing is unreadable, so put sets and loads on the log. A drawn movement is three still poses played in order: it shows positions, not speed, so no scene can show how fast a rep moves. Request a new movement only as one standard exercise done cleanly, in side view, with ordinary equipment: show a fault, a variation in form, a comparison or a numbers difference on the board (log, compare, labels) or a single illustration card, never as a special drawing; a movement never handles the rack, plates or other props.`;
// Same matching as cue() in src/kit/core/captions.tsx: the first word of a mark, by word prefix, first occurrence.
const spokenWord = w => w.toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu,"");
function spokenIndex(text, mark) {
  const q = spokenWord(mark.trim().split(/\s+/)[0] ?? "");
  if (!q) return -1;
  return text.split(/\s+/).map(spokenWord).findIndex(n => n && (n.startsWith(q) || (q.length>=5 && n.startsWith(q.slice(0,-2)))));
}
export const sourceLines = params => {
  const lines = splitText(params.text, true);
  if (params.keepBeats || lines.length !== 1) return lines;
  return lines[0].split(/(?<=[.!?…])\s+|(?<=[。！？])(?=\S)/u).filter(Boolean);
};
const isTopic = params => params.gymFromTopic && !params.part;
// A drawing request that colors, shades or marks a muscle (but not one that only says no highlights, and not a posture
// line on the back or a depth line at the thigh: "back" and "thigh" alone name body parts, not muscles).
const muscleWords = String.raw`(?:muscles?|chest|pecs?|pectorals?|delts?|deltoids?|biceps|triceps|forearms?|abs|abdominals?|obliques?|traps|trapezius|lats|latissimus|glutes?|gluteus|gluteals?|quads?|quadriceps|hamstrings?|adductors?|inner thighs?|calf|calves|rotator cuff)`;
const markWords = String.raw`(?:highlight(?:ed|s|ing)?|shaded|shading|tinted|glow(?:s|ing)?|colou?red|cutaway|fibers?|emphasi[sz]ed)`;
const markedNear = new RegExp(String.raw`\b${markWords}\b[^.;]{0,40}\b${muscleWords}\b|\b${muscleWords}\b[^.;]{0,40}\b${markWords}\b`, "i");
const markedMuscle = description => description.split(/(?<=[.;:!?])\s+/).some(sentence =>
  markedNear.test(sentence) && !/\b(no|without|never|not|avoid)\b[^.]*\b(highlight|shad|tint|glow|colou?r|cutaway|fiber|emphasi)/i.test(sentence));
const label = (v, max, what = "Chalkboard text") => {
  if (v == null) return undefined;
  // Name the text and the limit so the writer can shorten the right field.
  if (typeof v !== "string") throw new Error(`${what} must be a string, found ${JSON.stringify(v).slice(0,60)}.`);
  if (v.trim().length > max) throw new Error(`${what} over ${max} characters (${v.trim().length}): “${v.trim().slice(0,80)}”. Shorten it.`);
  return v.trim() || undefined;
};
const numbers = (v, maxLength, max, integer = true, name = "numbers") => {
  if (!Array.isArray(v) || !v.length || v.length > maxLength ||
      !v.every(n => Number.isFinite(n) && n >= 0 && n <= max && (!integer || Number.isInteger(n))))
    throw new Error(`${name} must be ${maxLength===1?"one":`a list of 1 to ${maxLength}`} ${integer?"whole ":""}number${maxLength===1?"":"s"} from 0 to ${max}; found ${JSON.stringify(v)?.slice(0,80)}.`);
  return v;
};
export function gymPrompt(params, rules = approvals({...params, theme:"chalkgym"})) {
  if (!params.text?.trim() || params.text.length > (isTopic(params) ? 1500 : 20000)) throw new Error("Enter a gym topic or narration.");
  if (isTopic(params) && params.voiceMode === "file") throw new Error("Enter the uploaded voiceover transcript.");
  const library = params.artworkChoices ?? Object.entries(animeMoves("coach", "chalkgym")).map(([id,m]) => [id,m.description]);
  return `Storyboard a polished short gym lesson in a tactile miniature weight room. Return JSON {"scenes":[...],"assets":[]}.
${isTopic(params) ? "Write original narration in 6–12 beats. Open with a specific puzzle or decision. Give a concrete worked example and return to it in the payoff. Write one narration string in each scene." : "Create exactly one scene for each supplied paragraph. The studio already has these words; preserve every paragraph."}
Each scene: {"view":"rack","title":"short teaching headline","exercise":"back-squat","reps":[0,3],"plates":1,"effect":"anatomy","cue":"spoken word"}. Use fields only when meaningful. title max 55, detail max 140, source max 95, unit max 18, labels max 4 short strings. Write all visible strings in the narration language. cue is an exact spoken word or phrase that triggers the reveal.
rack: articulated exercise and rolling count; reps=[start,end], counts completed reps only. Optional effect anatomy, stack (successive loads), stall (failed attempt, keep count unchanged), or ghost (show effort). log: growing chalk training log; values are completed reps in successive sessions (up to 16), each row at one lockout. labels=[row name, load column, reps column] name the rows and columns: use e.g. ["Set","Load","Reps"] for sets within one workout, since the default rows read "Session". For repeated log/rack beats optionally give marks=[exact successive spoken words] to time each new lockout. For log and graph use loads=[plate counts for each session] when a load changes; keep length equal to values. When the narration names each row's load (a warm-up ramp, kilograms, percentages, "empty bar"), give the log loadLabels=[that load in up to 12 characters, e.g. "Bar","40 kg","70%"], one per row like values: the load column then writes them instead of plate icons. Then set marks to the spoken word that starts each new row, a different word for each row, in spoken order, so every row appears as it is said. A log that continues the previous log keeps its rows on the board: give marks only for the rows it adds, or one mark for every row to write the whole log again. Reuse earlier entries in a continuing log. load: magnifier of a small plate sliding onto the sleeve. plates=1..5 total. graph: draw the supplied values as a chalk trend and load steps. muscles: a chalk muscle map on the board (front and back body outlines); highlight=[1 to 4 muscles from ${Object.keys(muscleMap).join(", ")}] fill in gold one after another and are named under the map; optional marks=[one spoken word per highlighted muscle, in spoken order] fill each muscle as it is said, and optional labels=[a name per muscle in the narration's language]. Set exercise to a drawn movement so the coach does the exercise beside the map. Use it whenever a passage names the muscles an exercise works: it is the only way to show muscles. paper: evidence card, title is a real study name/short title, detail is a supported finding, source is the supplied citation. cohort: values=[number of participants], one miniature per participant (max 100). calendar: values=[first week,last week], animate elapsed weeks (use the same number twice, e.g. [2,2], to show one week). Optional sessions=number of training days per week (0–7) when specified, and labels=[one short name per training day, up to 9 characters, e.g. "Upper","Lower","Full"] written under each day, with optional marks=[one spoken word per day label, in spoken order] so each appears as it is said; days with the same label share a color. The calendar cannot name a whole week (deload, normal): put named weeks or phases in the log. compare: two lifters, labels=[left,right], values=[left number,right number]. results: same two labels and measured values, unit optional, effect scan for a schematic muscle measurement or strength for a barbell, source optional. phone: optional save/review end card using a scrolling lesson on a held phone. Use only when the ending fits.
Anatomy, repetitions, plates and camera are animated by the renderer. Link shots with an actual numerical or visual change. Use one idea at a time. Invent no scientific claims, study names, measurements or sample sizes. Use paper/cohort/results for sourced material only. Illustrative training numbers must be described as examples. Never assume a squat demonstrates another exercise. Every scene that shows the coach uses a drawn movement: a rack scene must set exercise to one, and log, load or graph scenes may set one so he lifts beside the board (without it he stands still beside it). There is no built-in puppet; squat, calf-raise and hold are not available. Drawn exercises in the library: ${JSON.stringify(library)}.
Narrate only actions a scene can show: the coach cannot rack or unrack the bar, walk, load or strip plates or pick equipment up, so don't make those spoken instructions the moment of a shot ("Rack it", "grab the bar").
${gymComposition}
Reuse a matching built-in or cached exercise. For every required exercise missing from that library, you must request its movement in assets, each {"id":"lowercase-english-slug","description":"equipment, view and accurate start/middle/end poses"}, then use that exact ID in exercise. Use view="illustration" with exercise set to a kind="illustration" asset ID (or kind="sequence" for changing diagrams) when an exact anatomical marker, teaching diagram or gravity arrow is essential. This displays the artwork alone, with a timed reveal for a sequence. Describe the exact region or mechanism in the asset request. The detail field cannot draw an overlay on generated movements. For a rack shot with a movement strip, set phase="start", "middle", or "end" to move from the previous shot’s pose and hold. Set fromPhase for an explicit starting pose; set it equal to phase for a stationary cut. Choose the exact word when the lifter should arrive as cue. Set reps=[previous completed count,next completed count], advancing only when a whole rep finishes. A spoken count of one during a hold is not a finished rep. Set rackVisible=false for free-standing dumbbell demonstrations. Omit phase for a repeated exercise cycle. Reuse between scenes. Keep muscle highlights out of movement assets. Show which muscles work with a muscles scene, never with an illustration: muscle markings in generated artwork fail their check; the anatomy effect is not available on drawn movements.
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
  const available = new Set(Object.keys(cached));
  const requested = data.assets ?? [];
  if (!Array.isArray(requested) || requested.length > data.scenes.length) throw new Error("Request only assets used in the storyboard.");
  const assets = [];
  for (const item of requested) {
    if (!moveId(item?.id)) throw new Error("Invalid exercise ID.");
    if (available.has(item.id)) throw Error("Existing exercise ID "+item.id+". Reuse it directly or request a distinct ID for a new design.");
    const description = label(item.description,DESIGN_MAX,`Drawing description for ${item.id} (aim for ${DESIGN_ASK} characters)`);
    if (!description) throw new Error("Choose an available exercise or describe the missing movement.");
    const kind=item.kind??"movement";
    if (!["movement","illustration","sequence"].includes(kind)) throw Error("Unknown Gym asset kind.");
    // Generated muscle markings failed their check in five reels (2026-12-07); the board's muscle map draws them exactly.
    if (markedMuscle(description))
      throw Error(`Asset ${item.id} asks for highlighted or marked muscles. Draw no muscle markings in artwork: show the muscles in a muscles scene (highlight=[...]) with the coach lifting beside it, and keep any drawing for the movement or position alone.`);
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
    try { return readScene(r,i); }
    catch (e) {
      if (!/^Passage \d/.test(e.message)) e.message = `Passage ${i+1} (${typeof r?.view==="string" ? r.view : "no view"}): ${e.message}`;
      throw e;
    }
  });
  function readScene(r,i) {
    if (!r || !views.includes(r.view)) throw new Error(`Unknown gym scene type ${JSON.stringify(r?.view)}; use one of ${views.join(", ")}.`);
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
    if (exercises.includes(r.exercise)) throw Error(`The built-in puppet exercise "${r.exercise}" is retired. Request or reuse a drawn movement for the coach.`);
    if (r.view === "rack" && r.exercise == null) throw Error("A rack scene shows the coach: set exercise to a drawn movement.");
    if (r.exercise != null) {
      if (!available.has(r.exercise)) throw new Error("Select or request a supported exercise.");
      shot.exercise=r.exercise;
    }
    const imageKind=cached[r.exercise] ? (cached[r.exercise].kind??(cached[r.exercise].frames===1?"illustration":"movement")) : assets.find(a=>a.id===r.exercise)?.kind;
    if ((r.view==="illustration") !== (["illustration","sequence"].includes(imageKind)))
      throw Error(r.view==="illustration"
        ? `An illustration shot shows a card, but ${r.exercise ?? "its exercise"} is a ${imageKind ?? "missing"} drawing: point it at an illustration or sequence drawing, or request one with kind "illustration" or "sequence".`
        : `${r.exercise} is a ${imageKind} card: show it in an illustration shot, or use a drawn movement for this ${r.view} scene.`);
    if(r.fromPhase!=null && r.phase==null) {
      if (r.view!=="rack" || imageKind!=="movement" || !["start","middle","end"].includes(r.fromPhase) ||
          (r.curl && r.curl!=="full-rep") || r.effect || r.marks)
        throw Error("Start a counted return on a registered rack movement using fromPhase and a single rep.");
      shot.fromPhase=r.fromPhase;
    } else if(r.phase!=null){
      const phases=["start","middle","end"];
      // Each slip is named: "Choose a supported held pose" three times in a row cost a reel, the writer never
      // learning that phase belongs to rack scenes (2026-12-07).
      if(r.view!=="rack")throw Error(`phase holds a pose in a rack scene only: remove phase${r.fromPhase!=null?" and fromPhase":""} from this ${r.view} scene, or make it a rack scene.`);
      if(imageKind!=="movement")throw Error(`phase holds one pose of a drawn movement, and ${r.exercise??"this scene's exercise"} is ${imageKind?"a "+imageKind+" drawing":"not drawn"}: remove phase.`);
      if(!phases.includes(r.phase))throw Error(`phase is "start", "middle" or "end", not ${JSON.stringify(r.phase)}.`);
      if(r.curl)throw Error("A held pose does not move: remove curl from this scene, or remove phase to play the movement.");
      if(r.fromPhase!=null && !phases.includes(r.fromPhase))throw Error(`fromPhase is "start", "middle" or "end", not ${JSON.stringify(r.fromPhase)}.`);
      shot.phase=r.phase;
      const previous=data.scenes[i-1];
      const from=r.fromPhase ?? (previous?.view==="rack" && previous.exercise===r.exercise ? previous.phase : undefined);
      if (phases.includes(from) && from!==r.phase) shot.fromPhase=from;
    }
    if (r.view==="rack" && imageKind==="movement" && (r.rackVisible===false || (shot.phase && r.rackVisible!==true))) shot.rackVisible=false;
    if (r.effect==="anatomy" && imageKind) throw Error("Generated exercises need a separate targeted teaching illustration for anatomy.");
    if (r.effect != null && effects.includes(r.effect)) shot.effect=r.effect;
    if (!shot.effect && ["log","compare","results"].includes(r.view)) shot.neutral=true;
    if (r.sessions != null) shot.sessions=numbers([r.sessions],1,7,true,"sessions")[0];
    if (r.plates != null) shot.plates=numbers([r.plates],1,5,true,"plates")[0];
    if (r.reps != null) {
      const reps=numbers(r.reps,2,100,true,"reps");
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
      if (!Array.isArray(r.labels) || r.labels.length>(r.view==="calendar"?7:4)) throw new Error(r.view==="calendar" ? "Give a calendar up to seven day labels." : "Use up to four short labels.");
      shot.labels=r.labels.map(v=>label(v,30)).filter(Boolean);
    }
    if (r.marks != null) {
      if (!Array.isArray(r.marks) || r.marks.length>16) throw new Error("Use up to sixteen spoken rep cues.");
      const marks=r.marks.map(v=>label(v,50));
      if (marks.every(v=>v && lines[i].toLowerCase().includes(v.toLowerCase()))) shot.marks=marks;
      else if (r.view==="log") throw Error(`Passage ${i+1}: every log mark must be words spoken in that passage.`);
    }
    if (r.view==="muscles") {
      const known=Object.keys(muscleMap), lit=r.highlight;
      if (!Array.isArray(lit) || !lit.length || lit.length>4 || !lit.every(h=>known.includes(h)) || new Set(lit).size!==lit.length)
        throw Error(`A muscles scene highlights 1 to 4 different muscles from ${known.join(", ")}; found ${JSON.stringify(lit)?.slice(0,90)}.`);
      shot.highlight=[...lit];
      if (shot.labels && shot.labels.length!==lit.length) throw Error("Give a muscles scene one label per highlighted muscle, or none for the standard names.");
      if (r.marks != null) {
        const at=(shot.marks??[]).map(mark=>spokenIndex(lines[i],mark));
        if (at.length!==lit.length || at.some((p,j)=>p<0 || (j>0 && p<=at[j-1])))
          throw Error("Give a muscles scene one mark per highlighted muscle: a different word spoken in its passage for each, in spoken order, or no marks.");
      }
    } else if (r.highlight != null) throw Error("Only a muscles scene takes highlight.");
    if (r.view==="calendar" && shot.labels) {
      if (shot.labels.length!==shot.sessions || shot.labels.some(l=>l.length>9))
        throw Error(`Give a calendar one day label per training day (sessions=${shot.sessions ?? "missing"}), each up to 9 characters, e.g. ["Upper","Lower","Upper"].`);
      if (r.marks != null) {
        const at=(shot.marks??[]).map(mark=>spokenIndex(lines[i],mark));
        if (at.length!==shot.labels.length || at.some((p,j)=>p<0 || (j>0 && p<=at[j-1])))
          throw Error("Give a calendar one mark per day label: a different word spoken in its passage for each, in spoken order, or no marks.");
      }
    }
    if (r.loads != null) {
      shot.loads=numbers(r.loads,16,5,true,"loads (plate levels)");
      if (shot.loads.length!==r.values?.length) throw new Error("Supply one load level per session.");
    }
    if (r.loadLabels != null) {
      if (r.view!=="log" || !Array.isArray(r.loadLabels) || r.loadLabels.length!==r.values?.length ||
          !r.loadLabels.every(v=>typeof v==="string" && v.trim() && v.trim().length<=12))
        throw Error("Give a log one loadLabels entry per row (same length as values), each up to 12 characters.");
      shot.loadLabels=r.loadLabels.map(v=>v.trim());
    }
    if (r.values != null) shot.values=numbers(r.values,16,5000,r.view!=="results" && r.view!=="graph","values");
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
  }
  // The renderer writes a log row on the first spoken word of its mark (its first occurrence) and keeps the rows of a log
  // it continues. Rows whose marks it cannot place all appear at once, which the frame check rejects every time.
  shots.forEach((shot,i)=>{
    if (shot.view!=="log" || !shot.marks) return;
    const rows=shot.values.length, prior=priorRows(shots,i), fresh=rows-prior;
    if (shot.marks.length!==fresh) throw Error(`Passage ${i+1}: give the log one mark per row it writes: ${fresh} new row${fresh===1?"":"s"}`+
      (prior ? ` (its first ${prior} ${prior===1?"row is":"rows are"} already on the board from the previous log), or ${rows} marks to write every row again` : "")+
      `. Found ${shot.marks.length}.`);
    const at=shot.marks.map(mark=>spokenIndex(lines[i],mark));
    if (at.some((p,j)=>p<0 || (j>0 && p<=at[j-1])))
      throw Error(`Passage ${i+1}: start each log mark with a different spoken word, in spoken order; the board writes a row when the first word of its mark is first said.`);
  });
  // Repairs tend to trade his lifts for board text, which the frame check reads more easily, until the coach only
  // stands beside the board (seen 2026-12-07). The style mixes the two, so a full reel keeps him lifting.
  const kindOf=id=>cached[id] ? (cached[id].kind??(cached[id].frames===1?"illustration":"movement")) : assets.find(a=>a.id===id)?.kind;
  const lifting=shots.filter(s=>s.view!=="illustration" && s.exercise && kindOf(s.exercise)==="movement").length;
  if (shots.length>=4 && lifting<2) throw Error(`Show the coach doing the exercise in at least 2 scenes (found ${lifting}): a rack shot, or a log, load, graph or muscles scene with exercise set to a drawn movement so he lifts beside the board.`);
  // A request no shot uses is dropped, not refused, as in a repair patch: refusing it costs a storyboard rewrite.
  const used=assets.filter(a=>shots.some(s=>s.exercise===a.id));
  const code='import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\nimport { ChalkGym, type GymShot } from "../src/chalkgym";\n\nconst shots: GymShot[] = '+JSON.stringify(shots,null,2)+';\n\nexport const Scene: FC<BaseProps> = (props) => <ChalkGym {...props} shots={shots} />;\n';
  return {code,text:lines.join("\n\n"),assets:used,shots,matches:lines.map((_,i)=>selected[i]?.when || selected[i]?.phrase || null)};
}
