// Стиль «Тактика» — фишки войск (значки, квадраты, NATO) и Unit.
import React from "react";
import { Easing } from "remotion";
import { Item, textTag, useClock, useUnits, type ExitKind } from "../index";
import { FlagBox, type FlagCode, starPath } from "./flags";
import { BONE, SERIF, Z_UNITS, clamp, useView } from "./base";

// ───────────────────────── ФИШКИ NATO ─────────────────────────

export type UnitType = "infantry" | "armor" | "mech" | "motorized" | "artillery" | "recon" | "airborne" | "hq" | "engineer" | "naval" | "air"
  // древние и средневековые войска (до пороха): копейщики, мечники со щитами, лучники, конница, боевые слоны, галера
  | "spearmen" | "swordsmen" | "archers" | "cavalry" | "elephants" | "galley";
/** Типы войск до пороха — с ними не ставь танки, джипы, самолёты и флаги современных стран (проверяет lintTactical). */
export const ANCIENT_TYPES: UnitType[] = ["spearmen", "swordsmen", "archers", "cavalry", "elephants", "galley"];
const SIDE_COLORS: Record<string, string> = { red: "#9E2F28", blue: "#3B5D89", gray: "#5F6062", green: "#526A33", black: "#262420", tan: "#8A7253", white: "#D9D3C4" };
const sideColor = (side: string) => SIDE_COLORS[side] ?? side;

/** Условный знак NATO внутри фишки (холст 60×42). */
const UnitSymbol: React.FC<{ type: UnitType; ink: string }> = ({ type, ink }) => {
  const L = { stroke: ink, strokeWidth: 2.6, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const x0 = 9, y0 = 8, x1 = 51, y1 = 34;
  const X = <path d={`M${x0} ${y0} L${x1} ${y1} M${x1} ${y0} L${x0} ${y1}`} {...L} />;
  switch (type) {
    case "infantry": return X;
    case "armor": return <ellipse cx="30" cy="21" rx="14" ry="7.5" {...L} />;
    case "mech": return <>{X}<ellipse cx="30" cy="21" rx="14" ry="7.5" {...L} /></>;
    case "motorized": return <>{X}<path d="M30 8 V34" {...L} /></>;
    case "artillery": return <circle cx="30" cy="21" r="5" fill={ink} />;
    case "recon": return <path d={`M${x0} ${y1} L${x1} ${y0}`} {...L} />;
    case "airborne": return <>{X}<path d="M21 31 q4.5 -7 9 0 q4.5 -7 9 0" {...L} /></>;
    case "engineer": return <path d="M19 26 V16 H41 V26 M30 16 V26" {...L} />;
    case "hq": return <text x="30" y="27" textAnchor="middle" fontSize="15" fontWeight="900" fill={ink} fontFamily="Arial Black, sans-serif">HQ</text>;
    case "naval": return <path d="M12 22 H48 L43 30 H17 Z M24 22 V15 H34 V22 M29 15 V10" {...L} />;
    case "air": return <path d="M30 10 V32 M16 20 L44 20 M24 30 L36 30" {...L} />;
    case "spearmen": case "swordsmen": return X;
    case "archers": return <path d="M14 30 L46 12 M46 12 L38 12.5 M46 12 L42.5 19" {...L} />;
    case "cavalry": return <path d={`M${x0} ${y1} L${x1} ${y0}`} {...L} />;
    case "elephants": return <><ellipse cx="30" cy="21" rx="14" ry="7.5" {...L} /><path d="M44 21 Q48 28 45 33" {...L} /></>;
    case "galley": return <path d="M12 22 H48 L43 30 H17 Z M30 22 V9 M24 11 H36 V19 H24 Z" {...L} />;
  }
  return X;
};

const TG_SIDE: Record<string, [string, string]> = { red: ["#E54A3C", "#9E1A12"], blue: ["#4F7FF0", "#1A33A8"], gray: ["#8C8E92", "#4A4C50"], green: ["#7FA04C", "#3F5A1E"],
  black: ["#55524C", "#1C1A17"], tan: ["#C9A272", "#7E5E36"], white: ["#F4F1EA", "#BDB8AC"] };
const mixHex = (a: string, b: string, k: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, "0")).join("");
};
/** Фишка как у Tactical Genius: квадрат с градиентом и тонкой рамкой; пехота — косой крест, техника — диагональ со звёздочкой. */
// подпись войска («Heavy guns», «Landing fleet») — не мельче этого, px кадра: ролики смотрят с телефона (было 16–29 px);
// значок рисуется в единицах карты (растёт с наездом камеры), поэтому граница делится на zoom
const UNIT_LABEL_MIN = 38;

const SquareCounter: React.FC<{ side: string; type: UnitType; size: number; label?: string }> = ({ side, type, size, label }) => {
  const labelMin = UNIT_LABEL_MIN / useView().zoom; // значок в единицах карты — граница в px кадра
  const [hi, lo] = TG_SIDE[side] ?? [mixHex(side.startsWith("#") ? side : "#777777", "#ffffff", 0.25), side.startsWith("#") ? side : "#555555"];
  const id = `sq-${side.replace("#", "")}-${type}`;
  const vehicle = type === "armor" || type === "mech" || type === "motorized";
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg viewBox="0 0 40 40" width={size} height={size} style={{ display: "block", overflow: "visible" }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={hi} /><stop offset="1" stopColor={lo} /></linearGradient>
        </defs>
        <rect x="1" y="1" width="38" height="38" fill={`url(#${id})`} stroke="#0E0C0A" strokeWidth="2" />
        {vehicle ? (
          <>
            <path d="M2 2 H38 L2 38 Z" fill={mixHex(hi, "#ffffff", 0.55)} />
            <path d="M2 38 L38 2" stroke="#0E0C0A" strokeWidth="1.2" />
            <path d={starPath(7, 7, 3.2)} fill="#F2C94C" stroke="#7A5A10" strokeWidth="0.5" />
          </>
        ) : type === "infantry" || type === "airborne" ? (
          <path d="M5 5 L35 35 M35 5 L5 35" stroke="#0E0C0A" strokeWidth="1.6" />
        ) : (
          <g transform="translate(-10 -1) scale(1)"><UnitSymbol type={type} ink="#0E0C0A" /></g>
        )}
        <rect x="2.2" y="2.2" width="35.6" height="35.6" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
      </svg>
      {label ? (
        <div style={{ position: "absolute", left: "50%", top: size * 1.06, transform: "translateX(-50%)", whiteSpace: "nowrap", fontFamily: SERIF, fontWeight: 700, fontSize: Math.max(size * 0.42, labelMin), color: "#F4EFE3", textShadow: "0 1px 2px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.7)" }} {...textTag(label)}>{label}</div>
      ) : null}
    </div>
  );
};

// ── понятные значки войск (look="icon", по умолчанию): солдатики, танк, грузовик, БТР, джип, пушка, самолёт, корабль, палатка штаба.
// Плоские силуэты цвета стороны с тёмным контуром, холст 64×44 (низ — «земля»). Зритель без легенды видит, кто это.
const ICON_INK = "#14110D";
const IconSoldier: React.FC<{ cx: number; k?: number; fill: string; hi: string; tool?: "rifle" | "shovel" }> = ({ cx, k = 1, fill, hi, tool = "rifle" }) => (
  <g transform={`translate(${cx} 43) scale(${k})`} stroke={ICON_INK} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
    {/* винтовка (или лопата) за плечом */}
    {tool === "rifle" ? <path d="M4 -20 L10 -38" strokeWidth={2.6} /> : <><path d="M4 -18 L9 -36" strokeWidth={2.2} /><path d="M6.5 -38 L11.5 -35 L10 -31 L5 -34 Z" fill="#8C8577" /></>}
    {/* ноги, туловище, голова, каска */}
    <path d="M-5 0 V-10 H-0.6 V0 Z M0.6 0 V-10 H5 V0 Z" fill={fill} />
    <path d="M-6 -10 V-22 Q-6 -24 -4 -24 H4 Q6 -24 6 -22 V-10 Z" fill={hi} />
    <circle cx={0} cy={-27.5} r={4} fill="#E6D2B8" />
    <path d="M-6.2 -28.5 Q0 -37 6.2 -28.5 Z" fill={fill} />
  </g>
);
/** Древний воин: шлем с гребнем, щит; оружие — копьё, меч (со щитом-скутумом) или лук (без щита, колчан за спиной). */
const AncientSoldier: React.FC<{ cx: number; k?: number; fill: string; hi: string; arm: "spear" | "sword" | "bow" }> = ({ cx, k = 1, fill, hi, arm }) => (
  <g transform={`translate(${cx} 43) scale(${k})`} stroke={ICON_INK} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
    {arm === "spear" ? <><path d="M6 -2 L8.5 -46" strokeWidth={2} stroke="#5B4632" /><path d="M7.4 -50 L10.2 -44 L6.8 -44.4 Z" fill="#C9C2B3" strokeWidth={1} /></> : null}
    {arm === "bow" ? <><path d="M-6 -24 L-9 -32 M-4.5 -24 L-6.5 -33" strokeWidth={1.4} /><path d="M-8 -26 L-4 -12 L-7.5 -11 L-10.5 -24 Z" fill="#7A5A3A" strokeWidth={1.2} /></> : null}
    <path d="M-5 0 V-10 H-0.6 V0 Z M0.6 0 V-10 H5 V0 Z" fill={fill} />
    <path d="M-6 -10 V-22 Q-6 -24 -4 -24 H4 Q6 -24 6 -22 V-10 Z" fill={hi} />
    <circle cx={0} cy={-27.5} r={4} fill="#E6D2B8" />
    {/* шлем с поперечным гребнем */}
    <path d="M-5.6 -28 Q0 -35.5 5.6 -28 Z" fill="#B8A06A" />
    <path d="M-4 -33.5 Q0 -39 4 -33.5" fill="none" stroke="#9E1A12" strokeWidth={2.6} />
    {arm === "spear" ? <><circle cx={-2.5} cy={-16} r={7.2} fill={fill} /><circle cx={-2.5} cy={-16} r={1.8} fill="#C9A45C" strokeWidth={1} /></> : null}
    {arm === "sword" ? <><path d="M6 -14 L14 -24" stroke="#D9D4C8" strokeWidth={2.2} /><path d="M5 -12.5 L8 -15.5" strokeWidth={2.4} />
      <rect x={-10} y={-25} width={11} height={19} rx={2.5} fill={fill} /><path d="M-4.5 -24 V-7" stroke="#C9A45C" strokeWidth={1.4} /><circle cx={-4.5} cy={-15.5} r={2.2} fill="#C9A45C" strokeWidth={1} /></> : null}
    {arm === "bow" ? <><path d="M7 -36 Q17 -21 7 -6" fill="none" stroke="#5B4632" strokeWidth={2.2} /><path d="M7 -36 L7 -6" strokeWidth={0.8} /></> : null}
  </g>
);
const IconArt: React.FC<{ type: UnitType; fill: string; hi: string; lo: string }> = ({ type, fill, hi, lo }) => {
  const S = { stroke: ICON_INK, strokeWidth: 1.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  // техника — тоньше контур и объём градиентом (свет сверху): реалистичнее плоской заливки (жалоба коллеги 2026-10-26)
  const T = { stroke: ICON_INK, strokeWidth: 1.1, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const gid = `ia${fill.replace(/[^0-9a-z]/gi, "")}`; // одинаковый цвет — одинаковый градиент, повтор id безвреден
  const body = `url(#${gid}b)`, top = `url(#${gid}t)`, steel = `url(#${gid}s)`;
  const defs = (
    <defs>
      <linearGradient id={`${gid}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hi} /><stop offset="0.45" stopColor={fill} /><stop offset="1" stopColor={lo} /></linearGradient>
      <linearGradient id={`${gid}t`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={mixHex(hi, "#ffffff", 0.25)} /><stop offset="1" stopColor={fill} /></linearGradient>
      <linearGradient id={`${gid}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4A4540" /><stop offset="1" stopColor="#1C1916" /></linearGradient>
    </defs>
  );
  // гусеница: лента, катки со ступицами, ведущее колесо спереди, ленивец сзади
  const tracks = (x: number, w: number, n: number) => (
    <>
      <rect x={x} y={30.5} width={w} height={10.5} rx={5.2} fill={steel} {...T} />
      <path d={`M${x + 5} 31.6 H${x + w - 5}`} stroke="#6E675E" strokeWidth={0.9} strokeDasharray="1.6 1.4" />
      {Array.from({ length: n }, (_, i) => {
        const cx = x + 8.5 + (i * (w - 17)) / Math.max(1, n - 1);
        return <g key={i}><circle cx={cx} cy={36} r={3.6} fill="#5E584F" stroke={ICON_INK} strokeWidth={0.8} /><circle cx={cx} cy={36} r={1.3} fill="#2A2622" /></g>;
      })}
    </>
  );
  const tyre = (cx: number, cy: number, r: number) => (
    <g key={`t${cx}`}><circle cx={cx} cy={cy} r={r} fill="#211E1B" stroke={ICON_INK} strokeWidth={1} /><circle cx={cx} cy={cy} r={r * 0.5} fill="#77706A" /><circle cx={cx} cy={cy} r={r * 0.18} fill="#2A2622" /></g>
  );
  switch (type) {
    case "armor": // средний танк в профиль, носом вправо: гусеница с катками, наклонный лоб, башня с маской, ствол с дульным тормозом
      return (
        <g>
          {defs}
          {tracks(5, 51, 5)}
          <path d="M4 31 L7 24.5 H47 L57 27.5 L59 31 Z" fill={body} {...T} />
          <path d="M6 24.5 H48" stroke={mixHex(hi, "#ffffff", 0.4)} strokeWidth={0.9} />
          <path d="M20 24.5 L23 16.5 Q24 14 27.5 14 H39 Q42.5 14 43.5 17 L45.5 24.5 Z" fill={top} {...T} />
          <rect x={27.5} y={10.6} width={7} height={3.6} rx={1.2} fill={fill} {...T} />
          <rect x={44} y={16.4} width={4.2} height={5.4} rx={1} fill={lo} {...T} />
          <rect x={48} y={17.9} width={13.2} height={2.4} fill={lo} {...T} />
          <rect x={60.4} y={17.1} width={3.2} height={4} rx={0.6} fill={lo} {...T} />
          <path d="M10 28 H18 M24 28 H30" stroke={ICON_INK} strokeWidth={0.8} opacity={0.55} />
        </g>
      );
    case "mech": // БТР: колёсный высокий корпус с наклонными бортами, люки, пулемёт
      return (
        <g>
          {defs}
          <path d="M4 32 V23 L9 15 H44 L56 22 L59 27 V32 Z" fill={body} {...T} />
          <path d="M9 15 H44" stroke={mixHex(hi, "#ffffff", 0.4)} strokeWidth={0.9} />
          <path d="M16 15 V12 H26 V15" fill={top} {...T} />
          <path d="M26 13 H38" stroke={ICON_INK} strokeWidth={1.8} strokeLinecap="round" />
          <path d="M46 20 L51 22.5" stroke="#CFE3EF" strokeWidth={1.6} />
          <path d="M12 20 H20 M24 20 H32" stroke={ICON_INK} strokeWidth={0.9} opacity={0.6} />
          {[tyre(13, 34.5, 5.6), tyre(28, 34.5, 5.6), tyre(48, 34.5, 5.6)]}
        </g>
      );
    case "motorized": // грузовик: капот и кабина спереди, кузов под тентом с дугами, сдвоенные задние колёса
      return (
        <g>
          {defs}
          <path d="M4 32 V14 Q4 10.5 7.5 10.5 H38 V32 Z" fill={top} {...T} />
          <path d="M12 11 V31 M21 11 V31 M30 11 V31" stroke={ICON_INK} strokeWidth={0.8} opacity={0.45} />
          <path d="M38 32 V17 H47 L50 22 H58 Q60 22 60 24 V32 Z" fill={body} {...T} />
          <path d="M40.5 19 H46 L48.3 22.5 H40.5 Z" fill="#CFE3EF" {...T} strokeWidth={0.8} />
          <rect x={58.4} y={25} width={2.2} height={2.6} fill="#E8D9A0" stroke={ICON_INK} strokeWidth={0.6} />
          <path d="M3 32.5 H61" stroke={ICON_INK} strokeWidth={1.2} />
          {[tyre(11, 35.5, 5.4), tyre(23, 35.5, 5.4), tyre(51, 35.5, 5.4)]}
        </g>
      );
    case "recon": // джип: открытый корпус, складное стекло, запаска сзади, антенна
      return (
        <g>
          {defs}
          <path d="M6 33 V24 L11 22 H36 L40 19 H43 L42 24 H55 Q59 24 59 27 V33 Z" fill={body} {...T} />
          <path d="M40 19 L35 12" stroke={ICON_INK} strokeWidth={1.4} />
          <path d="M14 22 Q20 18.5 27 22" fill="none" stroke={ICON_INK} strokeWidth={1} />
          <path d="M9 22 L7 6" stroke={ICON_INK} strokeWidth={0.9} />
          <circle cx={5} cy={28} r={3.6} fill="#211E1B" stroke={ICON_INK} strokeWidth={0.9} />
          {[tyre(17, 35, 6), tyre(48, 35, 6)]}
        </g>
      );
    case "artillery": // полевая пушка: длинный ствол с откатником, щит, станины, колесо со спицами
      return (
        <g>
          {defs}
          <path d="M24 34 L3 41 M26 35 L9 42" stroke={ICON_INK} strokeWidth={2.6} strokeLinecap="round" />
          <path d="M22 28.5 L61 10.5" stroke={ICON_INK} strokeWidth={5.4} strokeLinecap="round" />
          <path d="M22 28.5 L61 10.5" stroke={lo} strokeWidth={3.4} strokeLinecap="round" />
          <path d="M21 27 L39 18.8" stroke={ICON_INK} strokeWidth={7} strokeLinecap="round" />
          <path d="M21 27 L39 18.8" stroke={fill} strokeWidth={5} strokeLinecap="round" />
          <path d="M17 17 L31 13.5 L33.5 31 L19.5 33 Z" fill={top} {...T} />
          <circle cx={26} cy={34} r={7.6} fill="#2A2622" stroke={ICON_INK} strokeWidth={1} />
          {Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return <path key={i} d={`M26 34 L${(26 + Math.cos(a) * 6.4).toFixed(1)} ${(34 + Math.sin(a) * 6.4).toFixed(1)}`} stroke="#77706A" strokeWidth={0.9} />; })}
          <circle cx={26} cy={34} r={1.6} fill="#77706A" />
        </g>
      );
    case "air": // истребитель сверху, носом вправо: стреловидные крылья, стабилизатор, фонарь кабины, диск винта
      return (
        <g>
          {defs}
          <path d="M33 20 L25 2.5 Q24 1 26 1 H29.5 L41 20 Z" fill={top} {...T} />
          <path d="M33 24 L25 41.5 Q24 43 26 43 H29.5 L41 24 Z" fill={body} {...T} />
          <path d="M10 20.5 L5 12 H8.5 L15 20.5 Z M10 23.5 L5 32 H8.5 L15 23.5 Z" fill={fill} {...T} />
          <path d="M3 22 Q3 19.6 7 19.4 L50 18.6 Q58 19 61 22 Q58 25 50 25.4 L7 24.6 Q3 24.4 3 22 Z" fill={body} {...T} />
          <path d="M8 22 H50" stroke={mixHex(hi, "#ffffff", 0.45)} strokeWidth={0.8} />
          <ellipse cx={44.5} cy={22} rx={4.6} ry={1.9} fill="#CFE3EF" stroke={ICON_INK} strokeWidth={0.8} />
          <ellipse cx={62} cy={22} rx={1.1} ry={7.5} fill="rgba(220,220,220,0.35)" stroke="rgba(20,17,13,0.5)" strokeWidth={0.6} />
        </g>
      );
    case "naval": // эсминец в профиль, носом вправо: корпус с подъёмом к носу, ватерлиния, надстройка ярусами, труба, мачта, башни, бурун
      return (
        <g>
          {defs}
          <path d="M1 31.5 Q14 30.5 63 27.5 L60 34 Q57.5 39.5 52 40 H10 Q5 39.5 3 36 Z" fill={body} {...T} />
          <path d="M3 36.4 Q30 37 60 34.2" stroke="#7A2E22" strokeWidth={1.6} fill="none" />
          <path d="M22 30.6 V24 H41 V29.4" fill={top} {...T} />
          <path d="M33 24 V18 H40 V24" fill={top} {...T} />
          <path d="M34.5 18 V15.5 H39 V18" fill={fill} {...T} />
          <path d="M25 24 L26.2 15 H31 L30.6 24 Z" fill={fill} {...T} />
          <path d="M26.1 15.6 H31" stroke="#1C1916" strokeWidth={1.6} />
          <path d="M37 15.5 V4 M33.5 7.5 H40.5" stroke={ICON_INK} strokeWidth={0.9} />
          <path d="M47 28.6 V25.6 Q47 24.6 48 24.6 H53 V28.3 Z" fill={fill} {...T} />
          <path d="M53 26 L59.5 25" stroke={ICON_INK} strokeWidth={1.3} />
          <path d="M8 30.9 V28 H13 Q14 28 14 29 V30.6 Z" fill={fill} {...T} />
          <path d="M8 29 L2.5 28.2" stroke={ICON_INK} strokeWidth={1.3} />
          <path d="M57 38.5 Q61 37.5 63.5 35.5 M3 39 Q-0.5 38 -2 36.5" stroke="rgba(255,255,255,0.75)" strokeWidth={1.1} fill="none" />
        </g>
      );
    case "hq": // палатка штаба с антенной
      return (
        <g>
          <path d="M6 41 L32 11 L58 41 Z" fill={fill} {...S} />
          <path d="M27 41 L32 27 L37 41 Z" fill={ICON_INK} />
          <path d="M44 24 V4 M40 8 Q44 4 48 8" {...S} />
        </g>
      );
    case "airborne": // десантник под куполом
      return (
        <g>
          <path d="M12 16 Q32 -6 52 16 Q42 12 32 16 Q22 12 12 16 Z" fill={hi} {...S} />
          <path d="M13 15 L29 30 M51 15 L35 30 M32 16 V22" stroke={ICON_INK} strokeWidth={1} />
          <IconSoldier cx={32} k={0.62} fill={fill} hi={hi} />
        </g>
      );
    case "engineer": // сапёры: двое с лопатами
      return (
        <g>
          <IconSoldier cx={22} k={0.9} fill={fill} hi={hi} tool="shovel" />
          <IconSoldier cx={42} k={0.9} fill={fill} hi={hi} tool="shovel" />
        </g>
      );
    case "spearmen": case "swordsmen": case "archers": { // древние воины: трое, передний крупнее
      const arm = type === "spearmen" ? "spear" : type === "swordsmen" ? "sword" : "bow";
      return (
        <g>
          <AncientSoldier cx={17} k={0.82} fill={lo} hi={fill} arm={arm} />
          <AncientSoldier cx={47} k={0.82} fill={lo} hi={fill} arm={arm} />
          <AncientSoldier cx={32} k={1} fill={fill} hi={hi} arm={arm} />
        </g>
      );
    }
    case "cavalry": // всадник с копьём: конь в профиль, попона цвета стороны
      return (
        <g {...S}>
          <path d="M14 21 Q8 24 9 33" fill="none" stroke="#3E2A1A" strokeWidth={2.6} />
          {[17, 23, 39, 45].map((x) => <path key={x} d={`M${x} 28 V42`} stroke="#4A3220" strokeWidth={3.4} />)}
          <path d="M13 22 Q13 16 21 16 H40 Q46 16 48 19 L50 22 Q50 29 43 30 H20 Q13 30 13 22 Z" fill="#6B4A2E" />
          <path d="M44 19 L51 8 Q54 5 58 8 L61 13 Q60 16 56.5 15 L53 15 L49 23 Z" fill="#6B4A2E" />
          <path d="M22 16 H38 V25 Q30 28 22 25 Z" fill={fill} />
          <path d="M26 16 V6 Q26 4 28 4 H33 Q35 4 35 6 V16 Z" fill={hi} />
          <circle cx={30.5} cy={0.5} r={3.6} fill="#E6D2B8" />
          <path d="M26.4 0.5 Q30.5 -6.5 34.6 0.5 Z" fill="#B8A06A" />
          <path d="M22 14 L63 1" stroke="#5B4632" strokeWidth={2} /><path d="M63 1 L58 0.5 L59.5 4.5 Z" fill="#C9C2B3" strokeWidth={1} />
        </g>
      );
    case "elephants": // боевой слон с башенкой цвета стороны
      return (
        <g {...S}>
          {[14, 22, 36, 44].map((x) => <rect key={x} x={x} y={30} width={6.5} height={12} rx={1.5} fill="#7D786E" />)}
          <ellipse cx={30} cy={25} rx={21} ry={11} fill="#8F8A80" />
          <path d="M55 21 Q63 30 58 41" fill="none" stroke={ICON_INK} strokeWidth={6} />
          <path d="M55 21 Q63 30 58 41" fill="none" stroke="#8F8A80" strokeWidth={3.4} />
          <circle cx={50} cy={19} r={9} fill="#8F8A80" />
          <ellipse cx={45} cy={20} rx={5} ry={7.5} fill="#78736A" />
          <path d="M53 27 Q60 29 62 25" fill="none" stroke="#F2EDE2" strokeWidth={2.2} />
          <rect x={18} y={5} width={20} height={10} rx={1.5} fill={fill} />
          <path d="M18 8 H38" stroke={hi} strokeWidth={2} /><path d="M33 5 L36 -3" strokeWidth={1.6} />
        </g>
      );
    case "galley": // галера: корпус с тараном, вёсла, прямой парус
      return (
        <g {...S}>
          {[14, 22, 30, 38, 46].map((x) => <path key={x} d={`M${x} 33 L${x - 6} 42`} stroke="#5B4632" strokeWidth={1.6} />)}
          <path d="M30 28 V3" strokeWidth={2.2} />
          <path d="M19 5 H41 L42 22 H18 Z" fill={hi} />
          <path d="M19 11 H41 M18.5 16.5 H41.5" stroke={fill} strokeWidth={2} />
          <path d="M2 26 Q4 30 10 33 H52 L57 30 L63 31 L56 35 Q50 37 10 36 Q4 34 2 26 Z" fill={fill} />
        </g>
      );
    default: // пехота: трое солдат, передний крупнее
      return (
        <g>
          <IconSoldier cx={17} k={0.82} fill={lo} hi={fill} />
          <IconSoldier cx={47} k={0.82} fill={lo} hi={fill} />
          <IconSoldier cx={32} k={1} fill={fill} hi={hi} />
        </g>
      );
  }
};
/** Значок войск в цвете стороны (холст 64×44), подпись — под ним. */
const IconCounter: React.FC<{ side: string; type: UnitType; size: number; label?: string }> = ({ side, type, size, label }) => {
  const labelMin = UNIT_LABEL_MIN / useView().zoom; // значок в единицах карты — граница в px кадра
  const [hi0, lo0] = TG_SIDE[side] ?? [mixHex(side.startsWith("#") ? side : "#777777", "#ffffff", 0.3), side.startsWith("#") ? side : "#555555"];
  // техника — цвет стороны, приглушённый к защитному (чистый синий/красный выглядел игрушкой); люди и палатка — как были
  const VEHICLES: UnitType[] = ["armor", "mech", "motorized", "recon", "artillery", "air", "naval"];
  const mute = VEHICLES.includes(type);
  const hi = mute ? mixHex(hi0, "#7A7A66", 0.32) : hi0, lo = mute ? mixHex(lo0, "#26261E", 0.3) : lo0;
  const fill = mixHex(hi, lo, 0.45);
  const h = size * (44 / 64);
  return (
    <div style={{ position: "relative", width: size, height: h }}>
      <svg viewBox="0 0 64 44" width={size} height={h} style={{ display: "block", overflow: "visible" }}>
        {/* светлая «подложка» под силуэтом — значок читается и на тёмном рельефе, и на спутнике */}
        <ellipse cx={32} cy={41.5} rx={30} ry={3.5} fill="rgba(0,0,0,0.35)" />
        <IconArt type={type} fill={fill} hi={hi} lo={lo} />
      </svg>
      {label ? (
        <div style={{ position: "absolute", left: "50%", top: h * 1.04, transform: "translateX(-50%)", whiteSpace: "nowrap", fontFamily: SERIF, fontWeight: 700, fontSize: Math.max(size * 0.3, labelMin), color: BONE, textShadow: "0 1px 3px rgba(0,0,0,0.9)" }} {...textTag(label)}>{label}</div>
      ) : null}
    </div>
  );
};

export type UnitLook = "icon" | "square" | "nato";
/** Размер значка на экране (ширина, высота) при size: значок шире квадрата, ниже него (на дальнем плане — не меньше ~60 px, читается с телефона). */
export const lookBox = (look: UnitLook, size: number): [number, number] =>
  look === "icon" ? [size * 1.3, size * 1.3 * (44 / 64)] : look === "square" ? [size * 0.78, size * 0.78] : [size, size * 0.7];

/** Одна фишка (в начале координат), размер size — ширина в единицах. look="icon" — значок (по умолч.), "square" — квадрат TG, "nato" — фишка NATO с эшелоном. */
const Counter: React.FC<{ side: string; type: UnitType; size: number; echelon?: string; label?: string; look?: UnitLook }> = ({ side, type, size, echelon, label, look = "icon" }) => {
  const labelMin = UNIT_LABEL_MIN / useView().zoom; // значок в единицах карты — граница в px кадра
  if (look === "icon") return <IconCounter side={side} type={type} size={lookBox("icon", size)[0]} label={label} />;
  if (look === "square") return <SquareCounter side={side} type={type} size={size * 0.78} label={label} />;
  const c = sideColor(side);
  const ink = side === "white" ? "#1A1712" : "#F4EFE3";
  return (
    <div style={{ position: "relative", width: size, height: size * 0.7 }}>
      {echelon ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: -size * 0.3, textAlign: "center", fontFamily: "'Arial Black',sans-serif", fontWeight: 900, fontSize: size * 0.22, color: "#F4EFE3", letterSpacing: 1, textShadow: "0 1px 2px rgba(0,0,0,0.9)" }}>{echelon}</div>
      ) : null}
      <svg viewBox="0 0 60 42" width={size} height={size * 0.7} style={{ display: "block", overflow: "visible" }}>
        <rect x="1.5" y="1.5" width="57" height="39" rx="2.5" fill={c} stroke="#14120E" strokeWidth="2.6" />
        <rect x="3.6" y="3.6" width="52.8" height="34.8" rx="1.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <UnitSymbol type={type} ink={ink} />
      </svg>
      {label ? (
        <div style={{ position: "absolute", left: "50%", top: size * 0.74, transform: "translateX(-50%)", whiteSpace: "nowrap", fontFamily: SERIF, fontWeight: 700, fontSize: Math.max(size * 0.26, labelMin), color: "#F4EFE3", textShadow: "0 1px 2px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.7)" }} {...textTag(label)}>{label}</div>
      ) : null}
    </div>
  );
};

/** Ключ движения фишки: в момент t фишка в точке [x, y]. */
export type UnitKey = { t: number; x: number; y: number };
export const posAt = (keys: UnitKey[], t: number): [number, number] => {
  if (t <= keys[0].t) return [keys[0].x, keys[0].y];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (t <= b.t) {
      const e = Easing.inOut(Easing.cubic)(clamp((t - a.t) / Math.max(0.001, b.t - a.t), 0, 1));
      return [a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e];
    }
  }
  const l = keys[keys.length - 1];
  return [l.x, l.y];
};

/**
 * Фишка войск NATO. side: "red" | "blue" | "gray" | "green" | "black" | "tan" | "white" | свой цвет.
 * type: infantry armor mech motorized artillery recon airborne hq engineer naval air. echelon: "XX" (дивизия), "XXX" (корпус), "XXXX" (армия), "III" (полк).
 * Движение: keys={[{ t, x, y }, …]} — фишка едет по ключам (x,y тогда не нужны).
 */
export const Unit: React.FC<{
  x?: number; y?: number; keys?: UnitKey[]; side?: string; type?: UnitType; echelon?: string; label?: string; size?: number;
  /** "icon" (по умолч.) — понятный значок: солдатики, танк, грузовик, самолёт, корабль…; "square" — квадрат как у Tactical Genius;
   *  "nato" — прямоугольная фишка NATO с эшелоном (XX, XXX) */
  look?: UnitLook;
  at?: number; until?: number; out?: ExitKind; z?: number; id?: string;
  /** нижняя граница размера на экране, px (по умолч. 24; строй Front ужимает её, чтобы фишки не слипались) */
  minPx?: number;
  /** флаг стороны над фишкой (us uk de su jp …) — в сражениях обязательно: сразу видно, кто с кем воюет */
  flag?: FlagCode | string;
}> = ({ x = 0, y = 0, keys, side = "blue", type = "infantry", echelon, label, size: size0 = 64, at = 0, until, out, z = Z_UNITS, id, minPx = 24, look = "icon", flag }) => {
  const { t } = useClock();
  // на общем плане значок мельче (от 24 px: войска не крупнее страны), при наезде растёт с картой до 110 px;
  // в шортсе (9:16) кадр втрое уже — от 36 px, иначе с телефона фишку не разглядеть
  const { portrait } = useUnits();
  const view = useView();
  const size = view.fit(size0, Math.min(minPx, 24) * (portrait ? 1.5 : 1), 110);
  const [px, py] = keys && keys.length ? posAt(keys, t) : [x, y];
  const [cw, ch] = lookBox(look, size);
  const fw = cw * (look === "icon" ? 0.6 : 0.92);
  // место войска (фишка с флажком) занято: плашка, цитата или рамка поверх него даст замечание [CLUTTER]
  if (t >= at && (until == null || t <= until)) view.mark(`un:${label ?? type}:${at}:${Math.round(px)}`, px, py - ch * 0.25, cw, ch * 1.5);
  return (
    <Item x={px} y={py} w={cw} h={ch} at={at} until={until} out={out ?? "fade"} z={z} jkey={id ?? `u-${x}-${y}-${at}`} style={{ filter: "drop-shadow(0 3px 3px rgba(0,0,0,0.55))" }}>
      {flag ? (
        // флажок на коротком древке над фишкой
        <div style={{ position: "absolute", left: (cw - fw) / 2, top: -fw * 0.667 - cw * 0.12, width: fw, pointerEvents: "none" }}>
          <FlagBox code={flag} w={fw} />
        </div>
      ) : null}
      <Counter side={side} type={type} size={size} echelon={echelon && !flag ? echelon : undefined} label={label} look={look} />
    </Item>
  );
};

