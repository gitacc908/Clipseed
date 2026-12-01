// Пробный ролик ниши «Досье» (тру-крайм) поверх бумаги, ~22 с: пробковая доска, папка дела, полароиды, красная нить,
// документ с цензурой, бирка улики, полицейская лента. Дело Д. Б. Купера (1971). Каждая сцена — своя раскладка.
import type { FC } from "react";
import { Stage, Shot, CutOut, Stamp, Captions, COLORS, useUnits } from "../kit";
import { CamPath } from "../kit/motion";
import { Dymo, HandNote, MarkerCircle } from "../kit/paper";
import { Plane, Money, Pin, Cloud } from "../kit/shapes";
import { Polaroid, RedString, EvidenceTag, CaseFile, Redacted, CrimeTape } from "../kit/dossier";
import { layout } from "../kit/layout";
import type { BaseProps } from "../types";

const SEG = [
  { text: "November 1971. A man buys a plane ticket under the name Dan Cooper.", start: 0, end: 5.5 },
  { text: "He hijacks the flight, takes two hundred thousand dollars, and jumps.", start: 5.5, end: 11 },
  { text: "The FBI file runs to sixty volumes. Parts of it are still blacked out.", start: 11, end: 16.5 },
  { text: "Only a few bills were ever found. The man himself, never.", start: 16.5, end: 22 },
];

/** Набросок подозреваемого: серое лицо в очках, как на полицейском рисунке. */
const Sketch: FC = () => (
  <svg viewBox="0 0 100 100" width="100%" height="100%">
    <rect width="100" height="100" fill="#E9E3D6" />
    <path d="M22 100 C22 78 34 70 50 70 C66 70 78 78 78 100 Z" fill="#3B3632" />
    <path d="M42 70 L50 84 L58 70 Z" fill="#F2ECDF" />
    <ellipse cx="50" cy="44" rx="17" ry="21" fill="#CFC6B6" stroke="#2A2622" strokeWidth="1.6" />
    <path d="M33 36 C34 22 66 22 67 36 C62 30 40 30 33 36 Z" fill="#2A2622" />
    <rect x="37" y="40" width="11" height="7" rx="1.5" fill="#1A1714" />
    <rect x="52" y="40" width="11" height="7" rx="1.5" fill="#1A1714" />
    <path d="M48 43 L52 43" stroke="#1A1714" strokeWidth="1.6" />
    <path d="M44 57 C48 59 52 59 56 57" stroke="#2A2622" strokeWidth="1.6" fill="none" />
    <path d="M30 20 L70 20 M28 30 L72 26" stroke="#2A2622" strokeWidth="0.4" opacity="0.3" />
  </svg>
);

export const DossierPilot: FC<BaseProps> = () => {
  const u = useUnits();
  const { W, H } = u;
  const [s0, s1, s2, s3] = SEG;
  const L0 = layout("pile", u);
  const L1 = layout("orbit", u);
  const L2 = layout("thirds", u, { flip: true });
  const L3 = layout("hero", u, { seed: "d3" });
  const sq = (b: { x: number; y: number; w: number; h: number }) => Math.min(b.w, b.h);
  return (
    <Stage theme="paper" niche="crime">
      <Shot from={s0.start} to={s0.end} transition="none">
        <CamPath keys={[{ t: s0.start, x: W / 2, y: H / 2, zoom: 1.06 }, { t: s0.end, x: W * 0.47, y: H * 0.47, zoom: 1.1 }]}>
          <CaseFile {...L0.hero} title="Northwest Orient hijacking" caseNo="#71-305" stamp="UNSOLVED" stampAt={3.6} at={0.2}>
            <div style={{ padding: 24, fontFamily: "'Courier New',monospace", fontWeight: 700, fontSize: 30, color: "#17130F" }}>FEDERAL BUREAU OF INVESTIGATION</div>
          </CaseFile>
          <Polaroid {...L0.a} caption="Dan Cooper?" at={1.6} seed="p0"><Sketch /></Polaroid>
          <Dymo x={L0.label.x} y={L0.label.y} rot={L0.label.rot} text="NOV 24, 1971" at={0.9} />
          <HandNote x={L0.note.x - 140} y={L0.note.y} text="fake name?" at={2.6} size={64} rot={L0.note.rot} />
        </CamPath>
      </Shot>
      <Shot from={s1.start} to={s1.end} transition="whip">
        <Polaroid {...L1.hero} w={sq(L1.hero) * 0.85} h={sq(L1.hero)} caption="SUSPECT" at={5.7} seed="p1"><Sketch /></Polaroid>
        {[
          { b: L1.a, cap: "Flight 305", icon: <Plane fill={COLORS.blue} />, at: 6.2 },
          { b: L1.b, cap: "$200,000", icon: <Money />, at: 6.6 },
          { b: L1.c, cap: "jumped", icon: <Cloud />, at: 7.0 },
          { b: L1.d, cap: "Ariel, WA", icon: <Pin fill={COLORS.red} />, at: 7.4 },
        ].map((e, i) => (
          <Polaroid key={i} x={e.b.x} y={e.b.y} w={sq(e.b) * 0.95} h={sq(e.b) * 1.1} rot={e.b.rot} caption={e.cap} at={e.at} seed={`e${i}`}>{e.icon}</Polaroid>
        ))}
        <RedString links={[L1.a, L1.b, L1.c, L1.d].map((b) => [[L1.hero.x, L1.hero.y - sq(L1.hero) * 0.38], [b.x, b.y - sq(b) * 0.45]] as [[number, number], [number, number]])} at={8.2} dur={1.8} />
        <Dymo x={L1.label.x} y={L1.label.y} text="WHAT WE KNOW" at={6.0} />
      </Shot>
      <Shot from={s2.start} to={s2.end} transition="curl">
        <Redacted {...L2.hero} w={L2.hero.w * 1.05} title="FBI · FILE 164-81" at={11.2} redactAt={12.4}
          lines={["Subject left aircraft at [10,000 ft]", "near [Lake Merwin] at 8:13 PM.", "Witness [Florence Schaffner]", "described [dark sunglasses].", "Suspect list: [Richard McCoy],", "[Kenneth Christiansen], 800+"]} />
        <Dymo x={L2.label.x} y={L2.label.y} rot={L2.label.rot} text="60 VOLUMES" at={11.6} />
        <Stamp x={L2.a.x} y={L2.a.y} text="CLASSIFIED" size={70} at={14.6} />
        <HandNote x={L2.note.x} y={L2.note.y} text="why still hidden?" at={15.0} size={58} rot={L2.note.rot} />
      </Shot>
      <Shot from={s3.start} to={s3.end} transition="stamp">
        <CutOut x={L3.hero.x} y={L3.hero.y} w={sq(L3.hero)} h={sq(L3.hero)} rot={L3.hero.rot} at={16.7}><Money /></CutOut>
        <EvidenceTag x={L3.a.x - 90} y={L3.a.y + 40} w={520} h={260} rot={L3.a.rot} num={7} text="$5,800 found by a boy, 1980" at={17.4} />
        <MarkerCircle x={L3.hero.x} y={L3.hero.y} w={sq(L3.hero) * 1.05} h={sq(L3.hero) * 0.7} at={18.4} />
        <Dymo x={L3.label.x} y={L3.label.y} rot={L3.label.rot} text="THE REST?" at={19.2} color={COLORS.red} />
        <CrimeTape x={W / 2} y={H * 0.62} w={W * 1.3} rot={-7} at={20.0} />
      </Shot>
      <Captions segments={SEG} delay={0} />
    </Stage>
  );
};
