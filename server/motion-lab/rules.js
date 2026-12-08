// An approval belongs to one immutable revision, one character and one spoken beat.
// Matching the entire beat keeps incidental mentions and negations out of automatic reels.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.js";
import support from "../../shared/motion-support.json" with { type: "json" };

export const labRoot = () => path.resolve(process.env.STUDIO_MOTION_LAB_DIR || path.join(ROOT, ".motion-lab"));
export const beatKey = text => String(text).normalize("NFKC").toLowerCase().replace(/[\p{P}\s]+/gu, " ").trim();
export const characterFor = p => p.theme === "chalkgym" ? "coach" : p.animeCharacter || "ren";
export function approvals(params, manual = false) {
  const folder = path.join(labRoot(), "rules");
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(name => name.endsWith(".json")).map(name =>
    JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"))).filter(r =>
      r.style === params.theme && r.character === characterFor(params) && (r.automatic === false) === manual);
}
export function matchRule(rules, text) {
  const key = beatKey(text);
  return rules.find(rule => beatKey(rule.phrase) === key);
}
export function rulePrompt(rules) {
  if (!rules.length) return "";
  return "\nMotion Lab approvals. Exact example beats use their approved shots. For a different beat you may select an approval ONLY when its narration condition applies. " +
    "Set variantId to its ID. Supply timing for each approved direction (on/occurrence and until/untilOccurrence) on the same action and target, keeping the list order. Supply timing cues (cue, lowerOn, riseOn, motionOn, motionEnd, repsOn or marks as applicable) using words actually spoken in that beat. " +
    "Use the narration language for the headline. The approved visual settings and artwork come from Studio. Other beats use the normal storyboard.\n" +
    JSON.stringify(rules.map(r => ({example:r.phrase, shot:r.shot, ...(r.when?{condition:r.when,id:r.revision}: {})})));
}

// Only the trusted selection path can attach these optional render properties.
// A model response on its own cannot turn on experimental motions.
export function treatmentOf(shot, style) {
  const t = shot.treatment;
  if (!t) return undefined;
  const layers = style === "chalkgym" ? support.gym.layers : support.anime.layers;
  const result = {};
  if (["dynamic", "calm"].includes(t.motion)) result.motion = t.motion;
  if (style === "anime" && ["amber", "blue"].includes(t.palette)) result.palette = t.palette;
  if (layers.includes(t.layer) && ["rise", "fade", "settle"].includes(t.entrance)) {
    if (!Number.isFinite(t.seconds) || t.seconds < .15 || t.seconds > 2) throw Error("Entrance must last 0.15–2 seconds.");
    Object.assign(result, { layer:t.layer, entrance:t.entrance, seconds:t.seconds });
  }
  return Object.keys(result).length ? result : undefined;
}

export function selectBoard(data, lines, rules, skippedRows) {
  if (!rules.length || !Array.isArray(data?.scenes)) return [];
  const selected = lines.map((line,i) => {
    if (skippedRows?.has(i)) return undefined;
    const exact=matchRule(rules,line), id=data.scenes[i]?.variantId;
    if (exact || !id) return exact;
    const semantic=rules.find(rule=>rule.when && rule.revision===id);
    if (!semantic) throw Error("Choose a variantId from the listed narration conditions.");
    return semantic;
  });
  if (selected.some(Boolean)) {
    const replaced = new Set();
    data.scenes = data.scenes.map((scene, index) => {
      const rule=selected[index];
      if (!rule) return scene;
      replaced.add(scene?.asset ?? scene?.exercise);
      const shot={...rule.shot,narration:scene?.narration};
      if (beatKey(lines[index])!==beatKey(rule.phrase)) {
        const heading=rule.style==="anime"?"heading":"title";
        if (shot.directions?.length && scene.directions) {
          if (scene.directions.length!==shot.directions.length) throw Error("Keep the approved direction sequence.");
          shot.directions=shot.directions.map((d,i)=>{
            const next=scene.directions[i];
            if (next?.kind!==d.kind || !!next.until!==!!d.until || (next.target && next.target!==d.target)) throw Error("Keep approved direction actions and targets.");
            return {...d,on:next.on,occurrence:next.occurrence,until:next.until,untilOccurrence:next.untilOccurrence};
          });
        }
        if (scene[heading]) shot[heading]=scene[heading];
        for (const key of ["cue","lowerOn","riseOn","motionOn","motionEnd","repsOn","marks"]) {
          if (!shot[key]) continue;
          const value=scene[key]??shot[key], words=Array.isArray(value)?value:[value];
          if (!words.length || !words.every(w=>typeof w==="string" && w.trim() && lines[index].toLowerCase().includes(w.toLowerCase())))
            throw Error("Supply spoken "+key+" words for the selected variant.");
          shot[key]=value;
        }
      }
      return shot;
    });
    if (Array.isArray(data.assets)) data.assets = data.assets.filter(a => !replaced.has(a?.id) ||
      data.scenes.some(s => s?.exercise === a?.id || s?.asset === a?.id));
  }
  return selected;
}
