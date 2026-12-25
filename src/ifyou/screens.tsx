// Insert shots: phones, news, counters, papers and maps that fill the frame. No puppet stands in these, so nothing can hide a face;
// a portrait of a character has its own empty spot in the layout.
import type { FC, ReactNode } from "react";
import { HEAD, wrap, type Character, type Screen } from "../../shared/ifyou";
import { color, INK, noise, shade } from "./paint";
import { Item, ITEM_DEFS } from "./items";
import { Face } from "./puppet";

const o = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const };
const BOLD = "'Archivo Black','Noto Sans CJK SC',sans-serif", PLAIN = "'DM Sans','Noto Sans CJK SC',sans-serif";
const pop = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);
const Txt: FC<{ x: number; y: number; size: number; children: string; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean; max?: number }> = ({ x, y, size, children, fill = "#23222E", anchor = "start", bold, max }) =>
  <text x={x} y={y} textAnchor={anchor} fontFamily={bold ? BOLD : PLAIN} fontWeight={bold ? 400 : 600} fontSize={max ? Math.min(size, max / Math.max(1, children.length * (bold ? 0.66 : 0.54))) : size} fill={fill}>{children}</text>;
/** A character's portrait in a round badge. */
const Badge: FC<{ who?: Character; x: number; y: number; r: number; t: number }> = ({ who, x, y, r, t }) => (
  <g transform={`translate(${x} ${y})`}><circle r={r} fill={who ? shade(color(who.color, "#6FA8DC"), 0.35) : "#C9CCD6"} {...o} /><g transform={`scale(${(r * 0.74) / HEAD}) translate(0 4)`}><circle r={HEAD} fill="url(#ify-head)" stroke={INK} strokeWidth={2.8} /><Face emotion="neutral" turn={0} gaze={[0, 0]} t={t} seed={3} glasses={who?.extra?.includes("glasses")} />{who?.id === "you" && <path d="M-3 -52Q-14 -78 6 -82Q24 -82 19 -67Q13 -76 7 -70Q1 -64 8 -52Z" fill="#EE6A4C" stroke={INK} strokeWidth={2.4} />}</g></g>
);
const Hand: FC<{ x: number; y: number; flip?: boolean; c: string }> = ({ x, y, flip, c }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}><path d="M60 60L330 420" stroke={INK} strokeWidth={172} strokeLinecap="round" /><path d="M60 60L330 420" stroke={c} strokeWidth={162} strokeLinecap="round" /><circle cx={30} cy={24} r={92} fill="url(#ify-hand)" {...o} /><path d="M-6 -14Q-70 -40 -92 -10Q-96 22 -40 34Z" fill="#2A2147" {...o} /></g>
);
const count = (v: number) => Math.round(v).toLocaleString("en-US");

export const ScreenShot: FC<{ screen: Screen; people: Record<string, Character>; t: number; s: number; length: number; dark: boolean }> = ({ screen, people, t, s, length, dark }) => {
  const lines = screen.lines ?? [], who = screen.who ? people[screen.who] : undefined, you = people.you;
  const step = Math.min(0.9, Math.max(0.3, (length * 0.62) / Math.max(1, lines.length)));
  const shown = (i: number) => pop((s - 0.15 - i * step) / 0.26);
  const room = <><rect width={1920} height={1080} fill={dark ? "#1B2340" : "#B7C9CF"} /><path d="M0 760H1920V1080H0Z" fill={dark ? "#141A32" : "#9FB3BB"} /></>;
  let body: ReactNode = null;
  switch (screen.kind) {
    case "chat": {
      let y = 270;
      const rows = lines.map((l) => { const w = wrap(l.text, 21), at = y; y += w.length * 56 + 66; return { l, w, at }; });
      const over = Math.max(0, y - 960) * pop((s - (lines.length - 2) * step) / 0.4);
      body = <g>{room}
        <g transform="rotate(-2 960 540)"><rect x={600} y={-60} width={720} height={1230} rx={70} fill="#23222E" {...o} /><rect x={628} y={-30} width={664} height={1180} rx={46} fill={dark ? "#131A2C" : "#F4F6F9"} />
          <clipPath id="ify-chat"><rect x={628} y={176} width={664} height={960} /></clipPath>
          <g clipPath="url(#ify-chat)"><g transform={`translate(0 ${-over})`}>{rows.map(({ l, w, at }, i) => { const k = shown(i), you = l.from === "you", width = Math.max(...w.map((x) => x.length)) * 27 + 60, x = you ? 1262 - width : 658; return k > 0 && <g key={i} transform={`translate(${you ? x + width : x} ${at + 40}) scale(${k}) translate(${-(you ? x + width : x)} ${-at - 40})`}><rect x={x} y={at} width={width} height={w.length * 56 + 38} rx={34} fill={you ? "#2F7FD8" : dark ? "#2B3654" : "#DDE3EB"} />{w.map((line, n) => <Txt key={n} x={x + 30} y={at + 60 + n * 56} size={46} fill={you || dark ? "#fff" : "#23222E"}>{line}</Txt>)}</g>; })}</g></g>
          <rect x={628} y={-30} width={664} height={206} fill={dark ? "#1D2740" : "#fff"} /><path d="M628 176H1292" stroke={INK} strokeWidth={2} /><Badge who={who} x={740} y={90} r={48} t={t} /><Txt x={812} y={107} size={48} bold fill={dark ? "#fff" : INK} max={440}>{screen.title || who?.name || "Group chat"}</Txt></g>
        <Hand x={1330} y={900} c={color(you?.color, "#EE6A4C")} /></g>; break;
    }
    case "post": {
      const k = pop(s / 0.4), n = count((screen.value ?? 0) * Math.min(1, s / Math.max(0.6, length * 0.6)));
      body = <g>{room}<g transform={`translate(960 540) scale(${0.9 + 0.1 * k}) translate(-960 -540)`}><rect x={330} y={90} width={1260} height={900} rx={40} fill={dark ? "#1D2740" : "#fff"} {...o} /><rect x={370} y={130} width={1180} height={600} rx={20} fill={color(screen.color, "#6FA8DC")} {...o} />
        {screen.item && ITEM_DEFS[screen.item] ? <g transform={`translate(960 ${640}) scale(${Math.min(3.6, 420 / ITEM_DEFS[screen.item].h)})`}><Item name={screen.item} t={t} /></g> : <path d="M900 330L1050 430L900 530Z" fill="#fff" />}
        <path d="M370 700H1550" stroke="#fff" strokeWidth={12} opacity={0.5} /><path d={`M370 700h${1180 * Math.min(1, s / length)}`} stroke="#CF4037" strokeWidth={12} />
        <Badge who={who} x={430} y={860} r={54} t={t} /><Txt x={512} y={842} size={52} bold fill={dark ? "#fff" : INK} max={1000}>{screen.title || ""}</Txt>{screen.value !== undefined && <Txt x={512} y={912} size={44} fill="#8B909C">{`${n} ${screen.unit || "views"}`}</Txt>}</g></g>; break;
    }
    case "news": {
      const title = wrap(screen.title || "", 30).slice(0, 2);
      body = <g><rect width={1920} height={1080} fill="#1F4A6E" />{[...Array(12)].map((_, i) => <rect key={i} x={i * 170} y={420 - noise(i) * 260} width={150} height={700} fill="#2B6390" />)}
        <rect x={840} y={110} width={930} height={560} rx={12} fill={color(screen.color, "#77B05F")} stroke="#fff" strokeWidth={12} />{screen.item && ITEM_DEFS[screen.item] && <g transform={`translate(1305 610) scale(${Math.min(3.4, 400 / ITEM_DEFS[screen.item].h, 760 / ITEM_DEFS[screen.item].w)})`}><Item name={screen.item} t={t} /></g>}
        <path d="M250 760V560Q250 500 420 500T590 560V760Z" fill="#B3423A" {...o} /><path d="M390 500h60v260h-60Z" fill="#F4F1EA" {...o} /><g transform="translate(420 390) scale(2.1)"><circle r={HEAD} fill="url(#ify-head)" stroke={INK} strokeWidth={2.8} /><Face emotion="neutral" turn={0.12} gaze={[0.2, 0]} t={t} seed={5} open={Math.max(0, Math.sin(t * 13)) * 0.7} /><path d="M-52 -18Q-48 -58 0 -59Q48 -58 52 -18Q22 -40 0 -36Q-24 -40 -52 -18Z" fill="#8A4F2B" stroke={INK} strokeWidth={2.4} /></g>
        <path d="M0 740H1920V1080H0Z" fill="#12304A" {...o} /><path d={`M${-1400 + 1400 * pop(s / 0.4)} 770h1800v${title.length > 1 ? 200 : 130}h-1800Z`} fill="#fff" /><path d="M0 770h26v200h-26Z" fill="#CF4037" />{title.map((l, i) => <Txt key={i} x={70} y={862 + i * 86} size={78} bold max={1640}>{l}</Txt>)}
        <rect x={60} y={60} width={210} height={74} rx={8} fill="#CF4037" /><Txt x={165} y={114} size={46} bold anchor="middle" fill="#fff">LIVE</Txt></g>; break;
    }
    case "counter": {
      const from = screen.start ?? 0, to = screen.value ?? 0, k = Math.min(1, Math.max(0, (s - 0.2) / Math.max(0.5, length * 0.55))), v = from + (to - from) * (1 - (1 - k) ** 3), done = k >= 1 ? pop((s - 0.2 - length * 0.55) / 0.25) : 0;
      const c = color(screen.color, "#EE6A4C");
      body = <g><rect width={1920} height={1080} fill={dark ? "#1B2340" : "#F1EBDD"} />{[...Array(9)].map((_, i) => <path key={i} d={`M0 ${120 * (i + 1)}H1920`} stroke={dark ? "#26315A" : "#E0D7C3"} strokeWidth={4} />)}
        {screen.title && <Txt x={960} y={270} size={72} bold anchor="middle" fill={dark ? "#C9D6F2" : "#5B6070"} max={1600}>{screen.title}</Txt>}<g transform={`translate(960 640) scale(${1 + 0.07 * Math.sin(Math.PI * done)})`}><Txt x={0} y={0} size={320} bold anchor="middle" fill={c} max={1700}>{count(v)}</Txt></g>
        {screen.unit && <Txt x={960} y={790} size={96} bold anchor="middle" fill={dark ? "#fff" : INK} max={1600}>{screen.unit}</Txt>}<rect x={460} y={880} width={1000} height={34} rx={17} fill={dark ? "#26315A" : "#E0D7C3"} /><rect x={460} y={880} width={Math.max(34, 1000 * k)} height={34} rx={17} fill={c} /></g>; break;
    }
    case "bars": {
      const bars = screen.bars ?? [], top = Math.max(1, ...bars.map((b) => b.value)), w = Math.min(330, 1300 / Math.max(1, bars.length));
      body = <g><rect width={1920} height={1080} fill={dark ? "#1B2340" : "#F1EBDD"} />{screen.title && <Txt x={960} y={160} size={76} bold anchor="middle" fill={dark ? "#fff" : INK} max={1660}>{screen.title}</Txt>}<path d="M240 900H1680" stroke={dark ? "#C9D6F2" : INK} strokeWidth={8} strokeLinecap="round" />
        {bars.map((b, i) => { const k = pop((s - 0.2 - i * step * 0.8) / 0.5), h = Math.max(14, (b.value / top) * 560) * k, x = 960 + (i - (bars.length - 1) / 2) * (w + 70); return <g key={i}><rect x={x - w / 2} y={896 - h} width={w} height={h} rx={10} fill={["#4E86B8", "#EE6A4C", "#2A9D8F", "#EDBE2E"][i % 4]} {...o} />{k > 0.6 && <Txt x={x} y={870 - h} size={72} bold anchor="middle" fill={dark ? "#fff" : INK} max={w + 60}>{count(b.value) + (screen.unit ? " " + screen.unit : "")}</Txt>}<Txt x={x} y={970} size={50} anchor="middle" fill={dark ? "#C9D6F2" : "#5B6070"} max={w + 60}>{b.label}</Txt></g>; })}</g>; break;
    }
    case "paper": case "list": {
      const list = screen.kind === "list", gap = Math.min(118, 640 / Math.max(1, lines.length));
      body = <g><rect width={1920} height={1080} fill="#B98D5E" />{[...Array(8)].map((_, i) => <path key={i} d={`M0 ${70 + i * 140}H1920`} stroke="#A57B4E" strokeWidth={5} />)}
        <g transform={`translate(0 ${(1 - pop(s / 0.35)) * 700}) rotate(${list ? 1.5 : -2} 960 540)`}><path d="M520 40H1400V1170H520Z" fill="#1C1826" opacity={0.18} transform="translate(18 20)" /><rect x={520} y={40} width={880} height={1130} fill="#FBF8F0" {...o} />{list && [...Array(9)].map((_, i) => <path key={i} d={`M520 ${290 + i * 100}H1400`} stroke="#BFD3E8" strokeWidth={4} />)}{list && <path d="M630 40V1170" stroke="#E58F8F" strokeWidth={4} />}
          <Txt x={list ? 660 : 590} y={160} size={72} bold max={screen.stamp ? 480 : 700}>{screen.title || ""}</Txt>
          {lines.map((l, i) => { const k = shown(i), y = 280 + i * gap; return <g key={i} opacity={Math.min(1, k)}><Txt x={list ? 660 : 590} y={y} size={50} max={620}>{l.text}</Txt>{l.mark && k > 0 && <path d={l.mark === "tick" ? "M0 22L22 46L66 -16" : "M4 -12L56 42M56 -12L4 42"} transform={`translate(1290 ${y - 34}) scale(${k})`} fill="none" stroke={l.mark === "tick" ? "#2F8F5B" : "#CF4037"} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />}</g>; })}
          {screen.stamp && (() => { const k = pop((s - 0.3 - lines.length * step) / 0.22); return k > 0 && <g transform={`translate(1235 150) rotate(-9) scale(${2 - k})`} opacity={Math.min(1, k)}><Txt x={0} y={26} size={120} bold anchor="middle" fill="#CF4037" max={300}>{screen.stamp}</Txt></g>; })()}</g>
        </g>; break;
    }
    case "map": {
      const spots = [[620, 420], [1180, 360], [900, 640], [1400, 700], [460, 720], [1040, 830], [760, 250], [1540, 420]];
      body = <g><rect width={1920} height={1080} fill="#8DB98A" /><path d="M0 700Q400 560 700 760T1300 640T1920 760" fill="none" stroke="#7FC0DE" strokeWidth={90} />{[...Array(5)].map((_, i) => <path key={i} d={`M${180 + i * 390} 0V1080M0 ${120 + i * 220}H1920`} stroke="#F4F1EA" strokeWidth={22} />)}{[...Array(46)].map((_, i) => <rect key={i} x={noise(i) * 1840} y={noise(i, 1) * 1020} width={62} height={48} fill={["#D9B98A", "#B9604A", "#EADFC8", "#A9BFD6"][i % 4]} {...o} strokeWidth={2.4} />)}
        <rect x={0} y={0} width={1920} height={150} fill="#F7F4EC" {...o} /><Txt x={960} y={106} size={80} bold anchor="middle" max={1700}>{screen.title || ""}</Txt>
        {lines.slice(0, 8).map((l, i) => { const k = shown(i), [x, y] = spots[i], w = Math.min(520, l.text.length * 25 + 50); return k > 0 && <g key={i} transform={`translate(${x} ${y - (1 - Math.min(1, k)) * 200})`}><path d="M0 0Q-46 -60 -46 -92A46 46 0 1 1 46 -92Q46 -60 0 0Z" fill="#CF4037" {...o} /><circle cy={-92} r={17} fill="#fff" />{l.text && <g><rect x={-w / 2} y={14} width={w} height={64} rx={10} fill="#fff" {...o} strokeWidth={3} /><Txt x={0} y={60} size={42} anchor="middle" max={w - 24}>{l.text}</Txt></g>}</g>; })}</g>; break;
    }
    case "calendar": {
      const from = screen.start ?? 1, to = screen.value ?? from, k = Math.min(1, Math.max(0, (s - 0.2) / Math.max(0.4, length * 0.6))), day = Math.round(from + (to - from) * k), flip = to === from ? 0 : (k * Math.abs(to - from)) % 1;
      body = <g><rect width={1920} height={1080} fill={dark ? "#1B2340" : "#C8D8D4"} /><rect x={510} y={130} width={900} height={860} rx={30} fill="#fff" {...o} /><path d="M510 340V160Q510 130 540 130H1380Q1410 130 1410 160V340Z" fill="#CF4037" {...o} />{[680, 1240].map((x) => <rect key={x} x={x} y={80} width={34} height={110} rx={17} fill="#8B909C" {...o} />)}<Txt x={960} y={286} size={110} bold anchor="middle" fill="#fff" max={760}>{screen.title || "DAY"}</Txt><g opacity={1 - (k < 1 && k > 0 ? 0.35 * flip : 0)}><Txt x={960} y={800} size={420} bold anchor="middle" max={820}>{String(day)}</Txt></g>{screen.unit && <Txt x={960} y={930} size={64} anchor="middle" fill="#5B6070" max={800}>{screen.unit}</Txt>}</g>; break;
    }
    case "closeup": {
      const d = ITEM_DEFS[screen.item || "star"], z = Math.min(780 / d.h, 1300 / d.w) * (0.92 + 0.08 * pop(s / 0.4)) * (1 + 0.03 * (s / length)), c = color(screen.color, dark ? "#22305A" : "#3E8C99");
      body = <g><rect width={1920} height={1080} fill={shade(c, -0.25)} />{[860, 640, 430].map((r, i) => <circle key={r} cx={960} cy={540} r={r + Math.sin(t * 1.4 + i) * 10} fill={c} opacity={0.35 + i * 0.15} />)}<ellipse cx={960} cy={940} rx={Math.min(760, d.w * z * 0.6)} ry={34} fill="#1C1826" opacity={0.25} /><g transform={`translate(960 940) scale(${z})`}><Item name={screen.item || "star"} t={t} text={screen.title} /></g></g>; break;
    }
  }
  return <>{body}</>;
};
