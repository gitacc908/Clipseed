// Chronicle look-test pilot (Archimedes, ~30 s). A hand-written shot list over the engine, rendered with
//   npx remotion render src/chronicle/pilot.tsx ChroniclePilot out.mp4 --public-dir <dir with voice.wav, sfx/, fonts/, chronicle/>
// Studio's storyboard writer will produce these shot lists later; this file only proves the look.
import React from "react";
import { AbsoluteFill, Audio, Composition, Sequence, registerRoot, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Ink, Parchment, Stamp, Timeline, pop, type Pose, type Shot } from "./engine";
import { loadFont } from "../coach/common";

loadFont("Luckiest Guy", "LuckiestGuy.ttf");
loadFont("Cinzel", "Cinzel.ttf", "400 900");

const P = "chronicle/archimedes/";
const SKIN = "#C49C77";
const stand: Pose = { file: P + "stand.webp", w: 589, h: 1049, skin: SKIN,
  eyes: [{ x: 0.335, y: 0.222, rx: 0.085, ry: 0.047 }, { x: 0.695, y: 0.222, rx: 0.085, ry: 0.047 }] };
const point: Pose = { file: P + "point.webp", w: 742, h: 1184, skin: SKIN,
  eyes: [{ x: 0.31, y: 0.19, rx: 0.06, ry: 0.04 }, { x: 0.585, y: 0.2, rx: 0.075, ry: 0.042 }] };
const think: Pose = { file: P + "think.webp", w: 649, h: 1184 };
const shocked: Pose = { file: P + "shocked.webp", w: 765, h: 1184 };
const walk: Pose = { file: P + "walk.webp", w: 656, h: 1184 };
const WORKSHOP = "chronicle/sets-syracuse/workshop.webp";
const HARBOR = "chronicle/sets-syracuse/harbor.webp";
const WARM = "linear-gradient(180deg, rgba(255,190,120,0.35), rgba(255,140,60,0.15))";
const DUSK = "linear-gradient(180deg, rgba(150,80,160,0.35), rgba(255,140,60,0.3))";

const SPEED = 0.9; // narration was slowed with atempo=0.9
const at = (raw: number) => raw / SPEED;
const VOICE_END = 26.32;
const END = 30;

const Sand: React.FC<{ t: number }> = ({ t }) => {
  const dots = [];
  for (let i = 0; i < 90; i++) {
    const a = (i * 137.5 * Math.PI) / 180, r = Math.sqrt(i) * 11;
    const k = Math.min(1, Math.max(0, (t - i * 0.008) / 0.2));
    dots.push(<circle key={i} cx={Math.cos(a) * r * 1.6} cy={60 - Math.abs(Math.sin(a) * r) * 0.9} r={4 * k} fill="#B8893F" />);
  }
  return <>{dots}</>;
};

const Measures = (t: number) => {
  const sand = 0, stars = at(10.1) - at(9.08), circle = at(11.28) - at(9.08), pi = at(12.38) - at(9.08);
  const panel = (_i: number, from: number) => ({ opacity: Math.min(1, Math.max(0, (t - from) / 0.25)), transform: `translateY(${(1 - pop(Math.max(0, t - from), 0.4)) * 40}px)` });
  return (
    <Parchment t={t}>
      <div style={{ position: "absolute", top: 50, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 900, fontSize: 64, color: "#3B2614", letterSpacing: 4 }}>THINGS TO MEASURE</div>
      <svg viewBox="0 0 1500 900" style={{ position: "absolute", inset: 0 }}>
        <g transform="translate(260,430)"><g style={panel(0, sand)}><Sand t={t} /></g></g>
        <g transform="translate(750,420)"><g style={panel(1, stars)}>
          {[[-90, -40], [-20, -90], [60, -50], [100, 30], [-60, 50], [10, 10]].map(([x, y], i) => (
            <path key={i} transform={`translate(${x},${y}) scale(${1.4 + (i % 3) * 0.3})`} d="M0 -14 L4 -4 L14 0 L4 4 L0 14 L-4 4 L-14 0 L-4 -4 Z" fill="#C8941E" />))}
          <Ink d="M -90 -40 L -20 -90 L 60 -50 L 100 30" t={t} from={stars + 0.3} dur={0.6} w={3} />
        </g></g>
        <g transform="translate(1240,420)">
          <Ink d="M 120 0 A 120 120 0 1 1 119.9 -2" t={t} from={circle} dur={1.1} w={9} />
          <Ink d="M -120 0 L 120 0" t={t} from={circle + 1.0} dur={0.4} w={4} color="#8A5A2B" />
        </g>
        {["sand", "stars", "circles"].map((w, i) => (
          <text key={w} x={[260, 750, 1240][i]} y={640} textAnchor="middle" fontFamily="Cinzel" fontWeight={700} fontSize={48} fill="#5A3A20"
            opacity={Math.min(1, Math.max(0, (t - [sand, stars, circle][i] - 0.3) / 0.3))}>{w}</text>))}
        <text x={1240} y={740} textAnchor="middle" fontFamily="Cinzel" fontWeight={900} fontSize={64} fill="#8A2A1A"
          opacity={Math.min(1, Math.max(0, (t - pi) / 0.3))}>π ≈ 3.14</text>
      </svg>
    </Parchment>
  );
};

const Decree = (t: number) => {
  const stamp = at(15.52) - at(13.34);
  return (
    <Parchment t={t} tilt={1.2}>
      <svg viewBox="0 0 1500 900" style={{ position: "absolute", inset: 0 }}>
        <g transform="translate(750,190)">
          <path d="M -110 40 L -130 -50 L -60 0 L 0 -80 L 60 0 L 130 -50 L 110 40 Z" fill="#E0A82E" stroke="#8A5A10" strokeWidth={6} strokeLinejoin="round" />
          <circle cx={0} cy={-80} r={12} fill="#C23B22" /><circle cx={-130} cy={-50} r={10} fill="#2E6FB0" /><circle cx={130} cy={-50} r={10} fill="#2E6FB0" />
        </g>
      </svg>
      <div style={{ position: "absolute", top: 290, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 900, fontSize: 58, color: "#3B2614", letterSpacing: 5 }}>BY ORDER OF THE KING</div>
      <div style={{ position: "absolute", top: 420, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 700, fontSize: 64, color: "#5A3A20", lineHeight: 1.25 }}>
        Is my new crown<br />made of pure gold?</div>
      <Stamp text="UNSOLVED" t={t} at={stamp} x={1080} y={720} />
    </Parchment>
  );
};

const EndCard: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps - (VOICE_END + 0.3);
  if (t < 0) return null;
  const k = Math.min(1, t / 0.6);
  return (
    <AbsoluteFill style={{ background: `rgba(24,14,8,${k})`, alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: "Cinzel", fontWeight: 900, fontSize: 150, color: "#E8B84A", letterSpacing: 18, opacity: k, transform: `scale(${0.94 + 0.06 * pop(t, 0.6)})`,
        textShadow: "0 6px 30px rgba(232,184,74,0.35)" }}>ARCHIMEDES</div>
      <div style={{ fontFamily: "Cinzel", fontWeight: 700, fontSize: 44, color: "#D9C6A0", letterSpacing: 6, marginTop: 10, opacity: Math.min(1, Math.max(0, (t - 0.5) / 0.6)) }}>
        THE MAN WHO COULD NOT STOP ASKING</div>
    </AbsoluteFill>
  );
};

const SHOTS: Shot[] = [
  { start: 0, end: at(3.14), set: HARBOR, from: { x: 1000, y: 540, zoom: 1.08 }, to: { x: 760, y: 470, zoom: 1.35 }, particles: ["glints", "embers"], grade: DUSK,
    labels: [{ text: "syracuse", at: at(2.24) - 0.2, x: 470, y: 330, side: "right" }] },
  { start: at(3.14), end: at(6.44), set: WORKSHOP, from: { x: 960, y: 560, zoom: 1.06 }, to: { x: 960, y: 590, zoom: 1.15 }, particles: ["dust"], grade: WARM,
    actors: [{ pose: walk, x: 0, y: 1000, height: 560, walk: { from: 180, to: 860, dur: 2.0 }, show: [0, 2.0], light: "rgba(255,200,120,0.6)" },
      { pose: stand, x: 860, y: 1000, height: 560, show: [2.0, 99], light: "rgba(255,200,120,0.6)" }] },
  { start: at(6.44), end: at(8.0), set: WORKSHOP, from: { x: 900, y: 610, zoom: 1.85 }, to: { x: 905, y: 600, zoom: 2.0 }, blur: 5, particles: ["dust"], grade: WARM,
    actors: [{ pose: stand, x: 900, y: 1000, height: 600, light: "rgba(255,200,120,0.6)" }],
    labels: [{ text: "archimedes", at: at(7.02) - at(6.44) - 0.1, x: 1210, y: 420, side: "right" }] },
  { start: at(8.0), end: at(9.08), set: WORKSHOP, from: { x: 880, y: 540, zoom: 2.3 }, to: { x: 870, y: 520, zoom: 2.55 }, blur: 7, particles: ["dust"], grade: WARM,
    actors: [{ pose: think, x: 900, y: 1000, height: 640, light: "rgba(255,200,120,0.6)" }] },
  { start: at(9.08), end: at(13.34), from: { x: 960, y: 540, zoom: 1 }, to: { x: 960, y: 540, zoom: 1 }, insert: Measures },
  { start: at(13.34), end: at(16.82), from: { x: 960, y: 540, zoom: 1 }, to: { x: 960, y: 540, zoom: 1 }, insert: Decree },
  { start: at(16.82), end: at(19.04), set: WORKSHOP, from: { x: 900, y: 560, zoom: 1.7 }, to: { x: 890, y: 540, zoom: 2.1 }, blur: 4, timelapse: 2, grade: WARM,
    actors: [{ pose: think, x: 900, y: 1000, height: 600, light: "rgba(255,200,120,0.5)" }] },
  { start: at(19.04), end: at(20.02), set: WORKSHOP, from: { x: 880, y: 520, zoom: 2.5 }, to: { x: 880, y: 500, zoom: 2.7 }, blur: 9, particles: ["bubbles"],
    grade: "linear-gradient(180deg, rgba(120,190,255,0.35), rgba(255,255,255,0.15))",
    actors: [{ pose: think, x: 900, y: 1000, height: 640, light: "rgba(170,220,255,0.6)" }] },
  { start: at(20.02), end: at(21.06), set: WORKSHOP, from: { x: 900, y: 600, zoom: 1.6 }, to: { x: 900, y: 600, zoom: 1.75 }, blur: 4, shake: 14, grade: WARM, particles: ["bubbles"],
    actors: [{ pose: shocked, x: 900, y: 1000, height: 600, react: 0, light: "rgba(255,200,120,0.6)" }] },
  { start: at(21.06), end: at(22.12), set: HARBOR, from: { x: 960, y: 560, zoom: 1.1 }, to: { x: 1000, y: 560, zoom: 1.12 }, whip: true, particles: ["glints"], grade: DUSK,
    actors: [{ pose: walk, x: 0, y: 960, height: 470, walk: { from: 100, to: 1800, dur: 1.15 }, run: true, light: "rgba(255,150,120,0.6)" }] },
  { start: at(22.12), end: END, set: HARBOR, from: { x: 1000, y: 600, zoom: 1.6 }, to: { x: 1000, y: 560, zoom: 2.0 }, blur: 5, particles: ["sparkles", "glints"], grade: DUSK,
    actors: [{ pose: point, x: 1000, y: 1020, height: 640, react: at(23.0) - at(22.12) - 0.1, light: "rgba(255,170,120,0.55)" }] },
];

const S = (name: string, t: number, vol = 0.6) => (
  <Sequence from={Math.round(t * 24)} durationInFrames={72}><Audio src={staticFile(`sfx/${name}.ogg`)} volume={vol} /></Sequence>
);

const Pilot: React.FC = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Timeline shots={SHOTS} />
    <EndCard />
    <Audio src={staticFile("voice.wav")} />
    <Sequence durationInFrames={Math.round(at(3.14) * 24)}><Audio src={staticFile("sfx/amb_wind.ogg")} volume={0.12} /></Sequence>
    {S("whoosh_soft", at(3.14) - 0.1, 0.35)}
    {S("step1", at(3.14) + 0.4, 0.25)}{S("step2", at(3.14) + 0.9, 0.25)}{S("step1", at(3.14) + 1.4, 0.25)}
    {S("pop", at(7.02) - 0.1, 0.4)}
    {S("pop", at(2.24) - 0.2, 0.35)}
    {S("paper", at(9.08), 0.6)}
    {S("pencil", at(11.28), 0.45)}
    {S("paper", at(13.34), 0.6)}
    {S("stamp", at(15.52), 0.7)}
    {S("plop", at(19.04), 0.5)}
    {S("huh", at(20.02), 0.5)}
    {S("whoosh", at(21.06) - 0.05, 0.5)}
    {S("idea", at(23.0) - 0.1, 0.6)}
    {S("whoosh_soft", VOICE_END + 0.3, 0.4)}
  </AbsoluteFill>
);

registerRoot(() => (
  <Composition id="ChroniclePilot" component={Pilot} durationInFrames={END * 24} fps={24} width={1920} height={1080} />
));
