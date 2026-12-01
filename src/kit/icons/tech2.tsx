/**
 * ТЕХНОЛОГИИ, второй набор: монитор, роутер, видеокарта, камера наблюдения, глаз, облачный сервер, троянский конь,
 * хакер, спутник, база данных, вилка с кабелем, флешка, Wi-Fi, QR-код, бомба, окно кода, папка, микрофон.
 * У всех есть line — «чертёж на кальке» (светло-голубая бумага, тёмно-синие линии), без line — цветная вырезка.
 */
import React from "react";
import { COLORS, Label, PAL, line, shade, svg, tone, type TP } from "./_base";

/** Монитор. text — что на экране ("ERROR", "404", "LOGIN"); без text — строки кода. */
export const Monitor: React.FC<TP> = (p) => {
  const c = tone(p, "#3B4250", PAL.sky, PAL.steel);
  return svg(
    <>
      <path d="M40 74 L36 88 H64 L60 74" fill={c.b} {...line(c.k, 3)} />
      <rect x="28" y="86" width="44" height="6" rx="2" fill={c.f} {...line(c.k, 3)} />
      <rect x="6" y="12" width="88" height="64" rx="5" fill={c.f} {...line(c.k)} />
      <rect x="13" y="19" width="74" height="48" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      {p.text ? (
        <Label x={50} y={50} size={p.text.length > 4 ? 14 : 20} color={p.line ? c.k : COLORS.red}>{p.text}</Label>
      ) : (
        [[20, 29, 44], [26, 38, 66], [26, 47, 56], [20, 56, 50]].map(([x1, y, x2], i) => <path key={i} d={`M${x1} ${y} H${x2}`} stroke={c.k} strokeWidth={3.2} strokeLinecap="round" />)
      )}
    </>,
  );
};

/** Wi-Fi роутер: корпус, антенны, огоньки, волны сигнала. */
export const Router: React.FC<TP> = (p) => {
  const c = tone(p, "#2E333C", "#7BD389", PAL.sky);
  return svg(
    <>
      {[12, 20].map((r) => <path key={r} d={`M${50 - r} ${34 - r * 0.2} A${r} ${r} 0 0 1 ${50 + r} ${34 - r * 0.2}`} fill="none" stroke={p.line ? c.k : COLORS.blue} strokeWidth={4} strokeLinecap="round" />)}
      <path d="M24 60 L18 26 M76 60 L82 26" stroke={c.k} strokeWidth={5} strokeLinecap="round" />
      <rect x="8" y="58" width="84" height="26" rx="6" fill={c.f} {...line(c.k)} />
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={22 + i * 10} cy="71" r="3.2" fill={p.line ? c.k : i === 3 ? COLORS.yellow : c.a} />)}
      <path d="M64 71 H82" stroke={p.line ? c.k : PAL.steel} strokeWidth={3} strokeLinecap="round" />
      <path d="M18 84 V90 M82 84 V90" stroke={c.k} strokeWidth={4} strokeLinecap="round" />
    </>,
  );
};

/** Видеокарта (GPU — вычисления для ИИ, майнинг): плата с двумя вентиляторами. */
export const Gpu: React.FC<TP> = (p) => {
  const c = tone(p, "#2E333C", PAL.steel, "#2E7A4A");
  const fan = (cx: number) => (
    <g>
      <circle cx={cx} cy="46" r="15" fill={c.a} {...line(c.k, 2.6)} />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${cx} 46 Q${cx + 9 * Math.cos(i * 1.257 + 0.5)} ${46 + 9 * Math.sin(i * 1.257 + 0.5)} ${cx + 13 * Math.cos(i * 1.257)} ${46 + 13 * Math.sin(i * 1.257)}`} fill="none" stroke={c.k} strokeWidth={2.4} />)}
      <circle cx={cx} cy="46" r="4" fill={c.k} />
    </g>
  );
  return svg(
    <>
      <rect x="10" y="64" width="62" height="10" fill={c.b} {...line(c.k, 2.5)} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={14 + i * 7} y="70" width="4" height="7" fill={p.line ? c.k : PAL.gold} />)}
      <rect x="4" y="24" width="92" height="44" rx="5" fill={c.f} {...line(c.k)} />
      {fan(30)}
      {fan(66)}
      <rect x="84" y="30" width="8" height="32" rx="1" fill={c.dk} {...line(c.k, 2)} />
    </>,
    "0 16 100 66",
  );
};

/** Камера наблюдения на кронштейне (слежка, приватность). */
export const Cctv: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.white, "#2E333C", COLORS.red);
  return svg(
    <>
      <path d="M10 18 V40 H34" fill="none" stroke={c.k} strokeWidth={5} strokeLinejoin="round" />
      <rect x="4" y="12" width="12" height="10" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      <g transform="rotate(18 56 44)">
        <rect x="26" y="30" width="62" height="28" rx="5" fill={c.f} {...line(c.k)} />
        <path d="M88 34 L98 38 V52 L88 56" fill={c.a} {...line(c.k, 3)} />
        <circle cx="40" cy="44" r="4" fill={p.line ? c.k : c.b} />
        <path d="M54 38 H78 M54 46 H72" stroke={p.line ? c.k : PAL.steel} strokeWidth={2.6} strokeLinecap="round" />
      </g>
    </>,
  );
};

/** Глаз (слежка, «видят всё», внимание). */
export const Eye: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.white, COLORS.blue, "#1F1F24");
  return svg(
    <>
      <path d="M4 50 C22 22 78 22 96 50 C78 78 22 78 4 50 Z" fill={c.f} {...line(c.k)} />
      <circle cx="50" cy="50" r="19" fill={c.a} {...line(c.k, 3)} />
      <circle cx="50" cy="50" r="8" fill={p.line ? c.k : c.b} />
      <circle cx="57" cy="43" r="4" fill={COLORS.white} opacity={p.line ? 0 : 1} />
    </>,
    "0 18 100 64",
  );
};

/** Облачный сервер (облако, хранение данных в облаке). */
export const CloudServer: React.FC<TP> = (p) => {
  const c = tone(p, PAL.sky, "#3B4250", "#7BD389");
  return svg(
    <>
      <path d="M22 54 C10 54 6 42 14 36 C14 24 28 18 36 24 C42 12 62 12 66 26 C78 24 88 32 86 42 C94 46 90 56 80 56 Z" fill={c.f} {...line(c.k)} />
      <path d="M50 56 V64" stroke={c.k} strokeWidth={4} />
      {[0, 1].map((i) => (
        <g key={i}>
          <rect x="28" y={62 + i * 16} width="44" height="14" rx="3" fill={c.a} {...line(c.k, 2.6)} />
          <circle cx="36" cy={69 + i * 16} r="2.6" fill={p.line ? c.k : c.b} />
          <path d={`M46 ${69 + i * 16} H64`} stroke={p.line ? c.k : PAL.steel} strokeWidth={2.4} strokeLinecap="round" />
        </g>
      ))}
    </>,
  );
};

/** Троянский конь (троян — вредонос под видом полезной программы): деревянный конь на колёсах. */
export const Trojan: React.FC<TP> = (p) => {
  const c = tone(p, "#B07A45", "#7A5230", "#2E333C");
  return svg(
    <>
      <rect x="18" y="80" width="62" height="6" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      {[26, 72].map((x) => <circle key={x} cx={x} cy="88" r="7" fill={c.a} {...line(c.k, 2.5)} />)}
      <path d="M28 80 V62 M40 80 V64 M60 80 V64 M70 80 V62" stroke={c.k} strokeWidth={7} strokeLinecap="round" />
      <path d="M28 80 V62 M40 80 V64 M60 80 V64 M70 80 V62" stroke={c.f} strokeWidth={3} strokeLinecap="round" />
      <path d="M20 50 C20 42 26 38 34 38 H62 L64 18 C64 10 72 6 80 10 L92 20 L86 28 L78 24 L76 44 C76 58 70 66 60 66 H32 C24 66 20 60 20 50 Z" fill={c.f} {...line(c.k)} />
      <path d="M64 18 L58 14 L66 10" fill={c.a} {...line(c.k, 2)} />
      <circle cx="78" cy="17" r="2.4" fill={c.k} />
      <path d="M32 46 H62 M32 54 H62" stroke={p.line ? c.k : c.a} strokeWidth={2} />
      <path d="M20 46 C12 46 10 54 14 60" fill="none" stroke={c.k} strokeWidth={4} strokeLinecap="round" />
    </>,
  );
};

/** Хакер: фигура в капюшоне без лица за ноутбуком (не больше 1 раза за ролик). */
export const Hacker: React.FC<TP> = (p) => {
  const c = tone(p, "#2E333C", "#14161A", PAL.steel);
  return svg(
    <>
      <path d="M14 96 C14 74 26 62 50 62 C74 62 86 74 86 96 Z" fill={c.f} {...line(c.k)} />
      <path d="M26 58 C24 30 34 14 50 14 C66 14 76 30 74 58 C70 66 30 66 26 58 Z" fill={c.f} {...line(c.k)} />
      <path d="M36 52 C34 36 40 28 50 28 C60 28 66 36 64 52 C60 58 40 58 36 52 Z" fill={c.a} stroke={c.k} strokeWidth={p.line ? 2.5 : 0} />
      <path d="M42 44 H47 M53 44 H58" stroke={p.line ? c.k : "#7BD389"} strokeWidth={3} strokeLinecap="round" />
      <path d="M22 78 H78 L84 96 H16 Z" fill={c.b} {...line(c.k, 3)} />
      <circle cx="50" cy="87" r="3" fill={p.line ? c.k : COLORS.white} />
    </>,
  );
};

/** Спутник (связь, интернет из космоса, GPS, слежка). */
export const Satellite: React.FC<TP> = (p) => {
  const c = tone(p, PAL.gold, COLORS.blue, PAL.steel);
  const panel = (x: number) => (
    <g>
      <rect x={x} y="36" width="28" height="28" fill={c.a} {...line(c.k, 2.6)} />
      <path d={`M${x + 9.3} 36 V64 M${x + 18.6} 36 V64 M${x} 45.3 H${x + 28} M${x} 54.6 H${x + 28}`} stroke={p.line ? c.k : shade(COLORS.blue, 1.4)} strokeWidth={1.4} />
    </g>
  );
  return svg(
    <>
      <path d="M30 50 H70" stroke={c.k} strokeWidth={4} />
      {panel(2)}
      {panel(70)}
      <rect x="38" y="36" width="24" height="28" rx="3" fill={c.f} {...line(c.k)} />
      <path d="M50 64 V74" stroke={c.k} strokeWidth={3} />
      <path d="M38 84 A12 12 0 0 1 62 84 Z" fill={c.b} {...line(c.k, 2.6)} transform="rotate(180 50 79)" />
      <path d="M44 22 A8 8 0 0 1 56 22 M40 16 A14 14 0 0 1 60 16" fill="none" stroke={c.k} strokeWidth={2.6} strokeLinecap="round" />
    </>,
  );
};

/** База данных: стопка дисков-цилиндров (данные, утечка, «записи»). */
export const Database: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.blue, shade(p.fill ?? COLORS.blue, 1.3), "#7BD389");
  const disk = (y: number, top: boolean) => (
    <g>
      <path d={`M18 ${y} V${y + 20} C18 ${y + 30} 82 ${y + 30} 82 ${y + 20} V${y}`} fill={c.f} {...line(c.k)} />
      {top ? <ellipse cx="50" cy={y} rx="32" ry="10" fill={c.a} {...line(c.k)} /> : null}
      <circle cx="72" cy={y + 18} r="2.6" fill={p.line ? c.k : c.b} />
    </g>
  );
  return svg(
    <>
      {disk(66, false)}
      {disk(42, false)}
      {disk(18, true)}
    </>,
  );
};

/** Вилка с кабелем (подключение, отключить от сети). */
export const Plug: React.FC<TP> = (p) => {
  const c = tone(p, "#2E333C", PAL.steel, PAL.gold);
  return svg(
    <>
      <path d="M50 64 C50 82 30 80 22 92" fill="none" stroke={c.k} strokeWidth={7} strokeLinecap="round" />
      <path d="M50 64 C50 82 30 80 22 92" fill="none" stroke={p.line ? c.f : c.a} strokeWidth={3} strokeLinecap="round" />
      <path d="M38 8 V26 M62 8 V26" stroke={c.k} strokeWidth={8} strokeLinecap="round" />
      <path d="M38 8 V26 M62 8 V26" stroke={c.b} strokeWidth={4} strokeLinecap="round" />
      <path d="M24 26 H76 V44 C76 56 64 64 50 64 C36 64 24 56 24 44 Z" fill={c.f} {...line(c.k)} />
    </>,
  );
};

/** Флешка (заражённый носитель, «подобрал флешку»). */
export const UsbStick: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.red, PAL.steel, "#2E333C");
  return svg(
    <g transform="rotate(-35 50 50)">
      <rect x="40" y="4" width="20" height="22" fill={c.a} {...line(c.k, 2.8)} />
      <rect x="44" y="10" width="4" height="4" fill={c.b} />
      <rect x="52" y="10" width="4" height="4" fill={c.b} />
      <rect x="32" y="24" width="36" height="66" rx="6" fill={c.f} {...line(c.k)} />
      <circle cx="50" cy="78" r="4" fill="none" stroke={c.k} strokeWidth={2.4} />
    </g>,
  );
};

/** Знак Wi-Fi (сеть, публичный Wi-Fi, подключение). */
export const Wifi: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.blue, COLORS.blue, COLORS.blue);
  const arc = (r: number) => `M${50 - r * 0.7} ${76 - r * 0.7} A${r} ${r} 0 0 1 ${50 + r * 0.7} ${76 - r * 0.7}`;
  return svg(
    <>
      {[20, 38, 56].map((r) => (
        <g key={r}>
          <path d={arc(r)} fill="none" stroke={c.k} strokeWidth={13} strokeLinecap="round" />
          <path d={arc(r)} fill="none" stroke={c.f} strokeWidth={6} strokeLinecap="round" />
        </g>
      ))}
      <circle cx="50" cy="80" r="8" fill={c.f} {...line(c.k)} />
    </>,
  );
};

/** QR-код (фальшивый QR, оплата по коду). */
export const QrCode: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.white, "#1F1F24", "#1F1F24");
  const ink = p.line ? c.k : c.a;
  const corner = (x: number, y: number) => (
    <g>
      <rect x={x} y={y} width="22" height="22" fill="none" stroke={ink} strokeWidth={4} />
      <rect x={x + 7} y={y + 7} width="8" height="8" fill={ink} />
    </g>
  );
  const bits = [[40, 14], [52, 14], [46, 22], [40, 30], [58, 26], [14, 42], [26, 46], [40, 42], [52, 40], [64, 46], [76, 40], [44, 54], [56, 56], [68, 56], [40, 66], [52, 70], [64, 66], [76, 66], [58, 78], [44, 80], [70, 78], [80, 54]];
  return svg(
    <>
      <rect x="6" y="6" width="88" height="88" rx="4" fill={c.f} {...line(c.k)} />
      {corner(12, 12)}
      {corner(66, 12)}
      {corner(12, 66)}
      {bits.map(([x, y], i) => <rect key={i} x={x} y={y} width="7" height="7" fill={ink} />)}
    </>,
  );
};

/** Бомба с фитилём (логическая бомба, «взорвётся в срок»). text — на корпусе ("0-DAY"). */
export const Bomb: React.FC<TP> = (p) => {
  const c = tone(p, "#2E333C", PAL.steel, PAL.orange);
  return svg(
    <>
      <path d="M62 30 C68 18 78 18 82 10" fill="none" stroke={p.line ? c.k : PAL.brown} strokeWidth={3.5} strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M82 10 L${82 + 8 * Math.cos(i * 1.05)} ${10 + 8 * Math.sin(i * 1.05)}`} stroke={p.line ? c.k : COLORS.yellow} strokeWidth={2.4} strokeLinecap="round" />)}
      <rect x="52" y="24" width="16" height="12" rx="2" fill={c.a} {...line(c.k, 2.6)} transform="rotate(35 60 30)" />
      <circle cx="44" cy="60" r="32" fill={c.f} {...line(c.k)} />
      <path d="M26 48 A20 20 0 0 1 40 36" fill="none" stroke={COLORS.white} strokeWidth={5} strokeLinecap="round" opacity={p.line ? 0 : 0.5} />
      {p.text ? <Label x={44} y={68} size={p.text.length > 4 ? 13 : 18} color={p.line ? c.k : COLORS.white}>{p.text}</Label> : null}
    </>,
  );
};

/** Окно кода «</>» (программа, скрипт, исходный код). */
export const CodeWindow: React.FC<TP> = (p) => {
  const c = tone(p, "#1F2430", "#2E3442", COLORS.yellow);
  return svg(
    <>
      <rect x="4" y="12" width="92" height="76" rx="5" fill={c.f} {...line(c.k)} />
      <path d="M4 26 H96" stroke={c.k} strokeWidth={3} />
      {[0, 1, 2].map((i) => <circle key={i} cx={12 + i * 8} cy="19" r="2.6" fill={p.line ? c.k : [COLORS.red, COLORS.yellow, COLORS.green][i]} />)}
      <path d="M34 42 L20 56 L34 70 M66 42 L80 56 L66 70" fill="none" stroke={p.line ? c.k : "#7BD389"} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M56 38 L44 74" stroke={p.line ? c.k : c.b} strokeWidth={5.5} strokeLinecap="round" />
    </>,
  );
};

/** Папка с файлами (документы, данные; зашифрованная — поверх положи Lock). text — ярлык ("DATA", "HR"). */
export const Folder: React.FC<TP> = (p) => {
  const c = tone(p, PAL.gold, COLORS.white, PAL.gold);
  return svg(
    <>
      <path d="M6 24 C6 20 8 18 12 18 H36 L44 26 H88 C92 26 94 28 94 32 V82 C94 86 92 88 88 88 H12 C8 88 6 86 6 82 Z" fill={shade(c.f, p.line ? 1 : 0.85)} {...line(c.k)} />
      <rect x="16" y="22" width="56" height="40" fill={c.a} {...line(c.k, 2.5)} transform="rotate(-4 44 42)" />
      <path d="M6 38 H94 V82 C94 86 92 88 88 88 H12 C8 88 6 86 6 82 Z" fill={c.f} {...line(c.k)} />
      {p.text ? <Label x={50} y={72} size={p.text.length > 4 ? 14 : 20} color={c.k}>{p.text}</Label> : null}
    </>,
  );
};

/** Микрофон (голос, дипфейк голоса, голосовой ассистент). */
export const Microphone: React.FC<TP> = (p) => {
  const c = tone(p, PAL.steel, "#2E333C", PAL.steel);
  return svg(
    <>
      <path d="M26 46 C26 64 36 72 50 72 C64 72 74 64 74 46" fill="none" stroke={c.k} strokeWidth={5} strokeLinecap="round" />
      <path d="M50 72 V88 M36 90 H64" stroke={c.k} strokeWidth={5} strokeLinecap="round" />
      <rect x="34" y="6" width="32" height="56" rx="16" fill={c.f} {...line(c.k)} />
      {[18, 26, 34, 42].map((y) => <path key={y} d={`M38 ${y} H62`} stroke={p.line ? c.k : c.a} strokeWidth={2.2} />)}
    </>,
  );
};
