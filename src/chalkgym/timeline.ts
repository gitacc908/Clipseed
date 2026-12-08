import type { AnimeMove, ShotTreatment } from "../types";
export type GymView = "rack" | "log" | "load" | "graph" | "muscles" | "paper" | "cohort" | "calendar" | "compare" | "results" | "phone" | "illustration";
export type GymShot = {
  view: GymView; title: string; neutral?: boolean; phase?:GymPhase; fromPhase?:GymPhase; rackVisible?:boolean; detail?: string; source?: string; cue?: string; unit?: string;
  labels?: string[]; marks?: string[]; loads?: number[]; loadLabels?: string[]; values?: number[]; reps?: [number, number]; plates?: number; exercise?: string; sessions?: number;
  highlight?: string[];
  curl?: "half-hold" | "full-rep"; jointedCurl?: boolean; finishAt?: number; treatment?: ShotTreatment;
  effect?: "anatomy" | "stack" | "stall" | "ghost" | "reject" | "scan" | "strength";
};
// The board's muscle map ("muscles" view): front and back body outlines drawn in chalk. Shapes are in figure units,
// x from the midline and y from the top of the head (feet near 300); mirror draws the same shape on both sides.
// Generated artwork could not mark muscles reliably (picture cards with muscle markings failed their check in four reels,
// 2026-12-07), so muscles are drawn by the renderer and can never come out wrong.
export type MuscleShape = {cx:number;cy:number;rx:number;ry:number;rot?:number;mirror?:boolean} | {d:string};
export const muscleMap:Record<string,{name:string;front?:MuscleShape[];back?:MuscleShape[]}> = {
  chest: {name:"Chest", front:[{cx:15,cy:64,rx:14,ry:10,mirror:true}]},
  "front-delt": {name:"Front delts", front:[{cx:35,cy:55,rx:8,ry:9,mirror:true}]},
  "side-delt": {name:"Side delts", front:[{cx:43,cy:58,rx:5,ry:10,mirror:true}], back:[{cx:43,cy:58,rx:5,ry:10,mirror:true}]},
  "rear-delt": {name:"Rear delts", back:[{cx:35,cy:55,rx:8,ry:9,mirror:true}]},
  biceps: {name:"Biceps", front:[{cx:45,cy:88,rx:7,ry:17,rot:-6,mirror:true}]},
  triceps: {name:"Triceps", back:[{cx:45,cy:90,rx:7,ry:18,rot:-6,mirror:true}]},
  forearms: {name:"Forearms", front:[{cx:50,cy:150,rx:6.5,ry:22,rot:-4,mirror:true}], back:[{cx:50,cy:150,rx:6.5,ry:22,rot:-4,mirror:true}]},
  abs: {name:"Abs", front:[{cx:0,cy:112,rx:12,ry:30}]},
  obliques: {name:"Obliques", front:[{cx:24,cy:118,rx:6,ry:18,rot:8,mirror:true}]},
  traps: {name:"Traps", back:[{d:"M-27 47 Q0 40 27 47 L9 86 L-9 86 Z"}]},
  "upper-back": {name:"Upper back", back:[{cx:12,cy:80,rx:9,ry:11,mirror:true}]},
  lats: {name:"Lats", back:[{cx:24,cy:102,rx:10,ry:25,rot:14,mirror:true}]},
  "lower-back": {name:"Lower back", back:[{cx:6,cy:140,rx:5.5,ry:15,mirror:true}]},
  glutes: {name:"Glutes", back:[{cx:14,cy:180,rx:14,ry:13,mirror:true}]},
  // quads and inner thighs sit side by side with little overlap, so each reads as its own region when both are lit
  quads: {name:"Quads", front:[{cx:19,cy:205,rx:9.5,ry:29,mirror:true}]},
  adductors: {name:"Inner thighs", front:[{cx:6,cy:193,rx:5.5,ry:19,mirror:true}]},
  hamstrings: {name:"Hamstrings", back:[{cx:17,cy:214,rx:10,ry:27,mirror:true}]},
  calves: {name:"Calves", back:[{cx:19,cy:258,rx:8,ry:18,mirror:true}]}
};
/** Body outline for the muscle map: head, neck, torso, and limbs as [x1,y1,x2,y2,width] on the right side (mirrored). */
export const bodyOutline = {
  head:{cx:0,cy:19,r:17}, neck:{x:-6,y:31,w:12,h:17},
  torso:"M-38 46 Q0 39 38 46 L33 104 Q29 132 29 150 L33 172 L-33 172 L-29 150 Q-29 132 -33 104 Z",
  limbs:[[40,50,47,118,17],[47,118,51,182,14],[17,166,19,236,27],[19,236,19,290,19]] as [number,number,number,number,number][],
  hand:{cx:52,cy:190,r:7}, foot:{cx:22,cy:296,rx:11,ry:5}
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
  // A log that times every row with its own spoken marks writes the board afresh, even when an earlier log held the
  // same rows: otherwise those rows would stand on the board from the first frame while the narration lists them.
  if (series.length && shots[index].view==="log" && shots[index].marks?.length===series.length) return 0;
  for(let i=index-1;i>=0;i--) if(shots[i].view==="log") {
    const earlier=shots[i].values ?? [];
    return earlier.length<=series.length && earlier.every((v,j)=>v===series[j]) ? earlier.length : 0;
  }
  const last=shots[index-1];
  return series.length && last?.view==="rack" && last.effect!=="stack" && last.reps?.[1]===series[0] ? 1 : 0;
}
/**
 * The size a drawn movement is shown at. A standing coach is `tall` high. A strip that is wider than it is tall (a
 * push-up, a plank, a bench press) is fitted to `lane` instead: scaled to the standing height it was twice his size,
 * its head past the edge of the frame and its legs behind the board (chalkgym_007, 2026-12-08).
 */
export function moveFit(size:number[], lane=444, tall=404) {
  const [w,h]=size, k=Math.min(tall/h,lane/w);
  return {width:w*k,height:h*k};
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
