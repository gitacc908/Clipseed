import { useMemo, type CSSProperties, type FC } from "react";
import { directionTimeline, motionWindow, pushupLowAt, repBeats, sequenceBounds, type Direction } from "../../shared/anime-directions";
import { directFrame, DirectionGraphics, type Targets } from "./Directions";
import { Img, staticFile } from "remotion";
import { Captions, alignWords, cue } from "../kit/core/captions";
import { useActive, useClock, useUnits } from "../kit/core/hooks";
import { THEMES, ThemeCtx } from "../kit/core/theme";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment, ShotTreatment } from "../types";
import { Movement, movementGeometry, type Playback, type Study } from "./Movement";
import { ShotEntrance } from "../motion-lab/LayerEntrance";
import defaultRig from "../../public/anime/ren/rig.json";

type CharacterPack = NonNullable<BaseProps["anime"]>["character"];
type Pose = "host" | "point" | "squat" | "plank" | "pushup" | "lunge" | "press" | "movement";
export type AnimeShot = {
  pose: Pose;
  directions?: Direction[];
  continueShot?: boolean;
  treatment?: ShotTreatment;
  heading: string;
  asset?: string;
  playback?: Playback;
  motionOn?: string;
  motionEnd?: string;
  /** Loop playback: the spoken word each repetition finishes on, in order. */
  repsOn?: string[];
  study?: Study;
  kicker?: string;
  cue?: string;
  impact?: string;
  highlight?: "arm" | "chest" | "core" | "thigh";
  diagram?: string[];
  diagramType?: "flow" | "compare";
  lowerOn?: string;
  riseOn?: string;
};

const ink = "#201c2c";
const displayFont = "'Luckiest Guy', 'Arial Black', 'Noto Sans CJK JP', sans-serif";
const captionTheme = { ...THEMES.paper, capBg: ink, fontBody: "Arial, 'Noto Sans CJK JP', sans-serif" };
const absolute: CSSProperties = { position: "absolute" };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const settle = (n: number) => 1 - (1 - clamp(n)) ** 3;

// A manga sound-effect sticker in the top-right corner, above the heading and clear of every figure.
const Impact: FC<{ word: string; age: number; W: number; H: number; color: string }> = ({ word, age, W, H, color }) => {
  if (age < 0 || age > 1.6) return null;
  const pop = age < 0.1 ? 0.5 + age / 0.1 * 0.62 : 1.12 - 0.12 * settle((age - 0.1) / 0.2);
  const fade = clamp((1.6 - age) / 0.25);
  const size = Math.min(92, W * 0.42 / Math.max(3, Array.from(word).length) * 1.6);
  const spikes = Array.from({ length: 22 }, (_, i) => {
    const a = i * Math.PI / 11, r = i % 2 ? 0.62 : 1;
    return `${50 + Math.cos(a) * 50 * r},${50 + Math.sin(a) * 50 * r}`;
  }).join(" ");
  return <div data-motion-layer="impact" style={{ ...absolute, right: W * 0.045, top: H * 0.014, width: W * 0.36, height: H * 0.062,
    opacity: fade, transform: `rotate(5deg) scale(${pop})`, transformOrigin: "50% 50%" }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ ...absolute, inset: 0, width: "100%", height: "100%" }} aria-hidden>
      <polygon points={spikes} fill={color} stroke={ink} strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
    </svg>
    <div style={{ ...absolute, inset: 0, display: "grid", placeItems: "center", whiteSpace: "nowrap", color: "#fffaed",
      fontFamily: displayFont, fontSize: size, lineHeight: 1, WebkitTextStroke: `3px ${ink}`, paintOrder: "stroke",
      textShadow: `4px 5px 0 ${ink}` }}>{word}</div>
  </div>;
};

// Held ink strokes around the edge of the panel. Only their group moves with the camera.
const rays = Array.from({ length: 57 }, (_, i) => {
  const a = i * Math.PI * 2 / 57;
  const r = 385 + (i * 37 % 180);
  const coordinate = (angle: number, radius: number) =>
    [500 + Math.cos(angle) * radius, 506 + Math.sin(angle) * radius].join(",");
  return [coordinate(a - 0.012, 810), coordinate(a, r), coordinate(a + 0.007, 810)].join(" ");
});
const SpeedLines: FC<{ opacity: number }> = ({ opacity }) =>
  <svg data-motion-layer="lines" width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{ ...absolute, inset: 0, opacity }} aria-hidden>
    {rays.map((points, i) => <polygon key={i} points={points} fill={ink} />)}
  </svg>;

// The bounds of the cel and its overlays share the same transform, even during a cut-in.
const Figure: FC<{
  pack: CharacterPack; cel: string; x: number; floor: number;
  maxW: number; maxH: number; zoom: number; lean: number; highlight?: string; emphasis: number; color: string;
}> = ({ pack, cel, x, floor, maxW, maxH, zoom, lean, highlight, emphasis, color }) => {
  const drawing = pack.cels[cel];
  const [w, h] = drawing.size;
  const scale = Math.min(maxW / w, maxH / h);
  const area = highlight && drawing.areas?.[highlight];
  const region = area ? { x: area[0] * w, y: area[1] * h, rx: area[2] * w, ry: area[3] * h, angle: area[4] } : null;
  return <div data-motion-layer="figure" style={{ ...absolute, left: x, top: floor, width: w * scale, height: h * scale,
    transformOrigin: "50% 100%", transform: `translate(-50%, -100%) scale(${zoom}) skewX(${lean}deg)` }}>
    <Img src={staticFile(`anime/${pack.id}/${cel}.webp`)} style={{ width: "100%", height: "100%", display: "block" }} />
    {region && emphasis > 0 && <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" style={{ ...absolute, inset: 0, opacity: emphasis }}>
      <g transform={`rotate(${region.angle} ${region.x} ${region.y})`}>
        <ellipse cx={region.x} cy={region.y} rx={region.rx} ry={region.ry} fill={color} fillOpacity=".64" stroke="#fff3d1" strokeWidth="2" />
        <ellipse cx={region.x} cy={region.y} rx={region.rx * 1.23} ry={region.ry * 1.23} fill="none" stroke={ink} strokeWidth="1.7" strokeDasharray="5 3" />
      </g>
    </svg>}
  </div>;
};

// A second camera crop makes the active region legible on a phone without losing the full pose.
const DetailPanel: FC<{
  pack: CharacterPack; cel: string; area: number[];
  x: number; y: number; width: number; height: number; color: string; emphasis: number; label?: string;
}> = ({ pack, cel, area, x, y, width, height, color, emphasis, label }) => {
  const [w, h] = pack.cels[cel].size;
  const scale = width / (w * 0.48);
  return <div data-motion-layer="detail" style={{ ...absolute, left: x, top: y, width, height, overflow: "hidden", border: '5px solid ' + ink,
    boxShadow: '9px 9px 0 ' + ink, transform: 'rotate(-2deg)', background: "repeating-linear-gradient(122deg,#f6edda 0 15px,#ede0cb 16px 18px)" }}>
    <div style={{ ...absolute, width: w * scale, height: h * scale,
      left: width * 0.56 - w * scale * area[0], top: height * 0.55 - h * scale * area[1] }}>
      <Img src={staticFile(`anime/${pack.id}/${cel}.webp`)} style={{ width: "100%", height: "100%" }} />
      <svg viewBox={`0 0 ${w} ${h}`} style={{ ...absolute, inset: 0, width: "100%", height: "100%", opacity: emphasis }}>
        <ellipse cx={w * area[0]} cy={h * area[1]} rx={w * area[2]} ry={h * area[3]}
          transform={`rotate(${area[4]} ${w * area[0]} ${h * area[1]})`} fill={color} fillOpacity=".58" stroke="#fff7db" strokeWidth="1.8" />
      </svg>
    </div>
    {label && emphasis > 0 && <span style={{ ...absolute, left: 0, bottom: 0, padding: "7px 18px", background: ink,
      color: "white", font: "bold 34px/1 Arial, sans-serif", textTransform: "uppercase", opacity: emphasis }}>{label}</span>}
  </div>;
};

const Diagram: FC<{ labels: string[]; compare: boolean; seg: Segment; t: number; x: number; y: number; width: number; color: string }> =
  ({ labels, compare, seg, t, x, y, width, color }) => {
    // Horizontal strips read in sequence. Keep the first step visible from the cut.
    let previous = seg.start;
    const times = labels.map((s, i) => {
      const word = s.split(/\s+/)[0];
      const at = seg.text.toLowerCase().includes(word.toLowerCase()) ? cue(seg, word) : seg.start;
      const fallback = seg.start + (seg.end - seg.start) * i / (labels.length + 1);
      previous = i === 0 ? seg.start : at > previous && at < seg.end ? at : Math.max(previous, fallback);
      return previous;
    });
    return <div data-motion-layer="diagram" style={{ ...absolute, left: x, top: y, width, display: "grid", gap: compare ? 18 : 21, gridTemplateColumns: compare ? "1fr 1fr" : "1fr" }}>
      {labels.map((label, i) => {
        const on = t >= times[i], enter = settle((t - times[i]) / 0.22);
        return <div key={i} style={{ position: "relative", display: "flex", flexDirection: compare ? "column" : "row", alignItems: "stretch", minHeight: compare ? 110 : 81,
          transform: `translateX(${on ? (1 - enter) * 22 : 0}px) skewX(-4deg)`,
          color: on ? "#fffaed" : ink, background: on ? ink : "#f7edda", border: '3px solid ' + ink,
          boxShadow: `6px 6px 0 ${on ? color : "#b9ad97"}` }}>
          <span style={{ display: "grid", placeItems: "center", minWidth: compare ? 0 : 72, font: "bold 32px monospace",
            color: on ? "white" : ink, background: on ? color : "#ded2bd" }}>{compare ? (i === 0 ? "◐" : "◑") : String(i + 1).padStart(2, "0")}</span>
          <span style={{ alignSelf: "center", padding: "10px 16px", font: `bold ${label.length > 14 ? 38 : 48}px/1.05 Arial, sans-serif`, overflowWrap: "anywhere" }}>{label}</span>
          {!compare && i + 1 < labels.length && <span style={{ ...absolute, top: "100%", left: 32, height: 21, borderLeft: '4px solid ' + ink }} />}
        </div>;
      })}
    </div>;
  };

export const AnimeExplainer: FC<BaseProps & { shots: AnimeShot[]; inspectPhase?:number }> = (props) => {
  const { W, H, s, portrait } = useUnits();
  const clock = useClock(), { t } = clock;
  const { index, seg, local, progress } = useActive(props.segments);
  const { anime, shots } = props;
  const [first,last]=sequenceBounds(shots,index);
  const directed = last>first || !!shots[index]?.directions?.length;
  const events=useMemo(()=>directionTimeline(shots,props.segments,first,last),[shots,props.segments,first,last]);
  const pack: CharacterPack = anime?.character ?? { id: "ren", cels: defaultRig.cels };
  const shot = shots[Math.min(index, shots.length - 1)] ?? { pose: "host", heading: "" };
  const calm = (shot.treatment?.motion ?? anime?.motion) === "calm", cool = (shot.treatment?.palette ?? anime?.palette) === "blue";
  const color = cool ? "#3658b3" : "#c24426", paper = cool ? "#e9edf3" : "#f3e9d7";
  const intro = (props.intro ?? 0) > t;
  const heading = intro ? props.title : shot.heading;
  const japanese = /[\u3040-\u30ff]/u.test(heading) || props.language === "ja";
  const titleSize = (portrait ? 103 : 89) * (heading.length > 24 ? .76 : 1);
  const headingSize = japanese ? Math.min(titleSize, Math.max(66, W*.84 / Math.max(1, Array.from(heading).length))) : titleSize;
  const diagram = !intro && shot.diagram?.length ? shot.diagram : null;
  const focus = seg && shot.cue ? Math.max(seg.start, Math.min(seg.end, cue(seg, shot.cue))) : seg?.start ?? 0;
  const accentAge = t - focus;
  const punch = calm || accentAge < 0 ? 0 : Math.exp(-5 * accentAge) * (shot.impact ? 0.09 : 0.055);
  // A short decaying shake and a two-frame flash sell the hit on the cue word.
  const hit = !calm && !intro && seg && shot.cue && accentAge >= 0 ? Math.exp(-9 * accentAge) : 0;
  const shake = hit > 0.02 ? { x: Math.sin(t * 91) * 14 * hit, y: Math.cos(t * 77) * 10 * hit } : { x: 0, y: 0 };
  const flash = shot.impact && hit > 0 && accentAge < 2 / (props.fps || 30) ? 0.55 : 0;
  const entry = settle((intro ? t : local) / 0.22);
  // Headings slam in: oversized for a few frames, then settle with a small overshoot.
  const slamAge = intro ? t : local;
  const slam = calm ? 1 : slamAge < 0.09 ? 1.35 - slamAge / 0.09 * 0.43 : 0.92 + 0.08 * settle((slamAge - 0.09) / 0.16);
  const zoom = 1 + progress * (calm ? 0.018 : 0.055) + punch;
  const pose = intro ? "host" : shot.pose;
  // Hold mouth cels during pauses, and animate on twos/threes during spoken words.
  const words = seg ? alignWords(seg) : null;
  const speaking = !intro && (words ? words.some(w => t >= w.start && t < w.end) : t >= props.voiceDelay && t < (seg?.end ?? 0) - 0.2);
  const lower = seg && shot.lowerOn ? cue(seg, shot.lowerOn) : undefined;
  const rise = seg && shot.riseOn ? cue(seg, shot.riseOn) : undefined;
  let lowered = lower !== undefined || rise !== undefined
    ? (lower === undefined || t >= lower) && (rise === undefined || t < rise)
    : Math.floor(Math.max(0, local) * 1.65) % 2 === 1;
  if (directed && pose === "pushup") lowered=pushupLowAt(shots,props.segments,first,last,t);
  const cel = pose === "host" ? (speaking && Math.floor(t * 8) % 3 !== 0 ? "speak" : "host")
    : pose === "pushup" ? (lowered ? "low" : "high")
    : pose === "plank" ? "high" : pose;
  const movement = pose === "movement" && shot.asset ? pack.moves?.[shot.asset] : undefined;
  if (pose === "movement" && !movement) throw new Error("Missing movement in character library: " + shot.asset);
  // Motion words are whole spoken words taken in order, so a word the passage also says earlier ("count two beats ...
  // one ... two") ends the movement where it was meant. A scene written before that may name a word by its prefix.
  const startCue = seg && shot.motionOn ? cue(seg, shot.motionOn) : undefined;
  const endCue = seg && shot.motionEnd ? cue(seg, shot.motionEnd) : undefined;
  const timing = (seg && motionWindow(seg, shot.motionOn, shot.motionEnd)) ??
    (seg && startCue !== undefined && endCue !== undefined && startCue >= seg.start && endCue > startCue && endCue <= seg.end
      ? { start: startCue-seg.start, end: endCue-seg.start } : undefined);
  const dark = !!movement && (shot.study === "angle" || shot.study === "load");
  const horizontal = pose === "pushup" || pose === "plank";
  const floor = H * (portrait ? (diagram ? 0.53 : 0.72) : 0.79);
  const maxW = W * (portrait ? 0.86 : diagram ? 0.42 : horizontal ? 0.62 : 0.54);
  const maxH = H * (portrait ? (diagram ? 0.285 : 0.43) : 0.59);
  const x = W * (portrait ? 0.49 : diagram ? 0.28 : 0.51);
  const lowRatio = pack.cels.low.size[0] / pack.cels.low.size[1];
  const highRatio = pack.cels.high.size[0] / pack.cels.high.size[1];
  const width = horizontal ? Math.min(maxW, maxH * Math.min(lowRatio, highRatio)) : maxW;
  const detailCel = shot.highlight === "chest" || shot.highlight === "core" ? "host" : cel;
  const area = shot.highlight ? pack.cels[detailCel]?.areas?.[shot.highlight] : undefined;
  const emphasis = settle(accentAge / 0.24) * (0.86 + 0.14 * Math.sin(t * 5));
  const effect = !calm && !intro && (pose === "press" || pose === "pushup" || shot.highlight);
  const figureZoom=directed?1:zoom;
  const lean=directed||pose==="press"?0:Math.sin(Math.floor(t*8)/8*2.3)*.38;
  // Keep the same strip clock through continued narration. A fresh pair of motion
  // words explicitly restarts it at that passage.
  let motionOrigin=index;
  if (movement && first<index) {
    while (motionOrigin>first && !(shots[motionOrigin].motionOn && shots[motionOrigin].motionEnd)) motionOrigin--;
  }
  const originSeg=props.segments[motionOrigin];
  const originRow=shots[motionOrigin];
  const continuedTiming=originSeg ? motionWindow(originSeg,originRow?.motionOn,originRow?.motionEnd) : undefined;
  // A counted loop finishes one repetition on each count word, through the passages that continue the shot.
  const zero=originSeg ? originSeg.start : t-local;
  const beats=movement && (shot.playback??"loop")==="loop"
    ? repBeats(shots,props.segments,first,last).map(beat=>({from:beat.from-zero,at:beat.at-zero})) : undefined;
  const moveProps=movement ? {move:movement,character:pack.id,inspectPhase:props.inspectPhase,playback:shot.playback,study:shot.study,
    t:t-zero,duration:(originSeg?.end??1)-(originSeg?.start??0),
    timing:motionOrigin===index?timing:continuedTiming,beats,W:diagram&&!portrait?W*.49:W,H:diagram&&portrait?H*.70:H,portrait,calm,dark,
    accent:dark?"#ffb66b":cool?"#6594ee":"#fb7445"} : undefined;
  const targets:Targets={};
  if (directed) {
    if (moveProps) {
      const g=movementGeometry(moveProps);
      targets.figure={x:g.x+g.sw/2,y:g.top+g.y+g.sh/2};
      for (const [key,track] of Object.entries(moveProps.move.landmarks??{})) {
        const at=Math.round(g.frame*(track.length-1)/Math.max(1,moveProps.move.frames-1)), point=track[at];
        if (point) targets[key]={x:g.x+point[0]*g.sw,y:g.top+g.y+point[1]*g.sh};
      }
    } else {
      const drawing=pack.cels[cel], [w,h]=drawing.size, scale=Math.min(width/w,maxH/h)*figureZoom;
      const sw=w*scale, sh=h*scale;
      targets.figure={x,y:floor-sh/2};
      for (const [key,coords] of Object.entries({...drawing.areas,...drawing.anchors})) {
        targets[key]={x:x+(coords[0]-.5)*sw,y:floor+(coords[1]-1)*sh};
      }
    }
  }
  const {camera,graphics}=directFrame(events,t,targets,W,H,calm);
  if (seg) {
    shotMark(clock, seg.start);
    if (index > 0 && first === index) sfx(clock, "whoosh_soft", seg.start, 0.30);
    if (index === 0) sfx(clock, "swish", seg.start, 0.42);
    if (shot.impact && !calm) sfx(clock, "hit", focus, 0.55);
    else if (shot.highlight) sfx(clock, "tick", focus, 0.38);
  }
  return <ShotEntrance treatment={shot.treatment} segments={props.segments} index={index}><div style={{ ...absolute, inset: 0, overflow: "hidden", backgroundColor: paper }}>
    <div style={{ ...absolute, width: W, height: H, overflow: "hidden", transformOrigin: "0 0", transform: `scale(${s})`,
      background: `radial-gradient(ellipse at 42% 40%, ${cool ? "#f8fafc" : "#fff9ec"} 4%, ${paper} 70%, ${cool ? "#c9d2df" : "#ded0b7"})`, color: ink }}>
      <div style={{ ...absolute, inset: 0, opacity: 0.19, backgroundImage: 'radial-gradient(#6d6157 1.2px, transparent 1.6px)', backgroundSize: "9px 9px",
        maskImage: "linear-gradient(115deg,black,transparent 41%,transparent 64%,black)" }} />
      <SpeedLines opacity={effect || hit > 0.05 ? 0.16 + punch * 6 : 0.045} />
      <div style={{ ...absolute, inset: 0, transform: `translate(${shake.x}px,${shake.y}px)` }}>
      <div data-anime-camera={directed?camera.scale:undefined} style={{...absolute,inset:0,transformOrigin:"0 0",transform:directed?`translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`:undefined}}>
      {!movement && <div style={{ ...absolute, left: 0, right: 0, top: floor, height: 2, background: `linear-gradient(90deg, transparent, ${ink}, transparent)` }} />}
      {pose === "press" && <div data-motion-layer="prop" style={{ ...absolute, left: x + Math.min(maxW, maxH * pack.cels.press.size[0] / pack.cels.press.size[1]) * zoom / 2 - 4,
        top: floor - maxH, height: maxH, width: 45, borderLeft: '5px solid ' + ink, background: "repeating-linear-gradient(130deg,transparent 0 10px,#938471 11px 13px)" }} />}
      {moveProps ? <Movement {...moveProps}/> : <Figure pack={pack} cel={cel} x={x} floor={floor} maxW={width} maxH={maxH} zoom={figureZoom}
        lean={lean}
        highlight={intro ? undefined : shot.highlight} emphasis={emphasis} color={color} />}
      </div>
      </div>
      {!intro&&directed&&<DirectionGraphics {...{graphics,camera,targets,W,H,t,color}}/>}
      {portrait && horizontal && area && !diagram && <DetailPanel pack={pack} cel={detailCel} area={area} color={color}
        x={W * 0.27} y={H * 0.224} width={W * 0.60} height={H * 0.165} emphasis={emphasis} label={shot.cue} />}
      {diagram && seg && <Diagram labels={diagram} compare={shot.diagramType === "compare" && diagram.length === 2} seg={seg} t={t} color={color}
        x={W * (portrait ? 0.12 : 0.53)} y={H * (portrait ? 0.55 : 0.36)} width={W * (portrait ? 0.72 : 0.40)} />}
      {movement && shot.kicker && <div style={{...absolute,left:W*.066,top:H*.073,color,font:"bold 29px/1.2 Arial, 'Noto Sans CJK JP', sans-serif",letterSpacing:"0.09em"}}>{shot.kicker}</div>}
      <div data-motion-layer="heading" style={{ ...absolute, left: W * 0.065, top: H * (movement && shot.kicker ? .109 : .08), width: W * (portrait ? 0.86 : 0.85),
        fontFamily: japanese ? "'Noto Sans CJK JP', sans-serif" : displayFont, fontWeight: japanese ? 900 : 400, fontSize: headingSize,
        lineHeight: 0.98, letterSpacing: "0.012em", textTransform: "uppercase", overflowWrap: "anywhere",
        transform: `translateX(${-28 * (1 - entry)}px) rotate(-1.3deg) scale(${slam})`, transformOrigin: "0 50%", textShadow: `3px 4px 0 ${cool ? "#acbfe4" : "#e9b68e"}` }}>{heading}</div>
      {intro && props.subtitle && <div style={{ ...absolute, top: H * 0.24, left: W * 0.068, font: 'bold 36px Arial' }}>{props.subtitle}</div>}
      {!intro && <ThemeCtx.Provider value={captionTheme}><div data-motion-layer="caption" style={{position:"absolute",inset:0,pointerEvents:"none"}}><Captions segments={props.segments} delay={props.voiceDelay}
        size={portrait ? 62 : 54} y={H * (portrait ? 0.805 : 0.9)} color="#fff8e8" hi={cool ? "#accbff" : "#ffc083"} pop={!calm} /></div></ThemeCtx.Provider>}
      {!intro && !directed && shot.impact && !calm && seg && <Impact word={shot.impact} age={accentAge} W={W} H={H} color={color} />}
      {flash > 0 && <div style={{ ...absolute, inset: 0, background: "#fffaed", opacity: flash }} />}
      {!calm && index > 0 && first === index && local >= 0 && local < 0.15 &&
        <div data-motion-layer="transition" style={{ ...absolute, inset: "-4% -25%", background: ink, transform: `skewX(-15deg) translateX(${settle(local / 0.15) * 125}%)` }} />}
    </div>
  </div></ShotEntrance>;
};
