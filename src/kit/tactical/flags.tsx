// Стиль «Тактика» — флаги.
import React from "react";

// ───────────────────────── ФЛАГИ И КОМАНДИРЫ ─────────────────────────

export type FlagCode = "us" | "uk" | "de" | "su" | "jp" | "it" | "fr" | "pl" | "cn" | "tw" | "kr" | "kp" | "nl" | "be" | "gr" | "in" | "ru" | "ua"
  | "un" | "vn" | "svn" | "fi" | "hu" | "ro" | "tr" | "il" | "eg" | "iq" | "ir" | "ca" | "au"
  // знамёна древних сторон (вместо флагов стран — в битвах до пороха)
  | "rome" | "carthage" | "sparta" | "athens" | "macedon" | "persia" | "gaul";
/** Знамёна древности — с ними не ставь флаги современных стран (проверяет lintTactical). */
export const ANCIENT_FLAGS: FlagCode[] = ["rome", "carthage", "sparta", "athens", "macedon", "persia", "gaul"];
const GOLD_B = "#E2B847";

/**
 * Флаг в тёмной рамке шириной w (единицы мира) — для войск и командиров. Вёрстка всегда одна (120 px), размер — только
 * через scale: при полёте камеры ширина меняется каждый кадр, и пересчёт рамки и SVG в дробных пикселях давал дрожь флага.
 */
export const FlagBox: React.FC<{ code: FlagCode | string; w: number }> = ({ code, w }) => {
  const REF = 120, b = 4;
  return (
    <div style={{ width: w, height: w * (2 / 3) * ((REF - 2 * b) / REF) + (2 * b * w) / REF }}>
      <div style={{ width: REF, border: `${b}px solid #0E0C0A`, transform: `scale(${(w / REF).toFixed(5)})`, transformOrigin: "0 0" }}>
        <Flag code={code} w={REF - 2 * b} />
      </div>
    </div>
  );
};

/** Пятиконечная звезда: центр, радиус, поворот (градусы; 0 — луч вверх). */
export const starPath = (cx: number, cy: number, r: number, rot = 0) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = ((rot - 90 + i * 36) * Math.PI) / 180, rr = i % 2 ? r * 0.382 : r;
    return `${i ? "L" : "M"}${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`;
  }).join(" ") + "Z";

/** Частые написания кодов, которых нет в наборе (ИИ пишет «gb», «ussr», «germany») → свой флаг. Дубль — в server/lint/tactical.js. */
export const FLAG_ALIASES: Record<string, FlagCode> = {
  gb: "uk", en: "uk", britain: "uk", england: "uk", usa: "us", america: "us", ussr: "su", soviet: "su", germany: "de", ger: "de",
  japan: "jp", italy: "it", france: "fr", poland: "pl", china: "cn", rus: "ru", russia: "ru", ukraine: "ua", jap: "jp",
};
const isColor = (c: string) => /^#|^rgb|^hsl/.test(c);

/**
 * Флаг (холст 60×40). Германия времён войны — военный крест (Balkenkreuz).
 * Неизвестный код — нейтральный светлый флажок (раньше — чёрный прямоугольник: fill с кодом вместо цвета).
 */
export const Flag: React.FC<{ code: FlagCode | string; w?: number }> = ({ code: code0, w = 60 }) => {
  const code = FLAG_ALIASES[String(code0).toLowerCase()] ?? String(code0).toLowerCase();
  const h = w * (2 / 3);
  const tri = (a: string, b: string, c: string, vertical = true) =>
    vertical ? <><rect width="20" height="40" fill={a} /><rect x="20" width="20" height="40" fill={b} /><rect x="40" width="20" height="40" fill={c} /></>
             : <><rect width="60" height="13.4" fill={a} /><rect y="13.3" width="60" height="13.4" fill={b} /><rect y="26.6" width="60" height="13.4" fill={c} /></>;
  let body: React.ReactNode;
  switch (code) {
    case "us":
      body = <>{Array.from({ length: 13 }, (_, i) => <rect key={i} y={i * (40 / 13)} width="60" height={40 / 13 + 0.1} fill={i % 2 ? "#FFFFFF" : "#B22234"} />)}
        <rect width="26" height={40 * 7 / 13} fill="#3C3B6E" />
        {Array.from({ length: 20 }, (_, i) => <circle key={i} cx={3 + (i % 5) * 5 + (Math.floor(i / 5) % 2) * 2.5} cy={3 + Math.floor(i / 5) * 5.5} r="0.9" fill="#fff" />)}</>;
      break;
    case "uk":
      body = <><rect width="60" height="40" fill="#012169" />
        <path d="M0 0 L60 40 M60 0 L0 40" stroke="#fff" strokeWidth="8" /><path d="M0 0 L60 40 M60 0 L0 40" stroke="#C8102E" strokeWidth="2.6" />
        <path d="M30 0 V40 M0 20 H60" stroke="#fff" strokeWidth="12" /><path d="M30 0 V40 M0 20 H60" stroke="#C8102E" strokeWidth="7" /></>;
      break;
    case "de":
      // военный крест (Balkenkreuz) на полевом сером: чёрный крест с белой окантовкой
      body = <><rect width="60" height="40" fill="#5E6352" />
        <path d="M30 5 V35 M14 20 H46" stroke="#fff" strokeWidth="12" /><path d="M30 5 V35 M14 20 H46" stroke="#111" strokeWidth="6.5" /></>;
      break;
    case "su":
      body = <><rect width="60" height="40" fill="#CC0000" />
        <path d="M8 9 l1.2 3.5 h3.6 l-2.9 2.1 1.1 3.5 -3-2.2 -3 2.2 1.1-3.5 -2.9-2.1 h3.6z" fill="#FFD700" transform="translate(1,-4) scale(0.8)" />
        <path d="M7 19 a5 5 0 1 0 8 -5 M8 13 l7 8" stroke="#FFD700" strokeWidth="1.8" fill="none" /></>;
      break;
    case "jp": body = <><rect width="60" height="40" fill="#FFFFFF" /><circle cx="30" cy="20" r="11" fill="#BC002D" /></>; break;
    case "it": body = tri("#009246", "#FFFFFF", "#CE2B37"); break;
    case "fr": body = tri("#002395", "#FFFFFF", "#ED2939"); break;
    case "nl": body = tri("#AE1C28", "#FFFFFF", "#21468B", false); break;
    case "be": body = tri("#000000", "#FDDA24", "#EF3340"); break;
    case "ru": body = tri("#FFFFFF", "#0039A6", "#D52B1E", false); break;
    case "ua": body = <><rect width="60" height="20" fill="#0057B7" /><rect y="20" width="60" height="20" fill="#FFD700" /></>; break;
    case "pl": body = <><rect width="60" height="20" fill="#FFFFFF" /><rect y="20" width="60" height="20" fill="#DC143C" /></>; break;
    case "in": body = <>{tri("#FF9933", "#FFFFFF", "#138808", false)}<circle cx="30" cy="20" r="4.5" fill="none" stroke="#000080" strokeWidth="1" /></>; break;
    // КНР: большая звезда и четыре малые, повёрнутые к ней (официальная разметка 30×20, здесь ×2)
    case "cn": body = <><rect width="60" height="40" fill="#EE1C25" /><path d={starPath(10, 10, 6)} fill="#FFFF00" />
      {[[20, 4], [24, 8], [24, 14], [20, 18]].map(([x, y], i) => <path key={i} d={starPath(x, y, 2, (Math.atan2(10 - y, 10 - x) * 180) / Math.PI + 90)} fill="#FFFF00" />)}</>; break;
    // Китайская Республика (Гоминьдан, Тайвань)
    case "tw": body = <><rect width="60" height="40" fill="#FE0000" /><rect width="30" height="20" fill="#000095" /><circle cx="15" cy="10" r="5" fill="#fff" /></>; break;
    case "gr": body = <>{Array.from({ length: 9 }, (_, i) => <rect key={i} y={i * (40 / 9)} width="60" height={40 / 9 + 0.1} fill={i % 2 ? "#FFFFFF" : "#0D5EAF"} />)}<rect width="22" height={40 * 5 / 9} fill="#0D5EAF" /><path d="M11 0 V22 M0 11 H22" stroke="#fff" strokeWidth="4.4" /></>; break;
    case "kr": body = <><rect width="60" height="40" fill="#fff" /><circle cx="30" cy="20" r="9" fill="#0047A0" /><path d="M21 20 a9 9 0 0 1 18 0 a4.5 4.5 0 0 1 -9 0 a4.5 4.5 0 0 0 -9 0" fill="#CD2E3A" /></>; break;
    case "kp": body = <><rect width="60" height="40" fill="#024FA2" /><rect y="7" width="60" height="26" fill="#fff" /><rect y="9" width="60" height="22" fill="#ED1C27" /><circle cx="21" cy="20" r="7" fill="#fff" /><path d={starPath(21, 20, 6.4)} fill="#ED1C27" /></>; break;
    // ООН (голубой, светлая «эмблема»)
    case "un": body = <><rect width="60" height="40" fill="#5B92E5" /><circle cx="30" cy="20" r="9" fill="none" stroke="#fff" strokeWidth="2" /><path d="M30 11 V29 M21 20 H39" stroke="#fff" strokeWidth="1.4" /></>; break;
    // ДРВ / Вьетнам (красный, жёлтая звезда); Южный Вьетнам (жёлтый, три красные полосы)
    case "vn": body = <><rect width="60" height="40" fill="#DA251D" /><path d={starPath(30, 20, 11)} fill="#FFDD00" /></>; break;
    case "svn": body = <><rect width="60" height="40" fill="#FFD200" />{[15.5, 19, 22.5].map((y) => <rect key={y} y={y} width="60" height="2.2" fill="#DA251D" />)}</>; break;
    case "fi": body = <><rect width="60" height="40" fill="#fff" /><path d="M22 0 V40 M0 20 H60" stroke="#002F6C" strokeWidth="10" /></>; break;
    case "hu": body = tri("#CE2939", "#FFFFFF", "#477050", false); break;
    case "ro": body = tri("#002B7F", "#FCD116", "#CE1126"); break;
    case "tr": body = <><rect width="60" height="40" fill="#E30A17" /><circle cx="24" cy="20" r="9" fill="#fff" /><circle cx="26.5" cy="20" r="7.2" fill="#E30A17" /><path d={starPath(35, 20, 4.2, -18)} fill="#fff" /></>; break;
    case "il": body = <><rect width="60" height="40" fill="#fff" /><rect y="5" width="60" height="5" fill="#0038B8" /><rect y="30" width="60" height="5" fill="#0038B8" /><path d="M30 13 L36 23.5 H24 Z M30 27 L24 16.5 H36 Z" fill="none" stroke="#0038B8" strokeWidth="1.6" /></>; break;
    case "eg": body = <>{tri("#CE1126", "#FFFFFF", "#000000", false)}<circle cx="30" cy="20" r="3.4" fill="#C09300" /></>; break;
    case "iq": body = <>{tri("#CE1126", "#FFFFFF", "#000000", false)}{[22, 30, 38].map((x) => <path key={x} d={starPath(x, 20, 2.6)} fill="#007A3D" />)}</>; break;
    case "ir": body = <>{tri("#239F40", "#FFFFFF", "#DA0000", false)}<circle cx="30" cy="20" r="3.2" fill="none" stroke="#DA0000" strokeWidth="1.2" /></>; break;
    case "ca": body = <><rect width="60" height="40" fill="#fff" /><rect width="15" height="40" fill="#D52B1E" /><rect x="45" width="15" height="40" fill="#D52B1E" /><path d={starPath(30, 20, 8)} fill="#D52B1E" /></>; break;
    case "au": body = <><rect width="60" height="40" fill="#012169" /><path d="M0 0 L30 20 M30 0 L0 20" stroke="#fff" strokeWidth="4" /><path d="M15 0 V20 M0 10 H30" stroke="#fff" strokeWidth="6" /><path d="M15 0 V20 M0 10 H30" stroke="#C8102E" strokeWidth="3" />
      {[[45, 10, 2.4], [52, 18, 2.2], [45, 32, 2.6], [38, 20, 2.2], [15, 31, 4]].map(([x, y, r], i) => <path key={i} d={starPath(x, y, r)} fill="#fff" />)}</>; break;
    // ── знамёна древности: тёмное поле, золотой знак, бахрома снизу (как у римского вексиллума)
    case "rome": body = <><rect width="60" height="40" fill="#8E1B1B" />
      <text x="30" y="25.5" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="Georgia, 'Times New Roman', serif" fill={GOLD_B} letterSpacing="0.5">SPQR</text>
      <path d="M6 7 H54 M6 31 H54" stroke={GOLD_B} strokeWidth="1.4" /></>; break;
    // Карфаген: знак Танит (треугольник, перекладина-руки, круг) на пурпуре
    case "carthage": body = <><rect width="60" height="40" fill="#4B1D5C" />
      <path d="M30 18 L22 34 H38 Z" fill={GOLD_B} /><path d="M19 15 Q19 18 22 18 H38 Q41 18 41 15" fill="none" stroke={GOLD_B} strokeWidth="2.4" /><circle cx="30" cy="10" r="4.4" fill={GOLD_B} /></>; break;
    // Спарта: белая лямбда на красном
    case "sparta": body = <><rect width="60" height="40" fill="#A3201B" /><path d="M19 34 L30 7 L41 34" fill="none" stroke="#F2EDE2" strokeWidth="5.5" strokeLinejoin="miter" /></>; break;
    // Афины: сова на синем
    case "athens": body = <><rect width="60" height="40" fill="#25457E" />
      <path d="M22 9 L25 14 M38 9 L35 14" stroke={GOLD_B} strokeWidth="2" /><ellipse cx="30" cy="23" rx="9.5" ry="12" fill={GOLD_B} />
      <circle cx="26.2" cy="18" r="3.4" fill="#F2EDE2" /><circle cx="33.8" cy="18" r="3.4" fill="#F2EDE2" /><circle cx="26.2" cy="18" r="1.5" fill="#1B1712" /><circle cx="33.8" cy="18" r="1.5" fill="#1B1712" />
      <path d="M30 21 L28.6 24 H31.4 Z" fill="#7A5A10" /></>; break;
    // Македония: Вергинское солнце (16 лучей)
    case "macedon": body = <><rect width="60" height="40" fill="#6E1F3A" />
      {Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; return <path key={i} d={`M${30 + Math.cos(a - 0.12) * 5} ${20 + Math.sin(a - 0.12) * 5} L${30 + Math.cos(a) * 15} ${20 + Math.sin(a) * 15} L${30 + Math.cos(a + 0.12) * 5} ${20 + Math.sin(a + 0.12) * 5} Z`} fill={GOLD_B} />; })}
      <circle cx="30" cy="20" r="5" fill={GOLD_B} /></>; break;
    // Персия (Ахемениды): крылатый диск на багровом
    case "persia": body = <><rect width="60" height="40" fill="#7D1F12" />
      {[0, 1, 2].map((i) => <path key={i} d={`M24 ${17 + i * 3} Q${14 - i * 2} ${15 + i * 3} ${6 + i * 3} ${16 + i * 4} M36 ${17 + i * 3} Q${46 + i * 2} ${15 + i * 3} ${54 - i * 3} ${16 + i * 4}`} fill="none" stroke={GOLD_B} strokeWidth="2.2" strokeLinecap="round" />)}
      <circle cx="30" cy="20" r="6" fill={GOLD_B} /><path d="M27 27 L30 34 L33 27" fill={GOLD_B} /></>; break;
    // Галлы: золотой трискелион на зелёном
    case "gaul": body = <><rect width="60" height="40" fill="#2F5233" />
      {[0, 120, 240].map((r) => <path key={r} d="M30 20 Q30 10 37 10 Q42 11 41 16 Q40 20 36 18" fill="none" stroke={GOLD_B} strokeWidth="2.6" strokeLinecap="round" transform={`rotate(${r} 30 20)`} />)}</>; break;
    default: body = isColor(String(code0)) ? <rect width="60" height="40" fill={String(code0)} />
      : <><rect width="60" height="40" fill="#D9CFB8" /><path d="M0 40 L60 0" stroke="#8C7A52" strokeWidth="3" /></>;
  }
  return (
    <svg viewBox="0 0 60 40" width={w} height={h} style={{ display: "block", boxShadow: "0 2px 4px rgba(0,0,0,0.5)", overflow: "visible" }}>
      {body}
      {ANCIENT_FLAGS.includes(code as FlagCode) ? <path d={Array.from({ length: 10 }, (_, i) => `M${3 + i * 6} 40 l3 4 l3 -4`).join(" ")} fill={GOLD_B} /> : null}
      <rect width="60" height="40" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
    </svg>
  );
};

