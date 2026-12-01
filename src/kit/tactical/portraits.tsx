// Стиль «Тактика» — фото людей: командиры и рамки портретов.
import React from "react";
import { Easing, Img, staticFile, useCurrentFrame } from "remotion";
import { Item, markLive, useClock } from "../index";
import { findPhoto, photoUrl, type PhotoTone } from "../people";
import { FlagBox, type FlagCode } from "./flags";
import { BONE, CINZEL, GOLD, SERIF, Z_UNITS, clamp, fadeIn, fitText, unzoom, useView } from "./base";
import { dateInCorner } from "./extras";

// ───────────────────────── ФОТО ЛЮДЕЙ ─────────────────────────

/**
 * Портрет: фото из people/ (по photo или по имени name), обрезанное сервером вокруг лица под размер w×h;
 * старый вариант — путь в public (photo="assets/x.jpg"); если фото нет — силуэт-заглушка.
 */
export const Portrait: React.FC<{ photo?: string; name?: string; w: number; h: number; tone?: PhotoTone; round?: boolean; cut?: boolean }> = ({ photo, name, w, h, tone = "bw", round, cut }) => {
  const shape: React.CSSProperties = { width: w, height: h, objectFit: "cover", display: "block", borderRadius: round ? "50%" : undefined };
  if (photo && /[\/]/.test(photo))
    return <Img src={staticFile(photo)} style={{ ...shape, filter: tone === "color" ? undefined : tone === "sepia" ? "grayscale(1) sepia(0.45) contrast(1.1)" : "grayscale(1) contrast(1.12) brightness(1.02)" }} />;
  const file = findPhoto(photo) ?? findPhoto(name);
  if (file) {
    // разрешение с запасом под наезд камеры
    return <Img src={photoUrl(file, w, h, tone, cut)} delayRenderTimeoutInMilliseconds={120000} maxRetries={2} style={cut ? { ...shape, objectFit: "contain", objectPosition: "50% 100%" } : shape} />;
  }
  return (
    <svg viewBox="0 0 100 120" width={w} height={h} preserveAspectRatio="xMidYMid slice" style={{ display: "block", background: "linear-gradient(180deg,#4A463F,#2A2722)", borderRadius: round ? "50%" : undefined }}>
      <path d="M50 22 c12 0 20 9 20 22 c0 14 -9 24 -20 24 c-11 0 -20 -10 -20 -24 c0 -13 8 -22 20 -22z" fill="#1B1915" />
      <path d="M30 30 h40 l-3 -9 c-10 -6 -24 -6 -34 0z" fill="#14120F" />
      <path d="M12 120 c3 -28 18 -42 38 -42 c20 0 35 14 38 42z" fill="#1B1915" />
    </svg>
  );
};

/**
 * Командир на карте: портрет в рамке на «шесте», над ним флаг, под ним табличка с именем. x,y — основание шеста (где штаб).
 * Фото берётся из папки people/ по имени само (photo — если файл назван иначе). tone — "color" (по умолч.) | "bw" | "sepia".
 * round — круглый медальон вместо прямоугольной рамки. flag — код страны (us uk de su jp it fr pl cn tw kr kp nl be gr in ru ua un vn svn fi hu ro tr il eg iq ir ca au).
 */
export const Commander: React.FC<{ x: number; y: number; name: string; photo?: string; tone?: PhotoTone; round?: boolean; flag?: FlagCode | string; at?: number; until?: number; size?: number; z?: number }> = ({
  x, y, name, photo, tone = "color", round, flag, at = 0, until, size: size0 = 1, z = Z_UNITS + 2,
}) => {
  const size = useView().fit(size0, 0.9, 1.5);
  const { t } = useClock();
  if (t >= at && (until == null || t <= until)) markLive(`cm:${name}`, `командир «${name}»`);
  const cw = 92 * size, ch = (round ? 92 : 112) * size, pole = 54 * size, fw = 50 * size;
  const totalH = pole + ch + (flag ? fw * 0.67 + 8 * size : 0) + 30 * size;
  return (
    <Item x={x} y={y - totalH / 2} w={Math.max(cw, 200 * size)} h={totalH} at={at} until={until} out="fade" z={z} jkey={`cmd-${name}`} style={{ filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.55))" }}>
      <div style={{ position: "absolute", left: "50%", bottom: 0, transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        {flag ? <div style={{ marginBottom: 6 * size }}><FlagBox code={flag} w={fw} /></div> : null}
        <div style={{ border: `${3 * size}px solid ${round ? GOLD : BONE}`, outline: `${1.5 * size}px solid #14120E`, background: "#222", borderRadius: round ? "50%" : undefined, overflow: "hidden" }}>
          <Portrait photo={photo} name={name} w={cw} h={ch} tone={tone} round={round} />
        </div>
        <div style={{ marginTop: -2, background: "#14120E", color: BONE, fontFamily: CINZEL, fontWeight: 700, fontSize: fitText(name, CINZEL, 700, 34 * size, 300 * size, 3, 1).fs, maxWidth: 300 * size, textAlign: "center", lineHeight: 1.15, padding: `${4 * size}px ${12 * size}px`, whiteSpace: "normal", letterSpacing: 1 }}>{name}</div>
        <div style={{ width: 4 * size, height: pole, background: "linear-gradient(90deg,#3A342A,#8A7E6A,#3A342A)" }} />
        <div style={{ width: 16 * size, height: 6 * size, borderRadius: "50%", background: "rgba(0,0,0,0.55)", marginTop: -3 * size }} />
      </div>
    </Item>
  );
};

/**
 * Портрет в рамке (как у Warfare Genius): сверху бирка с датой, ч/б фото в тёмной рамке с золотой кромкой,
 * снизу табличка — имя капителью и подпись курсивом. Можно класть на карту (внутрь CamPath) рядом с местом,
 * или на экран поверх всего. x,y — центр рамки. Фото — из папки people/ по имени (photo — если файл назван иначе).
 *   <PortraitFrame x={P("Sedan")[0] - 320} y={P("Sedan")[1]} name="Marshal Philippe Pétain" title="The hero of Verdun, 1916" date="May 1940" at={cue(s, "Pétain")} />
 */
export const PortraitFrame: React.FC<{
  x: number; y: number; name: string; title?: string; date?: string; photo?: string; tone?: PhotoTone; size?: number; at?: number; until?: number; z?: number;
}> = ({ x, y, name, title, date, photo, tone = "bw", size: size0 = 1, at = 0, until, z = Z_UNITS + 2 }) => {
  const { t } = useClock();
  const view = useView();
  // размер на экране постоянный (size — доля от 1, 1–1.6): вёрстка рамки и адрес фото не меняются от кадра к кадру
  const size = clamp(size0, 1, 1.6), k = 1 / view.zoom;
  const pw = 230 * size, ph = 288 * size, pad = 8 * size;
  const w = pw + pad * 2 + 4 * size;
  // имя — в одну строку, мельче, если не влезает; подпись — до 4 строк (в 3 длинная сжималась до ~16 px), табличка растёт под неё
  const inner = w - 24 * size;
  // длинное имя и дата — в 2 строки (ужать в одну — мельче 20 px, с телефона не прочесть)
  const nameF = fitText(name.toUpperCase(), CINZEL, 700, 36 * size, inner, 2, 1.2 * size);
  const titleF = title ? fitText(title, SERIF, 400, 32 * size, inner, 4) : null;
  const dateF = date ? fitText(date, SERIF, 700, 36 * size, w - 44 * size, 2) : null;
  const nameH = nameF.lines * nameF.fs * 1.1;
  const tagH = dateF ? 26 * size + dateF.lines * dateF.fs * 1.15 : 0;
  const plateH = 30 * size + nameH + (titleF ? 10 * size + titleF.lines * titleF.fs * 1.15 : 0);
  const h = tagH + ph + pad * 2 + plateH;
  // рамка приколота к месту на карте; у края кадра и над субтитрами плавно удерживается в кадре.
  // На запасные места не перескакивает — иначе при полёте камеры прыгает; перегруженный кадр сервер покажет ([CLUTTER])
  const [kx, ky] = view.keep(x, y, w * k, h * k);
  // место занято, только пока рамка видна: раньше отмечала его с начала ролика — ложные [CLUTTER] с 0:00
  if (t >= at && (until == null || t <= until + 0.4)) view.mark(`pf:${name}:${at}`, kx, ky, w * k, h * k, true);
  const p = Easing.out(Easing.cubic)(fadeIn(t, at, 0.6));
  // та же дата уже в углу кадра (DateTag) — бирку портрета не видно (место остаётся: рамка не прыгает, когда бирка
  // в углу сменится). Проверка после отрисовки кадра: бирки в углу к этому времени уже записали свои даты
  const frame = useCurrentFrame();
  const tagRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (tagRef.current) tagRef.current.style.visibility = date && dateInCorner(date, frame) ? "hidden" : "";
  });
  return (
    <Item x={kx} y={ky} w={w * k} h={h * k} at={at} until={until} out="fade" z={z} jkey={`pf-${name}-${at}`}
      style={{ filter: "drop-shadow(0 8px 10px rgba(0,0,0,0.55))" }}>
      <div style={{ width: w, ...unzoom(view.zoom, ` translateY(${(1 - p) * 12 * size}px)`) }}>
      {date ? (
        <div ref={tagRef} style={{ height: tagH - 6 * size, margin: `0 ${10 * size}px ${6 * size}px`, background: "linear-gradient(180deg,#EFE2BF,#DCCB9F)", border: `${1 * size}px solid #8C7A52`,
          display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontWeight: 700, color: "#2B241A", letterSpacing: 0.5, textAlign: "center",
          // бирка по высоте текста (было: фиксированная высота, перенос длинной даты вылезал из неё)
          fontSize: dateF?.fs, lineHeight: 1.15, padding: `0 ${8 * size}px` }}>{date}</div>
      ) : null}
      <div style={{ background: "#15130F", border: `${2 * size}px solid ${GOLD}`, padding: pad }}>
        <Portrait photo={photo} name={name} w={pw} h={ph} tone={tone} />
      </div>
      <div style={{ height: plateH, background: "#15130F", borderLeft: `${2 * size}px solid ${GOLD}`, borderRight: `${2 * size}px solid ${GOLD}`, borderBottom: `${2 * size}px solid ${GOLD}`,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: `0 ${8 * size}px`, textAlign: "center" }}>
        <div style={{ fontFamily: CINZEL, fontWeight: 700, fontSize: nameF.fs, color: BONE, letterSpacing: 1.2 * size, lineHeight: 1.1, maxWidth: inner, whiteSpace: nameF.lines > 1 ? "normal" : "nowrap" }}>{name.toUpperCase()}</div>
        {title && titleF ? <div style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: titleF.fs, color: "#CFC6B3", marginTop: 4 * size, lineHeight: 1.15, maxWidth: inner }}>{title}</div> : null}
      </div>
      </div>
    </Item>
  );
};

