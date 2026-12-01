// «Хроника», ниша «Разбор»: инфографика вертикального шортса-разбора — досье человека, «сказал — случилось» со штампом,
// заголовок статьи с маркером, таймлайн-лента, курс / индекс. Один язык: тёмное стекло, белый текст, красный акцент.
// В вертикальном кадре всё стоит в верхних ~65 % (ниже — субтитры на 70–75 % высоты и подпись YouTube).
import React from "react";
import { AbsoluteFill, Img, Easing, useCurrentFrame, useVideoConfig } from "remotion";
import { sfx } from "../kit/sfx";
import { textTag } from "../kit/core/hooks";
import { C, FONT, useT, useFrame, usePortraitUrl } from "./index";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = Easing.out(Easing.cubic);
const life = (t: number, at: number, until?: number) => clamp((t - at) / 0.35) * (until == null ? 1 : 1 - clamp((t - until) / 0.3));
export const RED = "#E5262B";
const GLASS: React.CSSProperties = { background: "rgba(12,15,22,0.78)", backdropFilter: "blur(14px)", borderRadius: 22, boxShadow: "0 24px 60px rgba(0,0,0,0.55)" };
const MONO = "Consolas, 'Courier New', monospace";
const useClk = () => ({ frame: useCurrentFrame(), fps: useVideoConfig().fps });
/** Затемнение верха кадра под карточкой: графика читается на любом кадре, низ (субтитры) не трогает. */
const TopShade: React.FC<{ k: number }> = ({ k }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,${(0.55 * k).toFixed(2)}) 0%, rgba(0,0,0,${(0.3 * k).toFixed(2)}) 55%, rgba(0,0,0,0) 72%)` }} />
);
/** Место карточки: вертикальный кадр — по ширине сверху (top), горизонтальный — слева сверху, 860 px. */
const useCardBox = (top = 220): React.CSSProperties => {
  const { portrait } = useFrame();
  return portrait ? { position: "absolute", left: 60, right: 60, top } : { position: "absolute", left: 90, top: 110, width: 860 };
};
/** Маленький ярлык над карточкой: «ДОСЬЕ», «СКАЗАЛ», «КУРС». */
const Kicker: React.FC<{ text: string; color?: string }> = ({ text, color = RED }) => (
  <div style={{ display: "inline-block", background: color, color: "#fff", fontSize: 40, fontWeight: 800, letterSpacing: 4, padding: "4px 16px", borderRadius: 6 }}>{text.toUpperCase()}</div>
);
// длинный текст — мельче, но не меньше 40 px (смотрят с телефона)
const fit = (text: string, big: number, len: number) => Math.round(Math.max(40, big * 0.62, Math.min(big, (big * len) / Math.max(len, text.length))));

// ───────────────────────── ДОСЬЕ ─────────────────────────
/**
 * Досье человека: фото в уголках-скобках (из «Моих материалов» или Commons, photo — имя латиницей), имя, роль, годы,
 * 2–4 факта строками — каждый на своём слове (at), без at — по очереди после появления.
 *   <Dossier name="Владимир Жириновский" photo="Vladimir Zhirinovsky" role="лидер ЛДПР" years="1946–2022"
 *     facts={[{ text: "36 лет во главе партии", at: cue(s1, "тридцать") }]} at={cue(s1, "Жириновский")} until={…} />
 */
export const Dossier: React.FC<{ name: string; photo?: string; role?: string; years?: string; facts?: (string | { text: string; at?: number })[]; at: number; until?: number; tone?: "bw" | "color" }> = ({
  name, photo, role, years, facts = [], at, until, tone = "bw",
}) => {
  const t = useT();
  const url = usePortraitUrl(photo ?? name, tone);
  const box = useCardBox();
  const k = easeOut(life(t, at, until));
  if (k <= 0 || url === undefined) return null;
  const items = facts.map((f, i) => (typeof f === "string" ? { text: f, at: at + 0.8 + i * 0.7 } : { text: f.text, at: f.at ?? at + 0.8 + i * 0.7 }));
  const bracket = (pos: React.CSSProperties) => <div style={{ position: "absolute", width: 46, height: 46, borderColor: RED, borderStyle: "solid", borderWidth: 0, ...pos }} />;
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <TopShade k={k} />
      <div style={{ ...box, ...GLASS, padding: 34, opacity: k, transform: `translateY(${(-40 * (1 - k)).toFixed(1)}px)` }}>
        <div style={{ display: "flex", gap: 32, alignItems: "flex-start" }}>
          {url ? (
            <div style={{ position: "relative", width: 300, height: 375, flex: "none", padding: 14 }}>
              <Img src={url} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              {bracket({ left: 0, top: 0, borderLeftWidth: 7, borderTopWidth: 7 })}
              {bracket({ right: 0, top: 0, borderRightWidth: 7, borderTopWidth: 7 })}
              {bracket({ left: 0, bottom: 0, borderLeftWidth: 7, borderBottomWidth: 7 })}
              {bracket({ right: 0, bottom: 0, borderRightWidth: 7, borderBottomWidth: 7 })}
            </div>
          ) : null}
          <div style={{ flex: 1, minWidth: 0, paddingTop: 6 }}>
            <Kicker text="досье" />
            <div {...textTag(name)} style={{ fontSize: fit(name, 68, 16), fontWeight: 800, color: C.text, lineHeight: 1.04, marginTop: 18 }}>{name.toUpperCase()}</div>
            {role ? <div {...textTag(role)} style={{ fontSize: 42, color: C.dim, marginTop: 14, lineHeight: 1.2 }}>{role}</div> : null}
            {years ? <div {...textTag(years)} style={{ fontSize: 44, color: RED, fontFamily: MONO, fontWeight: 700, marginTop: 16 }}>{years}</div> : null}
          </div>
        </div>
        {items.length ? (
          <div style={{ marginTop: 26, borderTop: "2px solid rgba(255,255,255,0.14)", paddingTop: 10 }}>
            {items.map((f, i) => {
              const g = easeOut(clamp((t - f.at) / 0.35));
              return g > 0 ? (
                <div key={i} {...textTag(f.text)} style={{ display: "flex", gap: 18, alignItems: "baseline", fontSize: 46, color: C.text, lineHeight: 1.25, marginTop: 14, opacity: g,
                  transform: `translateX(${(-24 * (1 - g)).toFixed(1)}px)` }}>
                  <span style={{ color: RED, fontWeight: 800, fontFamily: MONO }}>{String(i + 1).padStart(2, "0")}</span>
                  <span>{f.text}</span>
                </div>
              ) : null;
            })}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── СКАЗАЛ — СЛУЧИЛОСЬ ─────────────────────────
const VERDICT: Record<string, { text: string; color: string }> = {
  yes: { text: "СБЫЛОСЬ", color: "#2FBF71" }, no: { text: "НЕ СБЫЛОСЬ", color: RED }, half: { text: "НАТЯЖКА", color: "#F2A93B" },
};
/**
 * Проверка слов делом: сверху — что сказал (цитата, кто, когда), на at2 снизу — что случилось (когда), на at3 — штамп
 * verdict: "yes" — СБЫЛОСЬ (зелёный), "no" — НЕ СБЫЛОСЬ (красный), "half" — НАТЯЖКА (жёлтый) или свой текст штампа.
 *   <Verdict who="Жириновский" when="2014" claim="Россия нападёт первой" fact="Слова взяты из часовой речи — таких фраз сотни"
 *     factWhen="2022" verdict="half" at={cue(s2, "сказал")} at2={cue(s2, "речи")} at3={cue(s2, "натяжка")} until={…} />
 */
export const Verdict: React.FC<{ claim: string; who?: string; when?: string; fact: string; factWhen?: string; verdict: "yes" | "no" | "half" | string; at: number; at2?: number; at3?: number; until?: number }> = ({
  claim, who, when, fact, factWhen, verdict, at, at2, at3, until,
}) => {
  const t = useT();
  const clk = useClk();
  const box = useCardBox(200);
  const T2 = at2 ?? at + 1.6, T3 = at3 ?? T2 + 1.4;
  sfx(clk, "stamp", T3 + 0.05, 0.8);
  const k = easeOut(life(t, at, until));
  if (k <= 0) return null;
  const k2 = easeOut(clamp((t - T2) / 0.4)), s = clamp((t - T3) / 0.22);
  const v = VERDICT[verdict] ?? { text: verdict.toUpperCase(), color: RED };
  const head = (label: string, sub?: string) => (
    <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
      <Kicker text={label} color={label === "сказал" ? "#3B4C66" : RED} />
      {sub ? <span style={{ fontSize: 40, color: C.dim, fontFamily: MONO }}>{sub}</span> : null}
    </div>
  );
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <TopShade k={k} />
      <div style={{ ...box, opacity: k }}>
        <div style={{ ...GLASS, padding: "28px 34px", transform: `translateY(${(-30 * (1 - k)).toFixed(1)}px)` }}>
          {head("сказал", [who, when].filter(Boolean).join(", "))}
          <div {...textTag(claim)} style={{ fontSize: fit(claim, 56, 40), fontWeight: 700, color: C.text, lineHeight: 1.18, marginTop: 16, fontStyle: "italic" }}>«{claim}»</div>
        </div>
        <div style={{ height: 70, display: "flex", justifyContent: "center", alignItems: "center", opacity: k2 }}>
          <svg width={60} height={60} viewBox="0 0 60 60"><path d="M30 6 V48 M14 34 L30 52 L46 34" stroke="#fff" strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <div style={{ ...GLASS, padding: "28px 34px", opacity: k2, transform: `translateY(${(30 * (1 - k2)).toFixed(1)}px)`, position: "relative" }}>
          {head("случилось", factWhen)}
          <div {...textTag(fact)} style={{ fontSize: fit(fact, 52, 44), fontWeight: 700, color: C.text, lineHeight: 1.2, marginTop: 16 }}>{fact}</div>
          {s > 0 ? (
            <div {...textTag(v.text)} style={{ position: "absolute", right: 26, top: -64, border: `8px solid ${v.color}`, color: v.color, borderRadius: 14, padding: "6px 22px",
              fontSize: 64, fontWeight: 900, letterSpacing: 3, background: "rgba(12,15,22,0.55)", whiteSpace: "nowrap",
              transform: `rotate(-9deg) scale(${(1.7 - 0.7 * Easing.out(Easing.back(2))(s)).toFixed(3)})`, opacity: Math.min(1, s * 2) }}>{v.text}</div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── ЗАГОЛОВОК ─────────────────────────
/**
 * Заголовок статьи или новости — карточка-«скриншот» на бумаге: источник и дата сверху, заголовок крупно с засечками;
 * mark — кусок заголовка, который на markAt закрашивается жёлтым маркером. Источник, дата и заголовок — только из текста озвучки.
 *   <Headline source="Коммерсантъ" date="12 марта 2014" title="Жириновский предсказал …" mark="предсказал" markAt={cue(s1, "предсказал")} at={…} until={…} />
 */
export const Headline: React.FC<{ source: string; date?: string; title: string; mark?: string; markAt?: number; at: number; until?: number }> = ({
  source, date, title, mark, markAt, at, until,
}) => {
  const t = useT();
  const box = useCardBox(260);
  const k = easeOut(life(t, at, until));
  if (k <= 0) return null;
  const i = mark ? title.toLowerCase().indexOf(mark.toLowerCase()) : -1;
  const m = clamp((t - (markAt ?? at + 1)) / 0.5);
  const size = fit(title, 66, 48);
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <TopShade k={k} />
      <div style={{ ...box, background: "#F6F3EC", borderRadius: 10, padding: "30px 38px 38px", boxShadow: "0 30px 70px rgba(0,0,0,0.6)", opacity: k,
        transform: `translateY(${(60 * (1 - k)).toFixed(1)}px) rotate(${(-1.6 + 0.6 * k).toFixed(2)}deg)` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "3px solid #1A1A1A", paddingBottom: 14 }}>
          <span {...textTag(source)} style={{ fontSize: 40, fontWeight: 900, color: "#1A1A1A", letterSpacing: 1 }}>{source.toUpperCase()}</span>
          {date ? <span {...textTag(date)} style={{ fontSize: 40, color: "#6B6B6B", fontFamily: MONO }}>{date}</span> : null}
        </div>
        <div {...textTag(title)} style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, fontSize: size, lineHeight: 1.16, color: "#141414", marginTop: 22 }}>
          {i < 0 ? title : (
            <>
              {title.slice(0, i)}
              <span style={{ backgroundImage: "linear-gradient(transparent 12%, #FFE14D 12%, #FFE14D 88%, transparent 88%)", backgroundRepeat: "no-repeat",
                backgroundSize: `${(m * 100).toFixed(1)}% 100%`, padding: "0 4px", margin: "0 -4px" }}>{title.slice(i, i + mark!.length)}</span>
              {title.slice(i + mark!.length)}
            </>
          )}
        </div>
        <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          {[0.94, 0.88, 0.6].map((w, j) => <div key={j} style={{ height: 14, width: `${w * 100}%`, background: "#D9D4C8", borderRadius: 7 }} />)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── ТАЙМЛАЙН ─────────────────────────
/**
 * Лента дат: на слове каждой даты (at) снизу выезжает точка с датой и событием, текущая — красная и крупная, прошлые
 * тускнеют; видно не больше 4 последних. Один таймлайн на рассказ, точки — на все даты из текста.
 *   <Timeline items={[{ date: "1991", text: "основал партию", at: cue(s0, "девяносто") }, …]} until={…} />
 */
export const Timeline: React.FC<{ items: { date: string; text: string; at: number }[]; until?: number; title?: string }> = ({ items, until, title }) => {
  const t = useT();
  const { portrait } = useFrame();
  const at = items[0]?.at ?? 0;
  const k = easeOut(life(t, at - 0.2, until));
  if (k <= 0 || !items.length) return null;
  const shown = items.filter((it) => t >= it.at - 0.05);
  const cur = shown.length - 1;
  const vis = shown.slice(-4), off = shown.length - vis.length;
  const rowH = portrait ? 210 : 150, top = portrait ? 260 : 150, left = portrait ? 90 : 110;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, opacity: k }}>
      <AbsoluteFill style={{ background: `linear-gradient(90deg, rgba(0,0,0,${(0.7 * k).toFixed(2)}) 0%, rgba(0,0,0,${(0.35 * k).toFixed(2)}) ${portrait ? 85 : 50}%, rgba(0,0,0,0) 100%)` }} />
      {title ? <div {...textTag(title)} style={{ position: "absolute", left, top: top - 110, fontSize: 44, fontWeight: 800, letterSpacing: 4, color: C.dim }}>{title.toUpperCase()}</div> : null}
      <div style={{ position: "absolute", left: left + 22, top: top + 30, width: 6, height: Math.max(0, (vis.length - 1) * rowH), background: "rgba(255,255,255,0.3)", borderRadius: 3 }} />
      {vis.map((it, j) => {
        const i = j + off, g = easeOut(clamp((t - it.at) / 0.4)), now = i === cur;
        return (
          <div key={i} style={{ position: "absolute", left, top: top + j * rowH, display: "flex", gap: 34, alignItems: "flex-start", opacity: g * (now ? 1 : 0.55),
            transform: `translateY(${(50 * (1 - g)).toFixed(1)}px)`, right: portrait ? 60 : undefined, width: portrait ? undefined : 900 }}>
            <div style={{ width: 50, height: 50, flex: "none", borderRadius: "50%", background: now ? RED : "#5A6478", border: "6px solid #fff", marginTop: 12,
              boxShadow: now ? "0 0 26px rgba(229,38,43,0.9)" : "none", transform: `scale(${now ? 1.15 : 0.8})` }} />
            <div>
              <div {...textTag(it.date)} style={{ fontSize: now ? 72 : 54, fontWeight: 800, color: now ? C.text : C.dim, fontFamily: MONO, lineHeight: 1 }}>{it.date}</div>
              <div {...textTag(it.text)} style={{ fontSize: now ? 50 : 42, color: now ? C.text : C.dim, lineHeight: 1.2, marginTop: 8 }}>{it.text}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ───────────────────────── КУРС / ИНДЕКС ─────────────────────────
/**
 * Курс, цена, индекс: число бежит к value, рядом плашка изменения (change, % — со знаком: ▲ зелёная, ▼ красная;
 * bad — рост плохой новостью: ▲ красная), под ним мини-график points прорисовывается слева направо, конец — светящаяся точка.
 *   <Rate title="Курс доллара" value={100} suffix=" ₽" change={12} bad points={[74, 76, 81, 90, 100]} at={cue(s1, "курс")} until={…} />
 */
export const Rate: React.FC<{ title: string; value: number; prefix?: string; suffix?: string; change?: number; bad?: boolean; points?: number[]; labels?: [string, string]; at: number; until?: number }> = ({
  title, value, prefix = "", suffix = "", change, bad = false, points = [], labels, at, until,
}) => {
  const t = useT();
  const box = useCardBox(240);
  const { portrait } = useFrame();
  const k = easeOut(life(t, at, until));
  if (k <= 0) return null;
  const run = easeOut(clamp((t - at - 0.2) / 1.6));
  const dec = value % 1 ? (Math.abs(value) < 10 ? 2 : 1) : 0;
  const shown = (value * run).toFixed(dec).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const up = (change ?? 0) >= 0, good = bad ? !up : up, col = change == null ? C.dim : good ? "#2FBF71" : RED;
  const gw = portrait ? 840 : 760, gh = 240;
  const lo = Math.min(...points), hi = Math.max(...points), n = points.length;
  const P = points.map((p, i) => [(i / Math.max(1, n - 1)) * gw, gh - 16 - ((p - lo) / Math.max(1e-9, hi - lo)) * (gh - 40)]);
  const len = P.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0), 0);
  // голова графика — там, куда дошла линия
  let left = len * run, head = P[0] ?? [0, 0];
  for (let i = 1; i < n; i++) {
    const seg = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (left <= seg) { head = [P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * left) / seg, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * left) / seg]; break; }
    left -= seg; head = P[i];
  }
  const lineCol = points.length > 1 && points[n - 1] >= points[0] ? (bad ? RED : "#2FBF71") : bad ? "#2FBF71" : RED;
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      <TopShade k={k} />
      <div style={{ ...box, ...GLASS, padding: "30px 36px 34px", opacity: k, transform: `translateY(${(-30 * (1 - k)).toFixed(1)}px)` }}>
        <div {...textTag(title)} style={{ fontSize: 46, fontWeight: 800, letterSpacing: 3, color: C.dim }}>{title.toUpperCase()}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 26, marginTop: 10, flexWrap: "wrap" }}>
          <div style={{ fontSize: 130, fontWeight: 800, color: C.text, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{prefix}{shown}{suffix}</div>
          {change != null ? (
            <div style={{ background: col, color: "#fff", fontSize: 50, fontWeight: 800, padding: "6px 18px", borderRadius: 12, opacity: clamp((t - at - 0.9) / 0.3) }}>
              {up ? "▲" : "▼"} {Math.abs(change).toString().replace(".", ",")}%
            </div>
          ) : null}
        </div>
        {n > 1 ? (
          <svg width={gw} height={gh} style={{ marginTop: 18, overflow: "visible", maxWidth: "100%" }}>
            <path d={P.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ") + ` L${gw} ${gh} L0 ${gh} Z`} fill={lineCol} opacity={0.12 * run} />
            <path d={P.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ")} fill="none" stroke={lineCol} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round"
              strokeDasharray={`${(len * run).toFixed(1)} ${len.toFixed(1)}`} />
            <circle cx={head[0]} cy={head[1]} r={14} fill={lineCol} />
            <circle cx={head[0]} cy={head[1]} r={28} fill="none" stroke={lineCol} strokeWidth={4} opacity={0.5} />
          </svg>
        ) : null}
        {labels && n > 1 ? (
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 40, color: C.dim, fontFamily: MONO, marginTop: 8 }}><span>{labels[0]}</span><span>{labels[1]}</span></div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
