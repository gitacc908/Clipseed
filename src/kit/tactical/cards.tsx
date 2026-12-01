// Стиль «Тактика» — киношные карточки: герой, глава, противостояние, факт, архивное фото, окно под сток.
import React from "react";
import { Easing, Img, getInputProps, staticFile } from "remotion";
import { markLive, useClock, useUnits } from "../index";
import { BONE, CINZEL, GOLD, RED, SERIF, clamp, fadeIn, fitText, serverUrl, textW } from "./base";
import { Portrait } from "./portraits";

// ───────────────────────── КИНОШНЫЕ КАРТОЧКИ (Warfare Genius) ─────────────────────────

const Full: React.FC<{ at: number; until?: number; children: React.ReactNode; bg?: string; z?: number }> = ({ at, until, children, bg = "#15140F", z = 40 }) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  if (t < at || (until != null && t > until + 0.5)) return null;
  markLive(`card:${at}`, "карточка", true);
  const op = fadeIn(t, at, 0.5) * (until != null ? 1 - fadeIn(t, until, 0.5) : 1);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, zIndex: z, opacity: op, background: bg }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 70% 70% at 50% 45%, rgba(60,52,40,0.35), rgba(0,0,0,0) 70%)" }} />
      {children}
    </div>
  );
};
const Appear: React.FC<{ at: number; dur?: number; dy?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, dur = 0.7, dy = 14, children, style }) => {
  const { t } = useClock();
  const p = Easing.out(Easing.cubic)(fadeIn(t, at, dur));
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * dy}px)`, ...style }}>{children}</div>;
};
const GoldRule: React.FC<{ w: number; at: number }> = ({ w, at }) => {
  const { t } = useClock();
  const p = Easing.inOut(Easing.cubic)(fadeIn(t, at, 0.8));
  return (
    <div style={{ position: "relative", width: w, height: 14, margin: "0 auto" }}>
      <div style={{ position: "absolute", left: (w * (1 - p)) / 2, width: w * p, top: 6, height: 1.5, background: GOLD }} />
      <div style={{ position: "absolute", left: w / 2 - 5, top: 2, width: 10, height: 10, background: GOLD, transform: `rotate(45deg) scale(${p})` }} />
    </div>
  );
};

/**
 * Карточка героя: красная лента с именем, биография, портрет с виньеткой (ч/б). На весь кадр.
 * cutout — фигура вырезана из фото без фона и стоит справа во весь рост кадра (как Риджуэй у Tactical Genius);
 * overMap — фон полупрозрачный: сквозь затемнение слева видна карта/сцена под карточкой.
 */
export const HeroCard: React.FC<{ name: string; bio: string; photo?: string; subtitle?: string; at: number; until?: number; cutout?: boolean; overMap?: boolean }> = ({
  name, bio, photo, subtitle, at, until, cutout, overMap,
}) => {
  const { W, H, portrait: vert } = useUnits();
  const { t } = useClock();
  const rise = Easing.out(Easing.cubic)(fadeIn(t, at + 0.25, 0.9));
  // текст — левее портрета (вырезанная фигура стоит справа шириной 0.78 H): ширина до её края с зазором,
  // длинное имя на ленте уменьшается, а не уезжает под портрет. Шортс (9:16): текст сверху на всю ширину, портрет под ним
  const textL = vert ? W * 0.07 : W * 0.06, photoL = cutout ? W * 0.96 - H * 0.78 : W * 0.92 - 560;
  const textWd = vert ? W * 0.86 : Math.max(W * 0.3, Math.min(W * 0.5, photoL - textL - W * 0.03));
  const nameUp = name.toUpperCase();
  const nameFs = Math.max(46, Math.min(72, (72 * (textWd - 80)) / Math.max(1, textW(nameUp, CINZEL, 800, 72, 2))));
  return (
    <Full at={at} until={until} // карта сквозь фон еле видна: тёмный по всему кадру (за портретом тоже), слева — почти сплошной
      bg={overMap ? "linear-gradient(90deg, rgba(12,10,8,0.96) 0%, rgba(12,10,8,0.9) 45%, rgba(12,10,8,0.8) 75%, rgba(12,10,8,0.72) 100%)" : undefined}>
      <div style={{ position: "absolute", left: textL, top: vert ? H * 0.08 : H * 0.24, width: textWd, zIndex: 2 }}>
        <Appear at={at + 0.2} dy={0}>
          <div style={{ display: "inline-block", background: RED, color: "#fff", fontFamily: CINZEL, fontWeight: 800, fontSize: nameFs, letterSpacing: 2, padding: "10px 52px 10px 28px", whiteSpace: "nowrap",
            clipPath: "polygon(0 0, 100% 0, calc(100% - 22px) 50%, 100% 100%, 0 100%)", boxShadow: "0 4px 10px rgba(0,0,0,0.5)" }}>{nameUp}</div>
        </Appear>
        {subtitle ? <Appear at={at + 0.5}><div style={{ marginTop: 18, fontFamily: CINZEL, fontWeight: 700, color: GOLD, fontSize: 40, letterSpacing: 4 }}>{subtitle.toUpperCase()}</div></Appear> : null}
        <Appear at={at + 0.75}>
          <div style={{ marginTop: 22, fontFamily: SERIF, fontSize: 44, lineHeight: 1.35, color: "#E2DACB" }}>{bio}</div>
        </Appear>
      </div>
      {vert ? (
        // шортс: портрет под текстом, по центру; вырезанная фигура — во весь низ кадра (субтитры лягут на неё)
        <Appear at={at + 0.35} dy={0} style={{ position: "absolute", left: (W - W * (cutout ? 0.9 : 0.72)) / 2, top: cutout ? undefined : H * 0.46, bottom: cutout ? 0 : undefined }}>
          {cutout ? <Portrait photo={photo} name={name} w={W * 0.9} h={H * 0.52} cut />
            : <div style={{ WebkitMaskImage: "radial-gradient(ellipse 68% 72% at 50% 45%, #000 55%, transparent 100%)", maskImage: "radial-gradient(ellipse 68% 72% at 50% 45%, #000 55%, transparent 100%)" }}>
              <Portrait photo={photo} name={name} w={W * 0.72} h={W * 0.9} />
            </div>}
        </Appear>
      ) : cutout ? (
        <div style={{ position: "absolute", right: W * 0.04, bottom: 0, opacity: fadeIn(t, at + 0.25, 0.5), transform: `translateY(${((1 - rise) * 40).toFixed(1)}px)`,
          filter: "drop-shadow(-14px 10px 24px rgba(0,0,0,0.65))" }}>
          <Portrait photo={photo} name={name} w={H * 0.78} h={H * 0.98} cut />
        </div>
      ) : (
        <Appear at={at + 0.35} dy={0} style={{ position: "absolute", right: W * 0.08, top: H * 0.14 }}>
          <div style={{ WebkitMaskImage: "radial-gradient(ellipse 68% 72% at 50% 45%, #000 55%, transparent 100%)", maskImage: "radial-gradient(ellipse 68% 72% at 50% 45%, #000 55%, transparent 100%)" }}>
            <Portrait photo={photo} name={name} w={560} h={700} />
          </div>
        </Appear>
      )}
    </Full>
  );
};

/** Карточка главы: «MOVE ONE» золотом, линия, большой заголовок, курсивом место и даты. children — фон (например, тёмная карта). */
export const ChapterCard: React.FC<{ kicker?: string; title: string; subtitle?: string; at: number; until?: number; children?: React.ReactNode }> = ({ kicker, title, subtitle, at, until, children }) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const p = Easing.out(Easing.cubic)(fadeIn(t, at + 0.45, 1.1));
  return (
    <Full at={at} until={until}>
      {children ? <div style={{ position: "absolute", inset: 0, opacity: 0.35, filter: "grayscale(0.6) brightness(0.55)" }}>{children}</div> : null}
      <div style={{ position: "absolute", left: 0, width: W, top: H * 0.5, transform: "translateY(-50%)", textAlign: "center" }}>
        {kicker ? <Appear at={at + 0.15}><div style={{ fontFamily: CINZEL, fontWeight: 700, color: GOLD, fontSize: 46, letterSpacing: 8, marginBottom: 12 }}>{kicker.toUpperCase()}</div></Appear> : null}
        <GoldRule w={420} at={at + 0.3} />
        <div style={{ fontFamily: CINZEL, fontWeight: 700, color: BONE, fontSize: fitText(title, CINZEL, 700, 100, W * 0.86, 2, 2).fs, maxWidth: W * 0.86, margin: "18px auto 0", lineHeight: 1.1, letterSpacing: 2 + 22 * (1 - p), opacity: p, filter: p < 1 ? `blur(${((1 - p) * 6).toFixed(1)}px)` : undefined, textShadow: "0 4px 18px rgba(0,0,0,0.6)" }}>{title}</div>
        {subtitle ? <Appear at={at + 1.2}><div style={{ marginTop: 10, fontFamily: SERIF, fontStyle: "italic", color: "#D9D1C0", fontSize: 52 }}>{subtitle}</div></Appear> : null}
      </div>
    </Full>
  );
};

/** Противостояние: два портрета в золотых рамках по краям, по центру крупное число/слово, подпись, цитата. */
export const VersusCard: React.FC<{
  left: { name: string; photo?: string }; right: { name: string; photo?: string }; big: string; caption?: string; quote?: string; at: number; until?: number;
}> = ({ left, right, big, caption, quote, at, until }) => {
  const { W, H, portrait: vert } = useUnits();
  // шортс (9:16): оба портрета рядом сверху, число и подпись — под ними на всю ширину
  const slot = vert ? W * 0.46 : 460, pw = vert ? W * 0.38 : 330, ph = pw * (420 / 330);
  const side = (pp: { name: string; photo?: string }, x: number, delay: number) => (
    <Appear at={at + delay} dy={0} style={{ position: "absolute", left: x - slot / 2, top: vert ? H * 0.09 : H * 0.16, width: slot, textAlign: "center" }}>
      <div style={{ border: `2px solid ${GOLD}`, padding: 8, display: "inline-block" }}><Portrait photo={pp.photo} name={pp.name} w={pw} h={ph} /></div>
      <div style={{ marginTop: 14, fontFamily: CINZEL, fontWeight: 700, color: BONE, fontSize: fitText(pp.name.toUpperCase(), CINZEL, 700, 40, slot - 20, 1, 2).fs, letterSpacing: 2, whiteSpace: "nowrap" }}>{pp.name.toUpperCase()}</div>
    </Appear>
  );
  const midW = vert ? W * 0.9 : W * 0.4;
  return (
    <Full at={at} until={until}>
      {side(left, vert ? W * 0.26 : W * 0.17, 0.2)}
      {side(right, vert ? W * 0.74 : W * 0.83, 0.45)}
      <div style={{ position: "absolute", left: (W - midW) / 2, width: midW, top: vert ? H * 0.56 : H * 0.5, transform: "translateY(-50%)", textAlign: "center" }}>
        <Appear at={at + 0.8}><div style={{ fontFamily: CINZEL, fontWeight: 800, color: BONE, fontSize: fitText(big, CINZEL, 800, vert ? 120 : 104, midW, 1, 4).fs, letterSpacing: 4, whiteSpace: "nowrap" }}>{big}</div></Appear>
        {caption ? <Appear at={at + 1.1}><div style={{ fontFamily: SERIF, fontStyle: "italic", color: "#D9D1C0", fontSize: 46, marginTop: 4 }}>{caption}</div></Appear> : null}
        {quote ? <Appear at={at + 1.6}><div style={{ fontFamily: SERIF, color: "#C2B9A6", fontSize: 40, marginTop: 30, lineHeight: 1.35 }}>{quote}</div></Appear> : null}
      </div>
    </Full>
  );
};

/** Карточка факта: крупное число/слово золотом или костью + подпись (+ источник). */
export const FactCard: React.FC<{ big: string; caption?: string; source?: string; at: number; until?: number; gold?: boolean }> = ({ big, caption, source, at, until, gold }) => {
  const { W, H } = useUnits();
  return (
    <Full at={at} until={until}>
      <div style={{ position: "absolute", left: 0, width: W, top: H * 0.48, transform: "translateY(-50%)", textAlign: "center" }}>
        <Appear at={at + 0.2}><div style={{ fontFamily: CINZEL, fontWeight: 800, color: gold ? GOLD : BONE, fontSize: fitText(big, CINZEL, 800, 170, W * 0.86, 1, 6).fs, whiteSpace: "nowrap", letterSpacing: 6, textShadow: "0 6px 24px rgba(0,0,0,0.6)" }}>{big}</div></Appear>
        <GoldRule w={300} at={at + 0.5} />
        {caption ? <Appear at={at + 0.7}><div style={{ marginTop: 14, fontFamily: SERIF, fontStyle: "italic", color: "#D3CAB7", fontSize: 56 }}>{caption}</div></Appear> : null}
        {source ? <Appear at={at + 1}><div style={{ marginTop: 18, fontFamily: CINZEL, fontWeight: 700, color: "#B3A88F", fontSize: 36, letterSpacing: 4 }}>{source.toUpperCase()}</div></Appear> : null}
      </div>
    </Full>
  );
};

/**
 * Архивное фото на весь кадр: ч/б или сепия, медленный наезд (Ken Burns), зерно, подпись внизу слева.
 * src — файл из public/assets. zoom — [от, до], pan — сдвиг в единицах [dx, dy] за время показа.
 */
export const ArchivePhoto: React.FC<{ src: string; at: number; until: number; caption?: string; zoom?: [number, number]; pan?: [number, number]; tone?: "bw" | "sepia" }> = ({
  src, at, until, caption, zoom = [1.04, 1.16], pan = [-30, -10], tone = "bw",
}) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const k = clamp((t - at) / Math.max(0.1, until - at), 0, 1);
  const z = zoom[0] + (zoom[1] - zoom[0]) * k;
  return (
    <Full at={at} until={until} bg="#000">
      <div style={{ position: "absolute", inset: 0, transform: `translate(${pan[0] * k}px,${pan[1] * k}px) scale(${z})` }}>
        <Img src={staticFile(src)} style={{ width: W, height: H, objectFit: "cover", filter: tone === "sepia" ? "grayscale(1) sepia(0.5) contrast(1.1)" : "grayscale(1) contrast(1.15)" }} />
      </div>
      {caption ? <Appear at={at + 0.6} style={{ position: "absolute", left: W * 0.05, bottom: H * 0.2, fontFamily: SERIF, fontStyle: "italic", color: "#E2DACB", fontSize: 44, textShadow: "0 2px 6px rgba(0,0,0,0.9)" }}>{caption}</Appear> : null}
    </Full>
  );
};

/**
 * Окно под стоковый ролик (вставляется вручную при монтаже): тёмный кадр с описанием.
 * Сервер собирает все окна в список с таймкодами (renders/<id>_stock.txt) и показывает его в окне студии.
 */
export const StockSlot: React.FC<{ at: number; dur: number; note: string }> = ({ at, dur, note }) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  if (t >= at && t <= at + dur) {
    const g = globalThis as { __stockSent?: Set<string> };
    g.__stockSent ??= new Set();
    const key = `${at.toFixed(2)}|${note}`;
    const props = getInputProps() as { jobId?: string; serverUrl?: string };
    if (!g.__stockSent.has(key) && props.jobId && typeof Image !== "undefined") {
      g.__stockSent.add(key);
      new Image().src = `${serverUrl()}/api/stock-mark?job=${encodeURIComponent(props.jobId)}&at=${at.toFixed(2)}&dur=${dur.toFixed(2)}&note=${encodeURIComponent(note)}`;
    }
  }
  if (t < at || t > at + dur) return null;
  markLive(`stock:${at}`, "сток", true);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, zIndex: 45, background: "#0B0A08", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
      <div style={{ fontFamily: CINZEL, color: GOLD, fontSize: 26, letterSpacing: 8 }}>STOCK FOOTAGE</div>
      <div style={{ marginTop: 14, fontFamily: SERIF, fontStyle: "italic", color: "#8F8676", fontSize: 34, maxWidth: W * 0.7, textAlign: "center" }}>{note}</div>
    </div>
  );
};
