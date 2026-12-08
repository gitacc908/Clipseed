import type { FC } from "react";
import { Img, staticFile } from "remotion";
import type { AnimeMove } from "../types";
import type { RepBeat } from "../../shared/anime-directions";

export type Playback = "start" | "end" | "down" | "up" | "loop";
export type Study = "hips" | "angle" | "shins" | "load" | "depth" | "finish";
type Point = { x: number; y: number };
const bound = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const v = bound(x); return v*v*(3-2*v); };

// How far through its repetition a loop is, 0–1. A counted loop (beats) finishes one repetition on each spoken count
// and holds the start pose before the first and after the last, so a count on screen always meets a finished
// repetition. Without beats the loop repeats on its own 4.4-second clock, which no spoken word can be matched to.
function loopCycle(time: number, beats?: RepBeat[]) {
  if (!beats?.length) return (Math.max(0,time) % 4.4) / 4.4;
  const beat = beats.find(beat => time < beat.at);
  return !beat || time <= beat.from ? 0 : (time-beat.from)/(beat.at-beat.from);
}

function phase(playback: Playback, time: number, duration: number, timing?: {start:number; end:number}, beats?: RepBeat[]) {
  const u = timing ? smooth((time-timing.start)/(timing.end-timing.start)) : smooth((time - .15) / Math.min(3.1, Math.max(1, duration * .64)));
  if (playback === "start") return 0;
  if (playback === "end") return 1;
  if (playback === "down") return u;
  if (playback === "up") return 1-u;
  const cycle = loopCycle(time,beats);
  return cycle < .54 ? smooth((cycle-.035)/.40) : 1-smooth((cycle-.54)/.36);
}

function sample(keys: number[][], progress: number, w: number, h: number): Point {
  const n = progress*(keys.length-1), i = Math.min(keys.length-2, Math.floor(n)), f = n-i;
  return { x: (keys[i][0]*(1-f)+keys[i+1][0]*f)*w, y: (keys[i][1]*(1-f)+keys[i+1][1]*f)*h };
}
function towards(a: Point, b: Point, length: number) {
  const n = Math.max(1, Math.hypot(b.x-a.x,b.y-a.y));
  return { x: a.x+(b.x-a.x)*length/n, y: a.y+(b.y-a.y)*length/n };
}

const Trace: FC<{ move: AnimeMove; progress: number; study: Study; accent: string; reverse: boolean }> = ({ move, progress, study, accent, reverse }) => {
  const [w,h] = move.size, tracks = move.landmarks;
  if (!tracks || !["hip","knee","ankle","shoulder","load"].every(k => tracks[k]?.length >= 2)) return null;
  const pt = (k: string, t = progress) => sample(tracks[k],t,w,h);
  const hip = pt("hip"), knee = pt("knee"), ankle = pt("ankle"), shoulder = pt("shoulder");
  const line = (a: Point,b: Point,stroke: string,width = 6,dash?: string) =>
    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={stroke} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round"/>;
  const dot = (a: Point) => <g><circle cx={a.x} cy={a.y} r={10} fill={accent} stroke="#24202b" strokeWidth={3}/><circle cx={a.x} cy={a.y} r={3} fill="white"/></g>;
  let drawing;
  if (study === "angle") {
    const a = towards(hip,shoulder,48), b = towards(hip,knee,48);
    drawing = <>{line(hip,shoulder,"#fff6dd",6)}{line(hip,knee,"#fff6dd",6)}
      <path d={`M ${hip.x} ${hip.y} L ${a.x} ${a.y} A 48 48 0 0 1 ${b.x} ${b.y} Z`} fill={accent} fillOpacity=".65" stroke={accent} strokeWidth={3}/>{dot(hip)}</>;
  } else if (study === "shins") {
    drawing = <>{line({x:ankle.x,y:knee.y-22},{x:ankle.x,y:ankle.y+8},"#28242e",3,"5 6")}{line(ankle,knee,accent,6)}{dot(knee)}</>;
  } else if (study === "depth") {
    const a = {x:hip.x-12,y:hip.y+10}, b = {x:knee.x-14,y:knee.y-8};
    drawing = <>{line(a,b,"#fc7f48",15)}{line(a,b,"#ffdfaf",3)}</>;
  } else if (study === "finish") {
    drawing = <>{line(shoulder,hip,accent,4)}{dot(hip)}</>;
  } else {
    const key = study === "load" ? "load" : "hip", a=pt(key,0), m=pt(key,Math.min(.5,progress)), b=pt(key);
    drawing = <><polyline points={`${a.x},${a.y} ${m.x},${m.y} ${b.x},${b.y}`} stroke="#302a31" strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      <polyline points={`${a.x},${a.y} ${m.x},${m.y} ${b.x},${b.y}`} stroke={accent} strokeWidth={4} fill="none" strokeLinecap="round"/>
      {study === "hips" && progress > .12 && <g transform={`translate(${b.x} ${b.y}) rotate(${Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI + (reverse ? 180 : 0)})`}>
        <path d="M 8 0 H 34 M 23 -9 L 35 0 L 23 9" fill="none" stroke="#302a31" strokeWidth={7} strokeLinejoin="round"/>
        <path d="M 8 0 H 34 M 23 -9 L 35 0 L 23 9" fill="none" stroke={accent} strokeWidth={4} strokeLinejoin="round"/>
      </g>}{dot(b)}</>;
  }
  return <svg viewBox={`0 0 ${w} ${h}`} style={{position:"absolute",inset:0,width:"100%",height:"100%",overflow:"visible"}}>{drawing}</svg>;
};

// A moving profile schematic lets the viewer read the joint angle without competing ink detail.
const JointStudy: FC<{ move: AnimeMove; progress: number; accent: string }> = ({ move, progress, accent }) => {
  const tracks = move.landmarks!;
  const [w,h] = move.size;
  const pt = (key: string) => {
    const all = tracks[key];
    return sample([all[0],all[Math.floor(all.length/2)],all[all.length-1]],progress,w,h);
  };
  const hip=pt("hip"), knee=pt("knee"), ankle=pt("ankle"), shoulder=pt("shoulder"), weight=pt("load");
  const head=towards(shoulder,hip,-59), a=towards(hip,shoulder,56), b=towards(hip,knee,56);
  const limb=(p:Point,q:Point,color:string,width:number) => <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={color} strokeWidth={width} strokeLinecap="round"/>;
  return <svg viewBox={`0 0 ${w} ${h}`} style={{position:"absolute",inset:0,width:"100%",height:"100%"}}>
    {limb(ankle,knee,"#a8b0bd",14)}{limb(knee,hip,"#e7e9e8",19)}{limb(hip,shoulder,"#e7e9e8",23)}
    {limb(shoulder,head,"#a8b0bd",9)}<circle cx={head.x} cy={head.y} r={21} fill="#e7e9e8"/>
    {limb(ankle,{x:ankle.x+34,y:ankle.y+14},"#a8b0bd",13)}{limb(shoulder,weight,"#848b9b",9)}
    <rect x={weight.x-25} y={weight.y-9} width={50} height={18} rx={4} fill="#6d7989"/>
    <path d={`M ${hip.x} ${hip.y} L ${a.x} ${a.y} A 56 56 0 0 1 ${b.x} ${b.y} Z`} fill={accent} fillOpacity=".55" stroke={accent} strokeWidth={3.5}/>
    <circle cx={hip.x} cy={hip.y} r={10} fill={accent} stroke="#292b34" strokeWidth={3}/>
  </svg>;
};

type MovementProps = {
  move: AnimeMove; character: string; inspectPhase?:number; playback?: Playback; study?: Study;
  timing?: {start:number; end:number}; beats?: RepBeat[]; t: number; duration: number; W: number; H: number; portrait: boolean; calm: boolean; accent: string; dark: boolean;
};
export function movementGeometry({move, inspectPhase, playback = "loop", study, t, duration, timing, beats, W, H, portrait, calm}: MovementProps) {
  const [w,h] = move.size;
  const u = inspectPhase ?? phase(playback,t,duration,timing,beats), frame = Math.round(u*(move.frames-1));
  const close = study === "angle" || study === "load" || study === "depth" || study === "shins";
  const top = H*(portrait ? .235 : .265), bottom = H*(portrait ? .78 : .82), paneH=bottom-top;
  const scale = Math.min(W*(portrait ? .86 : .70)/w, paneH/h*(close ? 1 : .95)) * (close ? (portrait ? 1.53 : 1.85) : 1) * (calm ? 1 : 1+.035*smooth(t/3));
  const sw=w*scale, sh=h*scale;
  const focusY = study === "shins" ? .72 : study === "load" ? .61 : .48;
  const y = close ? paneH*.5-focusY*sh : paneH-sh;
  const x = (W-sw)/2;
  return {w,h,u,frame,close,top,paneH,sw,sh,x,y};
}
export const Movement: FC<MovementProps> = props => {
  const {move,character,study,dark,accent,t,playback="loop",beats,W}=props;
  const {u,frame,close,top,paneH,sw,sh,x,y}=movementGeometry(props);
  const schematic = study === "angle" && ["hip","knee","ankle","shoulder","load"].every(k => move.landmarks?.[k]?.length);
  const rule = dark ? "#797b85" : "#aa9c8e";
  return <div data-motion-layer="figure" data-move-frame={frame} style={{position:"absolute",left:0,top,width:W,height:paneH+2,overflow:"hidden",
    background: dark ? "linear-gradient(165deg,#333742,#23242e)" : undefined}}>
    {close && <div style={{position:"absolute",inset:0,opacity:.26,backgroundImage:`linear-gradient(${rule} 1px, transparent 1px), linear-gradient(90deg,${rule} 1px, transparent 1px)`,backgroundSize:"70px 70px"}}/>}
    {!close && <div style={{position:"absolute",left:W*.12,width:W*.76,bottom:1,height:2,background:`linear-gradient(90deg,transparent,${rule},transparent)`}}/>}
    <div style={{position:"absolute",left:x,top:y,width:sw,height:sh}}>
      {schematic ? <JointStudy move={move} progress={u} accent={accent}/> : <div style={{position:"absolute",inset:0,overflow:"hidden"}}>
        <Img src={staticFile(`anime/${character}/${move.file}`)} style={{position:"absolute",left:-frame*sw,top:0,width:sw*move.frames,height:sh,maxWidth:"none"}}/>
      </div>}
      {study && !schematic && <Trace move={move} study={study} reverse={playback === "up" || (playback === "loop" && loopCycle(t,beats) >= .54)} progress={move.frames > 1 ? frame/(move.frames-1) : 0} accent={accent}/>}
    </div>
  </div>;
};
