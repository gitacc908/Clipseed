import type { AnimeMove, ShotTreatment } from "../types";
export type GymView = "rack" | "log" | "load" | "graph" | "paper" | "cohort" | "calendar" | "compare" | "results" | "phone" | "illustration";
export type GymShot = {
  view: GymView; title: string; neutral?: boolean; phase?:GymPhase; fromPhase?:GymPhase; rackVisible?:boolean; detail?: string; source?: string; cue?: string; unit?: string;
  labels?: string[]; marks?: string[]; loads?: number[]; values?: number[]; reps?: [number, number]; plates?: number; exercise?: string; sessions?: number;
  curl?: "half-hold" | "full-rep"; jointedCurl?: boolean; finishAt?: number; treatment?: ShotTreatment;
  effect?: "anatomy" | "stack" | "stall" | "ghost" | "reject" | "scan" | "strength";
};
export const clamp = (n:number) => Math.max(0,Math.min(1,n));
export const smooth = (n:number) => { const x=clamp(n); return x*x*(3-2*x); };
export const ramp = (x:number,a:number,b:number) => smooth((x-a)/Math.max(.001,b-a));
type GymPhase = "start"|"middle"|"end";
const phaseDepth = {start:0, middle:.5, end:1};
export function phaseMotion(from:GymPhase|undefined, to:GymPhase, progress:number, arrival:number, count:boolean, frames:number) {
  const target = phaseDepth[to];
  if (!from || from===to) return {depth:target, completed:0};
  const p = clamp(progress/arrival), start = phaseDepth[from];
  const span = Math.max(1,frames-1);
  let cel = Math.round((start+(target-start)*smooth(p))*span);
  // A counted rep reaches its final drawing on the same frame the counter advances.
  if (count && p<1 && cel===Math.round(target*span)) cel-=Math.sign(target-start);
  return {depth:clamp(cel/span), completed:Number(count && p>=1)};
}
export function repMotion(progress:number, count:number, stall=false) {
  // The eccentric takes longer. A brief bottom hold and a lockout separate successive reps.
  const elapsed = clamp(progress)*count;
  const phase = elapsed - Math.floor(elapsed);
  const depth = phase < .45 ? ramp(phase,.06,.45) : 1-ramp(phase,.52,.87);
  if (stall) return {depth:ramp(progress,.05,.36)*(.86+.025*Math.sin(progress*65))*(1-ramp(progress,.82,1)*.12), completed:0, phase};
  return {depth: count ? depth : 0, completed:Math.min(count,Math.floor(elapsed + .13)), phase};
}
// The registered strip runs thigh → horizontal forearm → shoulder. A full rep
// includes the return to the thigh. The counter and the last cel share one boundary.
// Joint coordinates are fitted to this registered, side-on coach sheet.
export function supportsJointedCurl(move?:AnimeMove) {
  return move?.file === "moves/bfa183fe9951791b/standing-dumbbell-curl/strip.webp" &&
    move.frames===3 && move.size[0]===319 && move.size[1]===1026;
}
export function returnToStart(progress:number, finishAt:number, frames:number, from:GymPhase="start", jointed=false) {
  const p=clamp(progress / Math.max(.01,finishAt));
  const start=phaseDepth[from], peak=from==="end"?0:.5;
  const returning=p>=peak;
  const depth=returning ? smooth((1-p)/(1-peak)) : start+(1-start)*smooth(p/peak);
  const last=frames-1, cel=Math.round(depth*last);
  return {depth:jointed ? depth : (returning && p<1 ? Math.max(1,cel) : cel)/last, completed:Number(p>=1)};
}
export function curlMotion(progress:number, mode:NonNullable<GymShot["curl"]>, finishAt:number, frames:number, jointed=false, from:GymPhase="start") {
  if (mode==="full-rep") return returnToStart(progress,finishAt,frames,from,jointed);
  const p = clamp(progress / Math.max(.01, finishAt));
  if (jointed) return {depth:smooth(p)*.5, completed:0};
  const middle = Math.round((frames - 1) / 2);
  return {depth:Math.round(smooth(p) * middle) / (frames - 1), completed:0};
}
export function priorRows(shots:GymShot[], index:number) {
  const series = shots[index].values ?? [];
  for(let i=index-1;i>=0;i--) if(shots[i].view==="log") {
    const earlier=shots[i].values ?? [];
    return earlier.length<=series.length && earlier.every((v,j)=>v===series[j]) ? earlier.length : 0;
  }
  const last=shots[index-1];
  return series.length && last?.view==="rack" && last.effect!=="stack" && last.reps?.[1]===series[0] ? 1 : 0;
}
export const artNames = ["room","torso","thigh","shin","shoe","plate","phone"] as const;
export function legPose(depth:number, raise=false) {
  const d=clamp(depth), heel=raise ? d*19 : 0, q=raise ? .025 : d;
  const ankle={x:0,y:-14-heel};
  const shin=.06+q*.44, thigh=.10+q*1.49;
  const knee={x:ankle.x-100*Math.sin(shin),y:ankle.y-100*Math.cos(shin)};
  const hip={x:knee.x+106*Math.sin(thigh),y:knee.y-106*Math.cos(thigh)};
  return {ankle,knee,hip,shin,thigh,lean:-4-q*28,heel};
}


// Map a narration timestamp to the repeat cycle so the joints, scoreboard and audio
// tick all reach the same lockout, including unevenly spaced spoken numbers.
export function motionAtMarks(time:number, marks:number[]) {
  if (!marks.length) return clamp(time);
  let left=0, previous=0;
  for(let i=0;i<=marks.length;i++) {
    const right=i===marks.length?1:marks[i];
    const next=i===marks.length?1:(i+.87)/marks.length;
    if(time<=right || i===marks.length) return previous+(next-previous)*clamp((time-left)/Math.max(.000001,right-left));
    left=right;previous=next;
  }
  return 1;
}
