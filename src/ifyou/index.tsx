// If You Were: second-person animated stories acted by jointed puppets on drawn sets, cut to the narration.
import { useMemo, type CSSProperties, type FC } from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { loadFont } from "../coach/common";
import { ambient, sfx, shotMark } from "../kit/sfx";
import { compileViews, CROWD_DEPTH, crowdFor, DEPTH, ease, H, placeBubble, sceneAt, W, type Character, type IfShot, type Place, type TimedView } from "../../shared/ifyou";
import { cueTime } from "../../shared/whatif";
import { color, noise } from "./paint";
import { Extra, POWER, Puppet, PuppetDefs } from "./puppet";
import { addProps, Item } from "./items";
import { NoMoon, SETS } from "./sets";
import { ScreenShot } from "./screens";

export type { IfShot };
loadFont("Archivo Black", "ArchivoBlack.ttf");
loadFont("DM Sans", "DMSans.ttf", "100 1000");

const GRADE: Record<string, CSSProperties | null> = {
  day: null, dusk: { background: "linear-gradient(#E8844A,#A8567E)", opacity: 0.34 },
  night: { background: "linear-gradient(#26346F,#3A3F7C)", opacity: 0.54 }, storm: { background: "linear-gradient(#4A5572,#5E667C)", opacity: 0.55 },
};
const POSE_SOUND: Record<string, [string, number]> = { fall: ["thump", 0.42], jump: ["swish", 0.05], throw: ["swish2", 0.34], kick: ["hit", 0.36], cheer: ["pop", 0], push: ["swish", 0] };
const FX_SOUND: Record<string, string> = { sparkle: "ding", glow: "blip", shock: "impact_digital", lightning: "boom_low", confetti: "pop2", crack: "slam", freeze: "impact_digital", hearts: "pop" };
const MOTION_SOUND: Record<string, string> = { drop: "land", grow: "pop" };

const Weather: FC<{ kind: string; x: number; y: number; t: number; s: number }> = ({ kind, x, y, t, s }) => {
  const every = (n: number) => [...Array(n)].map((_, i) => i);
  switch (kind) {
    case "rain": return <g stroke="#CFE3F2" strokeWidth={4} strokeLinecap="round" opacity={0.6}>{every(110).map((i) => { const k = (noise(i) + t * (1.5 + noise(i, 1))) % 1; return <path key={i} d={`M${noise(i, 2) * 2400 - 240 - k * 160} ${k * 1500 - 250}l-13 58`} />; })}</g>;
    case "snow": return <g fill="#fff">{every(120).map((i) => { const k = (noise(i) + t * (0.12 + noise(i, 1) * 0.12)) % 1; return <circle key={i} cx={noise(i, 2) * 2400 - 240 + Math.sin(t + i) * 34} cy={k * 1500 - 250} r={4 + noise(i, 3) * 7} opacity={0.85} />; })}</g>;
    case "meteors": return <g strokeLinecap="round">{every(26).map((i) => { const k = (noise(i) + t * (0.5 + noise(i, 1) * 0.5)) % 1, a = noise(i, 2) * 2500 - 100, b = noise(i, 3) * 460 - 260; return <path key={i} d={`M${a - k * 640} ${b + k * 380}l${96 * k + 30} ${-(57 * k + 18)}`} stroke="#F2F6FF" strokeWidth={5} opacity={Math.sin(Math.PI * k)} />; })}</g>;
    case "fire": return <g>{every(17).map((i) => { const h = 190 + noise(i) * 130 + Math.sin(t * 9 + i * 2) * 34, a = -180 + i * 140; return <g key={i}><path d={`M${a - 100} 690Q${a - 70} ${690 - h * 0.6} ${a + Math.sin(t * 7 + i) * 26} ${690 - h}Q${a + 70} ${690 - h * 0.5} ${a + 100} 690Z`} fill="#E8622C" /><path d={`M${a - 56} 690Q${a - 34} ${690 - h * 0.36} ${a + Math.sin(t * 8 + i) * 14} ${690 - h * 0.62}Q${a + 40} ${690 - h * 0.3} ${a + 56} 690Z`} fill="#F8C64A" /></g>; })}</g>;
    case "smoke": return <g fill="#6A6A78">{every(12).map((i) => { const k = (noise(i) + t * 0.26) % 1; return <circle key={i} cx={x + (noise(i, 1) - 0.5) * 170 + k * 60} cy={y - k * 430} r={34 + k * 82} opacity={(1 - k) * 0.4} />; })}</g>;
    case "lightning": { const on = s < 0.5 || (s > 0.8 && s < 1); return on ? <g><rect x={-420} y={-330} width={2760} height={970} fill="#EAF2FF" opacity={Math.max(0, 0.75 - s * 1.7)} /><path d={`M${x + 50} -330L${x - 40} -40H${x + 34}L${x - 60} ${y - 160}H${x + 22}L${x - 20} ${y}L${x + 130} ${y - 230}H${x + 46}L${x + 130} -90H${x + 58}L${x + 150} -330Z`} fill="#FFF6BE" stroke="#F8D65A" strokeWidth={6} strokeLinejoin="round" /></g> : null; }
    case "confetti": return <g>{every(70).map((i) => { const k = (noise(i) + t * (0.2 + noise(i, 1) * 0.2)) % 1; return <rect key={i} x={noise(i, 2) * 2200 - 140 + Math.sin(t * 2 + i) * 30} y={k * 1400 - 260} width={17} height={26} fill={["#CF4037", "#EDBE2E", "#2F6FC2", "#2F8F5B", "#E58FA8"][i % 5]} transform={`rotate(${t * 160 + i * 50} ${noise(i, 2) * 2200 - 140} ${k * 1400 - 260})`} />; })}</g>;
    case "hearts": return <g>{every(9).map((i) => { const k = (noise(i) + t * 0.42) % 1; return <g key={i} transform={`translate(${x + (noise(i, 1) - 0.5) * 230 + Math.sin(t * 3 + i) * 16} ${y - k * 430}) scale(${0.7 + noise(i, 2) * 0.6})`} opacity={1 - k}><Item name="heart" t={t} /></g>; })}</g>;
    case "sparkle": { const k = Math.min(1, s / 0.3), r = 70 * (1 + 0.14 * Math.sin(t * 9)) * k; return <g transform={`translate(${x} ${y})`}><circle r={r * 2.3} fill="url(#ify-power)" /><circle r={(60 + s * 150) % 250} fill="none" stroke={POWER} strokeWidth={4} opacity={Math.max(0, 1 - ((60 + s * 150) % 250) / 250)} /><path d={`M0 ${-r}Q${r * 0.16} ${-r * 0.16} ${r} 0Q${r * 0.16} ${r * 0.16} 0 ${r}Q${-r * 0.16} ${r * 0.16} ${-r} 0Q${-r * 0.16} ${-r * 0.16} 0 ${-r}Z`} fill="#F2FFFC" stroke={POWER} strokeWidth={6} /></g>; }
    case "glow": return <g transform={`translate(${x} ${y})`}><circle r={330 + Math.sin(t * 5) * 22} fill="url(#ify-power)" opacity={Math.min(1, s * 2.5)} /></g>;
    case "shock": { const k = Math.min(1, s / 0.55); return <g transform={`translate(${x} ${y}) scale(1 .3)`} fill="none" stroke="#fff"><circle r={k * 900} strokeWidth={46 * (1 - k)} opacity={1 - k} /><circle r={k * 600} strokeWidth={30 * (1 - k)} opacity={1 - k} /></g>; }
    case "crack": { const k = ease(s / 0.35); return <g fill="none" stroke="#1C1826" strokeLinecap="round" strokeLinejoin="round">{every(9).map((i) => { const a = (i / 9) * Math.PI * 2 + noise(i), l = (240 + noise(i, 1) * 330) * k, px = Math.cos(a), py = Math.sin(a) * 0.3; return <path key={i} strokeWidth={9 - (i % 3) * 2} d={`M${x} ${y}L${x + px * l * 0.35 + 16} ${y + py * l * 0.35 - 7}L${x + px * l * 0.7 - 14} ${y + py * l * 0.7 + 8}L${x + px * l} ${y + py * l}M${x + px * l * 0.7 - 14} ${y + py * l * 0.7 + 8}l${px * 60 * k + 34 * k} ${py * 60 * k - 18 * k}`} />; })}</g>; }
    case "dust": return <g fill="#D9CDB8">{every(10).map((i) => { const k = Math.min(1, s / 0.9); return <circle key={i} cx={x + (i - 4.5) * 62 * (0.4 + k)} cy={y - Math.sin(k * 2) * 40 * noise(i)} r={(24 + noise(i, 1) * 30) * (0.5 + k * 0.6)} opacity={(1 - k) * 0.8} />; })}</g>;
  }
  return null;
};
const BEHIND = new Set(["meteors", "lightning", "fire", "glow", "crack", "shock"]);

/** One view, drawn from the film clock alone. */
const Shot: FC<{ view: TimedView; props: BaseProps; people: Record<string, Character>; places: Record<string, Place>; f: number; fps: number }> = ({ view, props, people, places, f, fps }) => {
  const seg = props.segments[view.passage], t = f / fps, s = (f - view.frame0) / fps, length = (view.frame1 - view.frame0) / fps;
  const bubble = useMemo(() => placeBubble(view, seg, people, fps), [view, seg, people, fps]);
  const crowd = useMemo(() => crowdFor(view, seg, people, fps, bubble), [view, seg, people, fps, bubble]);
  const time = view.time ?? "day", night = time === "night";
  if (view.screen) return <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%"><PuppetDefs /><g transform={`translate(960 540) scale(${1.005 + 0.025 * (s / length)}) translate(-960 -540)`}><ScreenShot screen={view.screen} people={people} t={t} s={s} length={length} dark={night} /></g></svg>;
  const { staged, camera } = sceneAt(view, seg, people, f, fps);
  const place = places[view.place ?? ""] ?? { set: "blank" }, set = SETS[place.set] ?? SETS.blank;
  const look = { wall: color(place.wall, set.wall), accent: color(place.accent, set.accent), t, night };
  const effects = view.fx ?? [], frozen = effects.some((e) => e.kind === "freeze"), still = frozen ? view.frame0 / fps : t;
  // Nearer layers travel further. A tight shot throws the set out of focus.
  // A painted plate ends sooner than a drawn set, so the camera stops at its edge.
  const layer = (depth: number, plate = false) => {
    const z = 1 + (camera.zoom - 1) * depth, stop = (v: number, size: number) => { const free = Math.max(0, size * 0.6 - size / 2 / z - 16 / z); return Math.min(size / 2 + free, Math.max(size / 2 - free, v)); };
    let x = W / 2 + (camera.x - W / 2) * depth, y = H / 2 + (camera.y - H / 2) * depth;
    if (plate) { x = stop(x, W); y = stop(y, H); }
    return `translate(${W / 2 + camera.shake[0]} ${H / 2 + camera.shake[1]}) scale(${z}) translate(${-x} ${-y})`; };
  const blur = Math.min(7, Math.max(0, camera.zoom - 1.25) * 3.4), extraBlur = blur * 0.7;
  const targets = Object.fromEntries(staged.map((p) => [p.actor.who, p.x])), order = [...staged].sort((a, b) => a.y - b.y);
  const talk = view.say ? Math.max(0, Math.sin(t * 15) * 0.6 + Math.sin(t * 23) * 0.4) * (s > 0.12 && s < Math.min(length - 0.1, 0.5 + view.say.text.length * 0.055) ? 1 : 0) : 0;
  const fxAt = (e: { x?: number; y?: number }) => ({ x: ((e.x ?? 50) / 100) * W, y: ((e.y ?? 70) / 100) * H });
  const thing = (o: NonNullable<TimedView["things"]>[number], i: number) => {
    const d = DEPTH[o.depth ?? "mid"], k = o.to ? ease(s / Math.max(0.4, length * 0.7)) : 0;
    let x = (o.x / 100) * W, y = o.y === undefined ? d.y : (o.y / 100) * H, z = d.s * (o.size ?? 1), r = 0;
    if (o.to) { x += ((o.to[0] / 100) * W - x) * k; y += ((o.to[1] / 100) * H - y) * k; }
    if (o.motion === "drop") { const q = Math.min(1, s / 0.45); y -= (1 - q * q) * 900 + (q >= 1 ? Math.abs(Math.sin((s - 0.45) * 12)) * 36 * Math.exp(-(s - 0.45) * 6) : 0); }
    if (o.motion === "float") y += Math.sin(t * 2 + i) * 13;
    if (o.motion === "spin") r = t * 220;
    if (o.motion === "shake") r = Math.sin(t * 34) * 4;
    if (o.motion === "grow") { const q = Math.min(1, s / 0.4); z *= 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2; }
    const ground = o.y === undefined && o.motion !== "float";
    return { y: d.y, el: <g key={"o" + i} transform={`translate(${x} ${y}) rotate(${r}) scale(${Math.max(0.001, z)})`}>{ground && <ellipse cx={0} cy={2} rx={70} ry={10} fill="url(#ify-shadow)" />}<Item name={o.item} t={still} color={o.color ? color(o.color, "#6FA8DC") : undefined} text={o.text} /></g> };
  };
  const things = (view.things ?? []).map(thing), grade = GRADE[time];
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: "absolute", overflow: "visible", filter: `${blur > 0.4 ? `blur(${((blur * props.width) / W).toFixed(2)}px)` : ""}${frozen ? " saturate(.35)" : ""}` || undefined }}>
        <g transform={layer(0.86)}>{place.art ? null : <NoMoon.Provider value={place.sky === "empty" || !!view.things?.some((o) => o.item === "moon")}><set.back {...look} t={still} /></NoMoon.Provider>}</g>
        {place.art && <g transform={layer(0.86, true)}><image href={staticFile(`ifyou/${place.art}.webp`)} x={-192} y={-108} width={2304} height={1296} preserveAspectRatio="xMidYMid slice" /></g>}
      </svg>
      {/* Most of the evening falls on the set, so the people stay readable. */}
      {grade && <AbsoluteFill style={{ ...grade, opacity: Number(grade.opacity) * 0.62, mixBlendMode: "multiply" }} />}
      {/* Remotion waits for this copy to load before it takes the frame. */}
      {place.art && <Img src={staticFile(`ifyou/${place.art}.webp`)} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: "absolute" }}>
        <PuppetDefs />
        <g transform={layer(0.86)}>{effects.filter((e) => BEHIND.has(e.kind)).map((e, i) => <Weather key={i} kind={e.kind} {...fxAt(e)} t={t} s={s} />)}</g>
        {/* Weather falls behind everyone, so it never crosses a face. */}
        <g transform={layer(0.93)}>{effects.filter((e) => !BEHIND.has(e.kind)).map((e, i) => <Weather key={i} kind={e.kind} {...fxAt(e)} t={t} s={s} />)}</g>
        <g transform={layer(CROWD_DEPTH)} style={{ filter: `${extraBlur > 0.4 ? `blur(${extraBlur.toFixed(2)}px)` : ""}${frozen ? " saturate(.35)" : ""}` || undefined }}>
          {crowd.map((c) => <Extra key={c.i} {...c} t={still} still={frozen} pose={view.crowd!.pose} emotion={view.crowd!.emotion ?? "neutral"} look={targets[view.crowd!.look ?? ""] === undefined ? undefined : targets[view.crowd!.look!] < c.x ? "left" : "right"} back={view.crowd!.facing === "back"} />)}
        </g>
        <g transform={layer(1)}>
          {things.filter((o) => o.y < DEPTH.front.y).map((o) => o.el)}
          {order.map((p, i) => <g key={p.actor.who}>{i === order.findIndex((q) => q.y === DEPTH.front.y) && things.filter((o) => o.y === DEPTH.front.y).map((o) => o.el)}<Puppet s={p} t={frozen && !p.glow ? still : t} targets={targets} talking={p.actor.who === view.say?.who ? talk : 0} /></g>)}
          {!order.some((q) => q.y === DEPTH.front.y) && things.filter((o) => o.y === DEPTH.front.y).map((o) => o.el)}
          {set.front && !place.art && <set.front {...look} />}
        </g>
      </svg>
      {grade && <AbsoluteFill style={{ ...grade, opacity: Number(grade.opacity) * 0.55, mixBlendMode: "multiply" }} />}
      {/* The wash darkens the picture but not the light in someone's eyes. */}
      {grade && staged.some((p) => p.glow && p.facing !== "back") && <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: "absolute", mixBlendMode: "screen" }}>
        <g transform={layer(1)}>{staged.filter((p) => p.glow && p.facing !== "back").map((p) => <circle key={p.actor.who} cx={p.head.x} cy={p.head.y} r={p.head.r * 1.5} fill="url(#ify-power)" opacity={0.7} />)}</g>
      </svg>}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 46%, transparent 58%, rgba(22,16,36,.34) 100%)" }} />
      {bubble && s > 0.06 && (() => {
        const k = Math.min(1, (s - 0.06) / 0.2), z = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, [a, b, c] = bubble.tail;
        const total = view.say!.text.length, visible = Math.ceil((s - 0.1) * 30);
        let seen = 0;
        return (
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: "absolute" }}>
            <g transform={`translate(${c[0]} ${c[1]}) scale(${z}) translate(${-c[0]} ${-c[1]})`}>
              <path d={`M${a}L${c}L${b}Z`} fill="#fff" stroke="#1C1826" strokeWidth={5} strokeLinejoin="round" />
              <rect x={bubble.x} y={bubble.y} width={bubble.w} height={bubble.h} rx={24} fill="#fff" stroke="#1C1826" strokeWidth={5} />
              <path d={`M${a}L${c}L${b}Z`} fill="#fff" />
              {bubble.lines.map((line, i) => { const from = seen; seen += line.length + 1; return <text key={i} x={bubble.x + 34} y={bubble.y + 24 + bubble.size * (0.93 + i * 1.2)} fontFamily="'Archivo Black','Noto Sans CJK SC',sans-serif" fontSize={bubble.size * 0.86} fill="#1C1826">{total > 0 ? line.slice(0, Math.max(0, visible - from)) : line}</text>; })}
            </g>
          </svg>
        );
      })()}
    </>
  );
};

export const IfYou: FC<BaseProps & { shots: IfShot[] }> = ({ shots, ...props }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), clock = { frame: f, fps };
  useMemo(() => addProps(shots[0].props), [shots]);
  const { views, people, places } = useMemo(() => ({
    views: compileViews(shots, props.segments, fps, props.durationInSeconds),
    people: Object.fromEntries((shots[0].cast ?? []).map((c) => [c.id, c])), places: shots[0].places ?? {},
  }), [shots, props.segments, fps, props.durationInSeconds]);
  const view = views.find((v) => f < v.frame1) ?? views[views.length - 1];
  for (const v of views) {
    const at = v.frame0 / fps;
    if (f < v.frame0 - 1 || f > v.frame1 + fps) continue;
    shotMark(clock, at);
    if (v.screen) sfx(clock, { chat: "blip", post: "pop", news: "swish2", counter: "tick", paper: "paper", list: "pencil", map: "pin", calendar: "flip", bars: "pop", closeup: "swish" }[v.screen.kind], at + 0.12, 0.4);
    if (v.say) sfx(clock, "pop", at + 0.08, 0.26);
    for (const e of v.fx ?? []) if (FX_SOUND[e.kind]) sfx(clock, FX_SOUND[e.kind], at + 0.03, 0.42);
    for (const o of v.things ?? []) if (o.motion && MOTION_SOUND[o.motion]) sfx(clock, MOTION_SOUND[o.motion], at + (o.motion === "drop" ? 0.44 : 0.05), 0.42);
    for (const a of v.cast ?? []) {
      const sound = a.pose && POSE_SOUND[a.pose];
      if (sound) sfx(clock, sound[0], at + sound[1], 0.36);
      for (const c of a.then ?? []) { const next = c.pose && POSE_SOUND[c.pose]; if (next) sfx(clock, next[0], Math.max(at, cueTime(props.segments[v.passage], c.cue)) + next[1], 0.36); }
    }
  }
  const has = (k: string) => !!view.fx?.some((e) => e.kind === k);
  ambient(clock, "amb_rain", has("rain"), 0.35);
  ambient(clock, "amb_fire", has("fire"), 0.35);
  ambient(clock, "amb_wind", has("snow"), 0.25);
  return <AbsoluteFill style={{ background: "#17112C", overflow: "hidden" }}><Shot key={view.index} view={view} props={props} people={people} places={places} f={f} fps={fps} /></AbsoluteFill>;
};
