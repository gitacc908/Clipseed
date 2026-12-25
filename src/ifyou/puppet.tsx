// The jointed puppet: a glossy round head, big white eyes, a soft tube body and two-piece limbs.
import type { FC, ReactNode } from "react";
import { along, HEAD, type Character, type Emotion, type Staged } from "../../shared/ifyou";
import { color, INK, shade } from "./paint";
import { Item } from "./items";

type P = [number, number];
const SKIN = "#2A2147", SKIN_LIGHT = "#5A4C8C", SKIN_DARK = "#17112C";
/** The mark of the hero's power: the eyes light up. */
export const POWER = "#5FF2D6";

/** Shared gradients: one set per page is enough for any number of puppets. */
export const PuppetDefs: FC = () => (
  <defs>
    <radialGradient id="ify-head" cx="0.62" cy="0.26" r="0.86">
      <stop offset="0" stopColor={SKIN_LIGHT} /><stop offset="0.3" stopColor="#382D5E" /><stop offset="0.72" stopColor={SKIN} /><stop offset="1" stopColor={SKIN_DARK} />
    </radialGradient>
    <radialGradient id="ify-hand" cx="0.6" cy="0.3" r="0.8"><stop offset="0" stopColor={SKIN_LIGHT} /><stop offset="1" stopColor={SKIN} /></radialGradient>
    <linearGradient id="ify-side" x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity="0.2" /><stop offset="0.35" stopColor="#000" stopOpacity="0" /><stop offset="0.75" stopColor="#fff" stopOpacity="0.1" /><stop offset="1" stopColor="#000" stopOpacity="0.08" /></linearGradient>
    <radialGradient id="ify-shadow"><stop offset="0" stopColor="#120E20" stopOpacity="0.42" /><stop offset="0.6" stopColor="#120E20" stopOpacity="0.24" /><stop offset="1" stopColor="#120E20" stopOpacity="0" /></radialGradient>
    <radialGradient id="ify-power"><stop offset="0" stopColor={POWER} stopOpacity="0.75" /><stop offset="1" stopColor={POWER} stopOpacity="0" /></radialGradient>
  </defs>
);

const Tube: FC<{ points: P[]; width: number; fill: string }> = ({ points, width, fill }) => {
  const d = "M" + points.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L");
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={INK} strokeWidth={width + 4.4} />
      <path d={d} stroke={fill} strokeWidth={width} />
      <path d={d} stroke={shade(fill, 0.22)} strokeWidth={width * 0.22} transform={`translate(${width * 0.2} -1)`} opacity={0.55} />
    </g>
  );
};

const brows: Record<Emotion, [number, number]> = { // inner-end lift, height
  neutral: [0, 0], happy: [1, -3], laugh: [2, -5], smug: [-3, -2], sad: [8, 0], cry: [10, 0], worried: [8, -3], scared: [9, -7], shocked: [2, -10], angry: [-10, 5], annoyed: [-5, 4], asleep: [2, 3], strain: [-9, 5],
};
const Mouth: FC<{ emotion: Emotion; open: number; t: number }> = ({ emotion, open, t }) => {
  const line = { fill: "none", stroke: "#F4F0FA", strokeWidth: 3.2, strokeLinecap: "round" as const };
  if (open > 0.06 && !["asleep", "strain"].includes(emotion)) return <ellipse cx={0} cy={1} rx={7.5 - open * 1.5} ry={1.8 + open * 7.4} fill="#C93450" stroke="#7C1C35" strokeWidth={1.4} />;
  switch (emotion) {
    case "happy": return <path d="M-11 -3Q0 9 11 -3" {...line} />;
    case "laugh": return <g><path d="M-14 -5H14Q12 13 0 13Q-12 13 -14 -5Z" fill="#C93450" stroke="#F4F0FA" strokeWidth={2} /><path d="M-6 9Q0 5 6 9Q0 13 -6 9Z" fill="#F08A9C" /></g>;
    case "smug": return <path d="M-9 2Q4 5 11 -5" {...line} />;
    case "sad": case "cry": return <path d="M-9 5Q0 -5 9 5" {...line} />;
    case "worried": case "scared": return <path d={`M-11 1Q-7 ${-5 + Math.sin(t * 20)} -3 1T4 1T11 1`} {...line} />;
    case "shocked": return <ellipse cx={0} cy={3} rx={6.5} ry={9} fill="#C93450" stroke="#7C1C35" strokeWidth={1.4} />;
    case "angry": return <path d="M-9 4Q0 -3 9 4" {...line} />;
    case "strain": return <g><rect x={-11} y={-4} width={22} height={9} rx={3} fill="#F4F0FA" /><path d="M-4 -4V5M4 -4V5M-11 .5H11" stroke="#6A6180" strokeWidth={1.4} /></g>;
    case "asleep": return <ellipse cx={0} cy={2} rx={4} ry={3 + Math.sin(t * 2)} fill="#7C1C35" />;
    default: return <path d="M-7 1H7" {...line} />;
  }
};

export type FaceProps = { emotion: Emotion; turn: number; gaze: P; t: number; seed: number; open?: number; glow?: boolean; glasses?: boolean; simple?: boolean };
export const Face: FC<FaceProps> = ({ emotion, turn, gaze, t, seed, open = 0, glow, glasses, simple }) => {
  const cycle = (t + seed * 1.7) % 3.9, blink = cycle < 0.14 ? 0.1 : 1;
  const wide = emotion === "scared" || emotion === "shocked" ? 1.2 : 1;
  const lid = emotion === "annoyed" || emotion === "smug" ? 0.62 : emotion === "angry" ? 0.78 : emotion === "sad" ? 0.85 : 1;
  const closed = emotion === "asleep", squeezed = emotion === "strain" || emotion === "laugh";
  const shift = turn * 27, [lift, height] = brows[emotion];
  const eye = (side: -1 | 1) => {
    // Features slide round the ball: the far eye narrows as the head turns.
    const near = side * turn, narrow = 1 - Math.max(0, near) * 0.42, x = shift + side * 17 * (1 - Math.abs(turn) * 0.16), y = -5;
    const rx = 13 * narrow, ry = 16 * wide;
    const pupil = emotion === "scared" || emotion === "shocked" ? 4.1 : 6.3;
    return (
      <g key={side} transform={`translate(${x} ${y})`}>
        {squeezed ? <path d={side < 0 ? "M-8 -8L6 0L-8 8" : "M8 -8L-6 0L8 8"} fill="none" stroke="#F4F0FA" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          : closed ? <path d="M-9 0Q0 8 9 0" fill="none" stroke="#F4F0FA" strokeWidth={3.4} strokeLinecap="round" />
          : <g transform={`scale(1 ${blink})`}>
              {glow && <ellipse rx={rx + 13} ry={ry + 13} fill="url(#ify-power)" />}
              <ellipse rx={rx} ry={ry * lid} cy={ry * (1 - lid) * 0.6} fill={glow ? POWER : "#FCFBFF"} stroke={glow ? "#D9FFF7" : INK} strokeWidth={glow ? 2.6 : 1.5} />
              <circle cx={gaze[0] * (rx - pupil - 1.5)} cy={gaze[1] * (ry - pupil - 3) + 1} r={pupil} fill={glow ? "#F2FFFC" : "#15101F"} />
              {!glow && !simple && <circle cx={gaze[0] * (rx - pupil - 1.5) + 2} cy={gaze[1] * (ry - pupil - 3) - 1.4} r={1.9} fill="#fff" />}
            </g>}
        {!simple && <path d={`M${-10 * narrow} ${-24 + height - (side > 0 ? lift : 0)}Q0 ${-28 + height - lift / 2} ${10 * narrow} ${-24 + height - (side < 0 ? lift : 0)}`} fill="none" stroke="#F4F0FA" strokeWidth={3.6} strokeLinecap="round" />}
        {emotion === "cry" && !simple && [0, 1].map((i) => { const k = (t * 0.9 + i * 0.5 + (side > 0 ? 0.25 : 0)) % 1; return <path key={i} d="M0 -5Q5 2 0 5Q-5 2 0 -5Z" transform={`translate(${side * 7} ${ry + k * 24}) scale(${1.1 - k * 0.3})`} fill="#7CC8F2" opacity={1 - k * k} />; })}
        {glasses && <circle r={20} fill="#CFE8F7" fillOpacity={0.1} stroke="#E9E4D6" strokeWidth={4} />}
      </g>
    );
  };
  return (
    <g>
      {!simple && (emotion === "happy" || emotion === "laugh") && [-1, 1].map((s) => <ellipse key={s} cx={shift + s * 29} cy={16} rx={7} ry={4.4} fill="#D9577F" opacity={0.5} />)}
      {eye(-1)}{eye(1)}
      {glasses && <path d={`M${shift - 2} -7H${shift + 2}`} stroke="#E9E4D6" strokeWidth={4} />}
      <g transform={`translate(${shift * 1.1} 25)`}><Mouth emotion={emotion} open={open} t={t} /></g>
    </g>
  );
};

/** Hair sits behind the head (`back`) or caps it, always above the eyes. */
const Hair: FC<{ who: Character; turn: number; behind: boolean; fromBack?: boolean }> = ({ who, turn, behind, fromBack }) => {
  const c = color(who.hairColor, "#5B3A29"), o = { fill: c, stroke: INK, strokeWidth: 2.4, strokeLinejoin: "round" as const };
  const s = -turn * 10;
  const cap = fromBack ? "M-53 12Q-58 -58 0 -58Q58 -58 53 12Q0 34 -53 12Z" : `M-52 -18Q-48 -58 0 -59Q48 -58 52 -18Q${22 + s} -40 ${s} -36Q${-24 + s} -40 -52 -18Z`;
  if (behind) switch (who.hair) {
    case "long": return <path d="M-54 -20Q-62 50 -44 72H44Q62 50 54 -20Q0 -66 -54 -20Z" {...o} />;
    case "ponytail": return <path d={`M${s * 3 - 8} -44Q${s * 8 - 40} -40 ${s * 7 - 44} 22Q${s * 6 - 26} 8 ${s * 3 + 4} -30Z`} {...o} />;
    case "braids": return <g {...o}>{[-1, 1].map((k) => [0, 1, 2, 3].map((i) => <circle key={k + "" + i} cx={k * (52 - i)} cy={10 + i * 17} r={11 - i} />))}</g>;
    case "curly": return <g {...o}>{[...Array(9)].map((_, i) => { const a = Math.PI + (i / 8) * Math.PI; return <circle key={i} cx={Math.cos(a) * 48} cy={Math.sin(a) * 46 - 8} r={17} />; })}</g>;
    default: return null;
  }
  switch (who.hair) {
    case "none": return null;
    case "short": case "long": case "ponytail": case "braids": return <path d={cap} {...o} />;
    case "curly": return <g {...o}>{(fromBack ? [...Array(16)].map((_, i) => [(i % 4) * 26 - 39, Math.floor(i / 4) * 20 - 44]) : [[-38, -36], [-20, -46], [0, -50], [20, -46], [38, -36]]).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={14} />)}</g>;
    case "bun": return <g {...o}><circle cx={s} cy={-64} r={17} /><path d={cap} /></g>;
    case "buns": return <g {...o}><circle cx={-36 + s} cy={-48} r={16} /><circle cx={36 + s} cy={-48} r={16} /><path d={cap} /></g>;
    case "spiky": return <path d={`M-50 -20L-62 -44L-40 -42L-42 -70L-18 -54L-6 -80L10 -56L34 -74L36 -46L62 -46L50 -20Q${20 + s} -42 ${s} -34Q${-26 + s} -42 -50 -20Z`} {...o} />;
    case "cap": return <g {...o}><path d="M-52 -20Q-50 -60 0 -60Q50 -60 52 -20Q0 -36 -52 -20Z" />{!fromBack && <path d={`M${turn * 34 - 34} -29Q${turn * 60} -50 ${turn * 34 + 34} -29Q${turn * 58} -20 ${turn * 34 - 34} -29Z`} fill={shade(c, -0.25)} />}<circle cy={-59} r={4} /></g>;
    case "beanie": return <g {...o}><path d="M-52 -22Q-52 -66 0 -66Q52 -66 52 -22Z" /><rect x={-55} y={-36} width={110} height={17} rx={8} fill={shade(c, 0.25)} /><circle cy={-69} r={10} fill={shade(c, 0.4)} /></g>;
    case "balding": return <g {...o}>{[-1, 1].map((k) => <path key={k} d={`M${k * 50} -26Q${k * 66} -8 ${k * 53} 16Q${k * 45} -4 ${k * 50} -26Z`} />)}{!fromBack && <path d="M-14 -53Q0 -62 16 -53" fill="none" stroke={c} strokeWidth={4} />}</g>;
  }
  return null;
};
/** The hero's own mark: one curled lock that no other puppet has. */
const Lock: FC = () => <path d="M-3 -52Q-14 -78 6 -82Q24 -82 19 -67Q13 -76 7 -70Q1 -64 8 -52Z" fill="#EE6A4C" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />;

const Torso: FC<{ who: Character; fromBack: boolean; seated: boolean }> = ({ who, fromBack }) => {
  const c = color(who.color, "#6FA8DC"), a = color(who.accent, "#EDEBE6"), hero = who.id === "you";
  const long = who.top === "coat" || who.top === "dress", low = long ? 34 : 6;
  const shape = `M-30 -100Q0 -108 30 -100Q39 -98 40 -84L${who.top === "dress" ? 50 : 42} ${low - 4}Q${who.top === "dress" ? 50 : 42} ${low + 4} 34 ${low + 4}H-34Q${who.top === "dress" ? -50 : -42} ${low + 4} ${who.top === "dress" ? -50 : -42} ${low - 4}L-40 -84Q-39 -98 -30 -100Z`;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d={shape} fill={c} stroke={INK} strokeWidth={2.6} />
      {hero && <path d="M-40.500 -66H40.500L41.200 -46H-41.200Z" fill={a} />}
      {!fromBack && ["jacket", "suit", "coat"].includes(who.top) && <g>
        <path d={`M-10 -103H10L${long ? 8 : 9} ${low + 3}H${long ? -8 : -9}Z`} fill={a} stroke={INK} strokeWidth={1.6} />
        {who.top !== "jacket" && <path d="M-10 -103L-22 -84L-9 -58M10 -103L22 -84L9 -58" fill="none" stroke={shade(c, -0.35)} strokeWidth={3} />}
      </g>}
      {!fromBack && who.top === "hoodie" && <g>
        <path d="M-20 -34H20L25 -12H-25Z" fill={shade(c, -0.12)} stroke={shade(c, -0.35)} strokeWidth={1.4} />
        <path d="M-9 -99V-82M9 -99V-80" stroke="#F6F2E8" strokeWidth={3} />
      </g>}
      {!fromBack && who.top === "uniform" && <g><path d="M-14 -102L0 -88L14 -102" fill={a} stroke={INK} strokeWidth={1.6} /><rect x={12} y={-78} width={16} height={12} rx={2} fill={a} stroke={INK} strokeWidth={1.4} /></g>}
      {fromBack && who.top === "hoodie" && <path d="M-27 -101Q0 -62 27 -101Q0 -92 -27 -101Z" fill={shade(c, -0.16)} stroke={INK} strokeWidth={2} />}
      {!fromBack && (who.extra?.includes("tie") || who.top === "suit") && <path d="M-5 -101H5L3 -92L7 -56L0 -47L-7 -56L-3 -92Z" fill={color(who.accent === "white" || !who.accent ? "charcoal" : "black", "#23222E")} stroke={INK} strokeWidth={1.2} />}
      {!fromBack && who.extra?.includes("apron") && <path d="M-22 -80H22L32 2H-32Z" fill="#F3EEE2" stroke={INK} strokeWidth={2} />}
      {!fromBack && who.extra?.includes("badge") && <path d="M20 -80l4 7l8 1l-6 6l2 8l-8 -4l-7 4l1 -8l-6 -6l8 -1Z" fill="#EDBE2E" stroke={INK} strokeWidth={1.4} />}
      {who.extra?.includes("scarf") && <path d="M-32 -106Q0 -88 32 -106L34 -92Q0 -76 -34 -92Z" fill={shade(a, -0.05)} stroke={INK} strokeWidth={2} />}
      <path d={shape} fill="url(#ify-side)" />
      {who.top !== "dress" && !long && <path d={`M-36 ${low - 3}H36`} stroke={shade(c, -0.3)} strokeWidth={1.6} />}
    </g>
  );
};

const lookVector = (look: string | undefined, turn: number): P => {
  switch (look) {
    case "left": return [-1, 0]; case "right": return [1, 0]; case "up": return [0, -1]; case "down": return [0, 1]; case "viewer": return [0, 0];
    default: return [turn * 0.9, 0.05];
  }
};
export const inFront = new Set(["hold", "carry", "phone", "pray"]);
export const Puppet: FC<{ s: Staged; t: number; targets?: Record<string, number>; talking?: number }> = ({ s, t, targets, talking = 0 }) => {
  const { who, j, flip } = s, sign = flip ? -1 : 1;
  const fromBack = s.facing === "back";
  const aim = s.look && targets && targets[s.look] !== undefined ? (targets[s.look] < s.x ? "left" : "right") : s.look;
  // In the flipped drawing left and right change places.
  const seen = flip && (aim === "left" || aim === "right") ? (aim === "left" ? "right" : "left") : aim;
  let turn = s.facing === "left" ? -0.74 : s.facing === "right" ? 0.74 : 0;
  if (!fromBack && turn === 0 && (aim === "left" || aim === "right")) turn = aim === "left" ? -0.3 : 0.3;
  turn *= sign;
  const top = color(who.color, "#6FA8DC"), pants = color(who.pants, "#33324A"), shoes = who.height === "adult" || who.height === "tall" ? "#4A3A34" : "#F1EEE8";
  const sleeve = who.top === "tee" ? SKIN : top;
  const seated = ["sit", "desk"].includes(s.pose), h = s.headScale;
  const leg = (l: P[], k: string): ReactNode => {
    const [, knee, foot] = l, dx = s.facing === "left" || s.facing === "right" ? 7 : k === "l" ? -4 : 4;
    return (
      <g key={k}>
        {/* The trouser ends inside the shoe, not under it. */}
        <Tube points={[l[0], knee, [foot[0] + (knee[0] - foot[0]) * 0.22, foot[1] + (knee[1] - foot[1]) * 0.22]]} width={26} fill={pants} />
        <g transform={`translate(${foot[0]} ${foot[1]}) rotate(${s.rig.rot})`}>
          <path d={`M${-14 + dx * 0.4} 9Q${-16 + dx * 0.4} -9 ${dx * 0.8} -9Q${17 + dx * 0.7} -8 ${17 + dx} 9Z`} fill={shoes} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
        </g>
        {s.rig.thigh < 0.7 && <circle cx={knee[0]} cy={knee[1]} r={16} fill={shade(pants, 0.08)} stroke={INK} strokeWidth={2} />}
      </g>
    );
  };
  const arm = (a: P[], k: string, item?: ReactNode): ReactNode => {
    const hand = a[2], cut = along(a[1], (Math.atan2(hand[0] - a[1][0], hand[1] - a[1][1]) * 180) / Math.PI, 38);
    return (
      <g key={k}>
        {who.top === "tee" ? <><Tube points={a} width={19} fill={SKIN} /><Tube points={[a[0], along(a[0], (Math.atan2(a[1][0] - a[0][0], a[1][1] - a[0][1]) * 180) / Math.PI, 26)]} width={26} fill={top} /></>
          : <Tube points={[a[0], a[1], cut]} width={23} fill={sleeve} />}
        {item}
        <circle cx={hand[0]} cy={hand[1]} r={13} fill="url(#ify-hand)" stroke={INK} strokeWidth={2} />
      </g>
    );
  };
  const reachPose = ["point", "reach", "throw", "hold_up", "wave", "talk", "stand", "walk", "run", "sneak"].includes(s.pose);
  const [hl, hr] = [j.armL[2], j.armR[2]];
  const at: P = s.pose === "lift" ? [(hl[0] + hr[0]) / 2, Math.min(hl[1], hr[1], j.head[1] - HEAD * h - 6)] : reachPose ? hr : [(hl[0] + hr[0]) / 2, (hl[1] + hr[1]) / 2];
  const size = s.pose === "lift" ? 1.5 : s.pose === "carry" ? 1.15 : 0.62;
  const held = s.hold ? <g transform={`translate(${at[0]} ${at[1] - (s.pose === "lift" ? 4 : s.pose === "hold_up" ? 8 : 0)}) scale(${size * sign} ${size})`}><Item name={s.hold} t={t} from={s.pose === "lift" || s.pose === "hold_up" ? "bottom" : "middle"} /></g> : null;
  const overBody = !fromBack && (["hold", "carry", "phone", "pray", "think", "arms_crossed", "hands_hips", "desk", "sit", "shiver", "crouch", "kneel"].includes(s.pose));
  const body = `rotate(${j.angle} ${j.hip[0]} ${j.hip[1]}) translate(${j.hip[0]} ${j.hip[1]})`;
  const legs = [leg(j.legL, "l"), leg(j.legR, "r")];
  const arms = <>{arm(j.armL, "l")}{arm(j.armR, "r", reachPose ? held : null)}</>;
  const cape = who.extra?.includes("cape");
  const Cape = () => <path d={`M-28 -98Q-60 -20 ${-52 + Math.sin(t * 2.6) * 6} 62Q0 ${74 + Math.sin(t * 3) * 5} ${52 + Math.sin(t * 2.2) * 6} 62Q60 -20 28 -98Z`} fill={color(who.accent, "#CF4037")} stroke={INK} strokeWidth={2.4} transform={body} />;
  const inside = (
    <>
      {seated && s.pose === "sit" && <Seat side={s.facing === "left" || s.facing === "right"} />}
      {cape && !fromBack && <Cape />}
      {!overBody && !fromBack && s.facing !== "front" && arm(j.armL, "l")}
      {s.pose !== "sit_floor" && legs}
      {!overBody && !fromBack && s.facing === "front" && s.pose !== "sit_floor" && arms}
      {fromBack && arms}
      <g transform={body}><Torso who={who} fromBack={fromBack} seated={seated} /></g>
      {cape && fromBack && <Cape />}
      {s.pose === "sit_floor" && <>{legs}{arms}</>}
      {!overBody && !fromBack && s.facing !== "front" && arm(j.armR, "r", reachPose ? held : null)}
      <g transform={`translate(${j.head[0]} ${j.head[1]}) rotate(${j.headAngle}) scale(${h})`}>
        {!fromBack && <Hair who={who} turn={turn} behind />}
        <circle r={HEAD} fill="url(#ify-head)" stroke={INK} strokeWidth={2.8} />
        <path d="M22 -40Q38 -32 41 -16" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.5} />
        {!fromBack && <Face emotion={s.emotion} turn={turn} gaze={lookVector(seen, turn)} t={t} seed={s.seed} open={talking} glow={s.glow} glasses={who.extra?.includes("glasses")} />}
        <Hair who={who} turn={turn} behind={false} fromBack={fromBack} />
        {fromBack && <Hair who={who} turn={turn} behind />}
        {who.id === "you" && <Lock />}
        {who.extra?.includes("crown") && <path d="M-28 -50L-34 -82L-14 -66L0 -88L14 -66L34 -82L28 -50Z" fill="#EDBE2E" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />}
        {who.extra?.includes("headphones") && <g><path d="M-55 -4Q-56 -64 0 -64Q56 -64 55 -4" fill="none" stroke="#3A3A4C" strokeWidth={8} /><rect x={-64} y={-14} width={16} height={32} rx={7} fill="#CF4037" stroke={INK} strokeWidth={2} /><rect x={48} y={-14} width={16} height={32} rx={7} fill="#CF4037" stroke={INK} strokeWidth={2} /></g>}
      </g>
      {overBody && (inFront.has(s.pose) ? <>{held}{arms}</> : arms)}
      {held && !reachPose && !(overBody && inFront.has(s.pose)) && held}
      {s.pose === "desk" && <Desk />}
    </>
  );
  const lift = Math.max(0, -s.rig.dy) / 90, flat = Math.abs(s.rig.rot) > 45;
  return (
    <g transform={`translate(${s.x} ${s.y}) scale(${s.scale})`}>
      <ellipse cx={flat ? -70 * sign : 0} cy={2} rx={(flat ? 150 : 62) * (1 - lift * 0.35)} ry={flat ? 17 : 13} fill="url(#ify-shadow)" opacity={1 - lift * 0.45} />
      <g transform={flip ? "scale(-1 1)" : undefined}>{inside}</g>
    </g>
  );
};
const Seat: FC<{ side: boolean }> = ({ side }) => (
  <g stroke={INK} strokeWidth={2.4} strokeLinejoin="round">
    {side ? <><path d="M-34 -150H-24V-58H-34Z" fill="#C7793F" /><path d="M-36 -62H34V-50H-36Z" fill="#D98A4C" /></> : <><path d="M-40 -142Q0 -150 40 -142V-60H-40Z" fill="#C7793F" /><path d="M-44 -66H44V-52H-44Z" fill="#D98A4C" /></>}
    <path d="M-34 -50H-26L-28 2H-36ZM26 -50H34L36 2H28Z" fill="#6C7387" />
  </g>
);
const Desk: FC = () => (
  <g stroke={INK} strokeWidth={2.4} strokeLinejoin="round">
    <path d="M-72 -66H72V-44H-72Z" fill="#8D93A8" /><path d="M-66 -44H-56L-58 6H-68ZM56 -44H66L68 6H58Z" fill="#6C7387" />
    <path d="M-78 -92H78L86 -66H-86Z" fill="#DDA866" /><path d="M-86 -66H86V-59H-86Z" fill="#B9824A" />
    <path d="M-18 -88H20L24 -71H-20Z" fill="#F7F4EC" strokeWidth={1.6} />
  </g>
);

/** A bystander: the same puppet with fewer parts, for rows and crowds. */
export const Extra: FC<{ i: number; x: number; y: number; scale: number; t: number; pose?: string; emotion: Emotion; look?: string; back?: boolean; still?: boolean }> = ({ i, x, y, scale, t, pose = "stand", emotion, look, back, still }) => {
  const tops = ["#5C86BE", "#3E9C9A", "#7FB594", "#6E7690", "#B06B54", "#8A79B8", "#C9A24B", "#A9B4C6"], hairs = ["#4A3026", "#2E2530", "#8A4F2B", "#B98A4A", "#5B3A29", "#6B6470"];
  const styles = ["short", "curly", "bun", "none", "cap", "long", "beanie", "ponytail", "spiky", "braids"] as const;
  const c = tops[(i * 5 + 1) % tops.length], who = { id: "x", name: "", height: "kid", top: "hoodie", color: c, hair: styles[(i * 7 + 2) % styles.length], hairColor: hairs[(i * 3) % hairs.length] } as Character;
  const w = still ? 0 : Math.sin(t * (pose === "cheer" ? 9 : 2) + i * 1.9), hop = pose === "cheer" ? -Math.abs(w) * 12 : pose === "run" ? -Math.abs(Math.sin(t * 13 + i)) * 10 : w * 1.2;
  const low = pose === "kneel" ? 48 : pose === "sit" ? 40 : 0;
  const up = pose === "cheer", run = pose === "run" ? Math.sin(t * 13 + i) * 34 : 0;
  const armL: P[] = up ? [[-32, -198], [-74, -222], [-88 + w * 5, -268]] : [[-32, -198], [-44, -150], [-44 + run * 0.4, -106]];
  const armR: P[] = up ? [[32, -198], [74, -222], [88 + w * 5, -268]] : [[32, -198], [44, -150], [44 - run * 0.4, -106]];
  const turn = back ? 0 : look === "left" ? -0.7 : look === "right" ? 0.7 : ((i * 37) % 7 - 3) * 0.05;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx={0} cy={2} rx={58} ry={11} fill="url(#ify-shadow)" />
      <g transform={`translate(0 ${hop + low})`}>
        <Tube points={[[-17, -114], [-19 + run * 0.7, -14 - low]]} width={25} fill="#33324A" /><Tube points={[[17, -114], [19 - run * 0.7, -14 - low]]} width={25} fill="#33324A" />
        <Tube points={armL} width={22} fill={c} /><Tube points={armR} width={22} fill={c} />
        {[armL[2], armR[2]].map((p, k) => <circle key={k} cx={p[0]} cy={p[1]} r={12} fill={SKIN} stroke={INK} strokeWidth={2} />)}
        <path d="M-30 -214Q0 -222 30 -214Q40 -210 41 -194L42 -112H-42L-41 -194Q-40 -210 -30 -214Z" fill={c} stroke={INK} strokeWidth={2.6} />
        {i % 3 === 1 && !back && <path d="M-9 -216H9V-112H-9Z" fill="#E8E2D2" />}
        <g transform="translate(0 -260)">
          {!back && <Hair who={who} turn={turn} behind />}
          <circle r={HEAD} fill="url(#ify-head)" stroke={INK} strokeWidth={2.8} />
          {!back && <Face emotion={emotion} turn={turn} gaze={lookVector(look, turn)} t={still ? 1 : t} seed={i * 0.83} simple />}
          <Hair who={who} turn={turn} behind={false} fromBack={back} />
        </g>
      </g>
    </g>
  );
};
