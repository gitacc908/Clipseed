/**
 * ТЕХНОЛОГИИ И КИБЕРБЕЗ: ноутбук, сервер, чип, щит, баг, вирус, ключ, отпечаток, робот, мозг, письмо, крючок, поле пароля.
 * У всех, кроме fill / ink / text, есть line — «чертёж на кальке»: светло-голубая бумага (fill) и тёмно-синие линии (ink),
 * кладётся вырезкой с белой кромкой. Без line — цветная вырезка, как остальные иконки.
 */
import React from "react";
import { COLORS, Label, PAL, line, shade, svg, tone, type TP } from "./_base";

export type { TP };

/** Ноутбук: на экране строки кода. */
export const Laptop: React.FC<TP> = (p) => {
  const c = tone(p, "#C9CFD6", PAL.sky, COLORS.green);
  return svg(
    <>
      <rect x="16" y="14" width="68" height="50" rx="5" fill={c.f} {...line(c.k)} />
      <rect x="23" y="21" width="54" height="36" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      {[[30, 30, 52], [30, 38, 64], [36, 46, 56]].map(([x1, y, x2], i) => (
        <path key={i} d={`M${x1} ${y} H${x2}`} stroke={c.k} strokeWidth={3.5} strokeLinecap="round" />
      ))}
      <path d="M6 66 H94 L88 82 H12 Z" fill={c.f} {...line(c.k)} />
      <path d="M41 74 H59" stroke={c.k} strokeWidth={3.5} strokeLinecap="round" />
    </>,
  );
};

/** Серверная стойка: блоки с огоньками. */
export const ServerRack: React.FC<TP> = (p) => {
  const c = tone(p, "#3B4250", "#5A6475", "#7BD389");
  return svg(
    <>
      <rect x="22" y="5" width="56" height="86" rx="4" fill={c.f} {...line(c.k)} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="29" y={12 + i * 19} width="42" height="14" rx="2" fill={c.a} {...line(c.k, 2.5)} />
          <circle cx="36" cy={19 + i * 19} r="3" fill={p.line ? c.k : i === 2 ? COLORS.red : c.b} />
          <path d={`M46 ${19 + i * 19} H64`} stroke={c.k} strokeWidth={3} strokeLinecap="round" />
        </g>
      ))}
      <path d="M30 91 V97 M70 91 V97" stroke={c.k} strokeWidth={5} strokeLinecap="round" />
    </>,
  );
};

/** Процессор / чип ИИ. text — надпись на кристалле ("AI", "CPU", "GPU"). */
export const Chip: React.FC<TP> = (p) => {
  const c = tone(p, "#2E333C", PAL.gold, "#2E333C");
  const pins = [30, 40, 50, 60, 70];
  return svg(
    <>
      {pins.map((v) => (
        <g key={v} stroke={c.k} strokeWidth={4} strokeLinecap="round">
          <path d={`M${v} 6 V20 M${v} 80 V94 M6 ${v} H20 M80 ${v} H94`} />
        </g>
      ))}
      <rect x="18" y="18" width="64" height="64" rx="7" fill={c.f} {...line(c.k)} />
      <rect x="31" y="31" width="38" height="38" rx="3" fill={c.a} {...line(c.k, 3)} />
      {p.text ? <Label x={50} y={58} size={p.text.length > 2 ? 17 : 22} color={p.line ? c.k : "#2E333C"}>{p.text}</Label> : null}
      <circle cx="26" cy="26" r="3" fill={p.line ? c.k : PAL.steel} />
    </>,
  );
};

/** Щит (защита, антивирус, безопасность). text — надпись вместо галочки. */
export const Shield: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.blue, shade(p.fill ?? COLORS.blue, 1.25), COLORS.white);
  const d = "M50 6 L86 18 V46 C86 70 70 86 50 94 C30 86 14 70 14 46 V18 Z";
  return svg(
    <>
      <path d={d} fill={c.f} {...line(c.k)} />
      {p.line ? null : <path d="M50 10 L82 21 V46 C82 68 68 82 50 90 Z" fill={c.a} />}
      <path d="M50 6 V94" stroke={c.k} strokeWidth={p.line ? 2.5 : 0} />
      {p.text ? (
        <Label x={50} y={60} size={p.text.length > 3 ? 18 : 26} color={p.line ? c.k : COLORS.white}>{p.text}</Label>
      ) : (
        <>
          <path d="M33 50 L45 62 L68 37" fill="none" stroke={c.k} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M33 50 L45 62 L68 37" fill="none" stroke={p.line ? c.f : c.b} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </>,
  );
};

/** Жук-баг (ошибка в программе, уязвимость). */
export const Bug: React.FC<TP> = (p) => {
  const c = tone(p, "#4E9A43", "#2E333C", "#2E333C");
  return svg(
    <>
      <g stroke={c.k} strokeWidth={4} strokeLinecap="round" fill="none">
        <path d="M44 20 L36 7 M56 20 L64 7" />
        <path d="M30 46 L13 38 M28 60 L9 60 M30 74 L14 86 M70 46 L87 38 M72 60 L91 60 M70 74 L86 86" />
      </g>
      <circle cx="50" cy="28" r="12" fill={c.a} {...line(c.k)} />
      <ellipse cx="50" cy="62" rx="23" ry="29" fill={c.f} {...line(c.k)} />
      <path d="M50 34 V90" stroke={c.k} strokeWidth={3.5} />
      {[[40, 52, 5], [61, 60, 4], [40, 74, 4], [60, 78, 3]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={p.line ? "none" : c.dk} stroke={p.line ? c.k : "none"} strokeWidth={2.5} />
      ))}
    </>,
  );
};

/** Вирус: шар с шипами. */
export const Virus: React.FC<TP> = (p) => {
  const c = tone(p, "#D9476B", "#F2A0B5", "#D9476B");
  const spikes = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2 + 0.15);
  return svg(
    <>
      {spikes.map((a, i) => (
        <g key={i}>
          <path d={`M${50 + Math.cos(a) * 26} ${50 + Math.sin(a) * 26} L${50 + Math.cos(a) * 40} ${50 + Math.sin(a) * 40}`} stroke={c.k} strokeWidth={4.5} strokeLinecap="round" />
          <circle cx={50 + Math.cos(a) * 42} cy={50 + Math.sin(a) * 42} r="5.5" fill={c.a} {...line(c.k, 2.8)} />
        </g>
      ))}
      <circle cx="50" cy="50" r="28" fill={c.f} {...line(c.k)} />
      {[[40, 42, 6], [58, 40, 4], [56, 60, 7], [40, 60, 3.5]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={p.line ? "none" : c.dk} stroke={p.line ? c.k : "none"} strokeWidth={2.5} />
      ))}
    </>,
  );
};

/** Ключ (пароль, шифрование, доступ). */
export const Key: React.FC<TP> = (p) => {
  const c = tone(p, PAL.gold, COLORS.cream, PAL.gold);
  return svg(
    <>
      <path d="M44 44 H92 V56 H86 V70 H76 V56 H70 V64 H60 V56 H44 Z" fill={c.f} {...line(c.k)} strokeLinejoin="round" />
      <circle cx="28" cy="50" r="21" fill={c.f} {...line(c.k)} />
      <circle cx="22" cy="50" r="7" fill={p.line ? c.f : c.a} {...line(c.k, 3)} />
    </>,
  );
};

/** Отпечаток пальца (биометрия, личность). */
export const Fingerprint: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.cream, "#6B4A3A", COLORS.cream);
  return svg(
    <>
      <ellipse cx="50" cy="52" rx="34" ry="43" fill={c.f} {...line(c.k)} />
      <g fill="none" stroke={p.line ? c.k : c.a} strokeWidth={3.4} strokeLinecap="round">
        {[6, 12, 18, 24].map((r, i) => (
          <ellipse key={r} cx="50" cy="54" rx={r} ry={r * 1.3} strokeDasharray={`${r * 3.2} ${4 + i}`} strokeDashoffset={i * 7} />
        ))}
        <path d="M24 30 C34 16 66 16 76 30" />
      </g>
    </>,
  );
};

/** Робот (ИИ, автоматизация). */
export const Robot: React.FC<TP> = (p) => {
  const c = tone(p, "#B9C3CF", PAL.sky, COLORS.red);
  return svg(
    <>
      <path d="M50 24 V12" stroke={c.k} strokeWidth={4} strokeLinecap="round" />
      <circle cx="50" cy="9" r="5.5" fill={c.b} {...line(c.k, 3)} />
      <rect x="13" y="38" width="9" height="18" rx="3" fill={c.dk} {...line(c.k, 3)} />
      <rect x="78" y="38" width="9" height="18" rx="3" fill={c.dk} {...line(c.k, 3)} />
      <path d="M16 98 Q16 78 34 78 H66 Q84 78 84 98" fill={c.f} {...line(c.k)} />
      <rect x="40" y="70" width="20" height="10" fill={c.dk} {...line(c.k, 3)} />
      <rect x="21" y="24" width="58" height="48" rx="11" fill={c.f} {...line(c.k)} />
      <circle cx="38" cy="44" r="8" fill={c.a} {...line(c.k, 3)} />
      <circle cx="62" cy="44" r="8" fill={c.a} {...line(c.k, 3)} />
      <circle cx="38" cy="44" r="3" fill={c.k} />
      <circle cx="62" cy="44" r="3" fill={c.k} />
      <rect x="35" y="57" width="30" height="8" rx="3" fill={c.dk} {...line(c.k, 3)} />
      <path d="M43 57 V65 M50 57 V65 M57 57 V65" stroke={c.k} strokeWidth={2.5} />
    </>,
  );
};

/** Мозг (нейросеть, мышление, ИИ). */
export const Brain: React.FC<TP> = (p) => {
  const c = tone(p, PAL.pink, "#D97A97", PAL.pink);
  const d = "M50 16 C40 7 24 11 22 24 C10 26 7 42 15 50 C7 61 14 77 28 76 C30 89 46 91 50 82 C54 91 70 89 72 76 C86 77 93 61 85 50 C93 42 90 26 78 24 C76 11 60 7 50 16 Z";
  return svg(
    <>
      <path d={d} fill={c.f} {...line(c.k)} />
      <g fill="none" stroke={p.line ? c.k : c.a} strokeWidth={3.4} strokeLinecap="round">
        <path d="M50 18 V82" stroke={c.k} />
        <path d="M30 34 C37 30 41 39 36 45 M24 52 C30 49 34 55 30 60 M30 64 C36 60 42 68 36 72" />
        <path d="M70 34 C63 30 59 39 64 45 M76 52 C70 49 66 55 70 60 M70 64 C64 60 58 68 64 72" />
      </g>
    </>,
  );
};

/** Письмо (почта, фишинг, спам). text — значок на конверте ("!", "@", "1"). */
export const Envelope: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.white, COLORS.red, COLORS.white);
  return svg(
    <>
      <rect x="8" y="24" width="84" height="56" rx="4" fill={c.f} {...line(c.k)} />
      <path d="M10 76 L40 50 M90 76 L60 50" stroke={c.k} strokeWidth={2.5} strokeLinecap="round" />
      <path d="M9 26 L50 56 L91 26" fill={p.line ? c.f : shade(c.f, 0.93)} {...line(c.k)} />
      {p.text ? (
        <>
          <circle cx="82" cy="24" r="14" fill={c.a} {...line(c.k, 3)} />
          <Label x={82} y={32} size={22} color={p.line ? c.k : COLORS.white}>{p.text}</Label>
        </>
      ) : null}
    </>,
  );
};

/** Рыболовный крючок (фишинг: «наживка» и «поймали»). */
export const Hook: React.FC<TP> = (p) => {
  const c = tone(p, PAL.steel, PAL.steel, PAL.steel);
  const d = "M58 14 V60 C58 86 24 86 26 60 L26 52";
  return svg(
    <>
      <path d="M58 0 V8" stroke={c.k} strokeWidth={2.5} strokeDasharray="3 3" />
      <circle cx="58" cy="11" r="6" fill="none" stroke={c.k} strokeWidth={4} />
      <path d={d} fill="none" stroke={c.k} strokeWidth={13} strokeLinecap="round" />
      <path d={d} fill="none" stroke={c.f} strokeWidth={6} strokeLinecap="round" />
      <path d="M26 50 L16 64 L30 60 Z" fill={c.f} {...line(c.k, 3)} />
    </>,
  );
};

/** Поле пароля: точки и курсор. text — свой текст вместо точек ("123456", "qwerty"). Вытянутое: коробка w ≈ 2.3 × h. */
export const PasswordField: React.FC<TP> = (p) => {
  const c = tone(p, COLORS.white, PAL.gold, COLORS.white);
  return svg(
    <>
      <rect x="4" y="32" width="92" height="36" rx="7" fill={c.f} {...line(c.k)} />
      <g transform="translate(10 40)">
        <path d="M5 8 V5 A5 5 0 0 1 15 5 V8" fill="none" stroke={c.k} strokeWidth={3} />
        <rect x="2" y="8" width="16" height="12" rx="2" fill={c.a} {...line(c.k, 2.5)} />
      </g>
      {p.text ? (
        <Label x={56} y={58} size={22} color={c.k}>{p.text}</Label>
      ) : (
        [0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={37 + i * 9} cy="50" r="3.6" fill={c.k} />)
      )}
      <rect x="88" y="40" width="3" height="20" fill={c.k} />
    </>,
    "0 28 100 44",
  );
};
