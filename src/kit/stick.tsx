/**
 * Стикманы: живые персонажи. С картинки персонажа (папка characters/, зелёный фон) студия берёт только
 * голову и костюм — тело рисуется линиями здесь, поэтому персонаж может принять любую позу, ходить, прыгать,
 * махать, показывать, держать предмет. Пока стоит — «дышит» и чуть покачивается, совсем неподвижным не бывает.
 *
 *   <Stickman who="modern" x={W * 0.4} y={H * 0.85} h={520} at={0} pose="stand"
 *     moves={[{ t: cue(s0, "look"), pose: "point" }, { t: cue(s0, "fire"), pose: "shrug" }]}
 *     walk={[{ t: 3, to: [W * 0.7, H * 0.85] }]} />
 *
 * x, y — точка на земле между ступнями; h — рост (макушка → земля), px кадра. Лёжа (lie, sleep): x — середина тела, y — линия, на которой лежит.
 * Позы (POSES): stand, tpose, wave, point, pointLeft, cheer, shrug, think, hips, facepalm, scared, hold, carry,
 * crouch, sit, lie, sleep, run, jump. Переход между позами — 0.35 с с лёгким перехлёстом, как в мультфильме.
 */
import React from "react";
import { Easing, Img, continueRender, delayRender, getInputProps, random } from "remotion";
import { useClock, useUnits, useTheme, registerCharacter, type Box, useCharacters } from "./index";
import { StickFace, blinkAt, talkAt, type Emotion, type FaceRig } from "./stickface";
export { EMOTIONS, type Emotion } from "./stickface";
import { Bugs, Idea, Mark, Shiver, Steam, Stink, Sweat, Zzz } from "./fx";
import { Bubble, type Say } from "./bubble";
export type { Say } from "./bubble";
import { sfx } from "./sfx";
import {
  actionPose, add, autoPose, clamp, dirv, f1, faceAt, gesturePose, handlingPose, limbPath, poseAt, rad, stickRoute, walkPose,
  type Hand, type Limb, type Look, type Move, type Pose, type Seg, type V, type Walk,
} from "./stickpose";
import { heldItem, looseItems } from "./stickitems";
// позы, движения и типы живут в stickpose.ts — снаружи их по-прежнему берут отсюда
export { POSES, type Limb, type Look, type Move, type Pose, type Walk } from "./stickpose";

/** Эффект на персонаже: появляется у головы (пот, пар, «?»…) или у тела (дрожь) и следует за ним. */
export type CharFx = { kind: "sweat" | "zzz" | "steam" | "shiver" | "?" | "!" | "?!" | "idea" | "stink" | "bugs"; at?: number; until?: number };

const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");

// ───────────────────────── РИГ ─────────────────────────
type Part = { file: string; w: number; h: number; ax: number; ay: number };
export type Rig = {
  unit: number; stroke: number; ink: string; skin: string;
  head: Part; costume: Part | null;
  neck: number; shoulder: number; hip: number; ground: number; arm: number; leg: number;
  hand: [number, number]; foot: [number, number];
  face?: FaceRig | null; // глаза, брови, рот (рисует код; на картинке головы стёрты)
  sleeve?: [boolean, boolean]; // плечо (левое, правое на экране) под костюмом — рука выходит из-под него, как из рукава
};
const RIGS = new Map<string, Rig | null>();
/** Риг персонажа с сервера (нарезка scripts/character.py); рендер ждёт загрузки. */
const useRig = (who: string): Rig | null => {
  const key = who.toLowerCase();
  const [, bump] = React.useState(0);
  const [handle] = React.useState(() => (RIGS.has(key) ? null : delayRender(`Персонаж ${who}`)));
  React.useEffect(() => {
    if (RIGS.has(key)) { if (handle != null) continueRender(handle); return; }
    let alive = true;
    fetch(`${serverUrl()}/character/${encodeURIComponent(key)}/rig.json`)
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((v) => { RIGS.set(key, v); if (alive) bump((x) => x + 1); if (handle != null) continueRender(handle); });
    return () => { alive = false; };
  }, [key, handle]);
  return RIGS.get(key) ?? null;
};
const partUrl = (who: string, file: string) => `${serverUrl()}/character/${encodeURIComponent(who.toLowerCase())}/${file}`;

// ───────────────────────── РИСОВАНИЕ ─────────────────────────
/** Ладонь-варежка (по направлению предплечья), кулак с пальцем или раскрытая. */
const HandShape: React.FC<{ at: V; angle: number; w: number; h: number; ink: string; kind: Hand; mirror: boolean }> = ({ at, angle, w, h, ink, kind, mirror }) => {
  const rotDeg = -angle; // ось ладони — вдоль предплечья (0° предплечья = вниз)
  const sx = mirror ? -1 : 1;
  return (
    <g transform={`translate(${at[0]} ${at[1]}) rotate(${rotDeg}) scale(${sx} 1)`}>
      {kind === "point" ? (
        <>
          <ellipse cx={0} cy={h * 0.25} rx={h * 0.42} ry={h * 0.4} fill={ink} />
          <rect x={-w * 0.07} y={h * 0.3} width={w * 0.14} height={h * 0.85} rx={w * 0.07} fill={ink} />
        </>
      ) : kind === "open" ? (
        <>
          <ellipse cx={0} cy={h * 0.35} rx={h * 0.45} ry={h * 0.5} fill={ink} />
          {[-0.32, -0.11, 0.11, 0.32].map((k, i) => (
            <rect key={i} x={k * h - h * 0.07} y={h * 0.55} width={h * 0.14} height={h * 0.45} rx={h * 0.07} fill={ink} />
          ))}
          <ellipse cx={-h * 0.48} cy={h * 0.28} rx={h * 0.12} ry={h * 0.25} fill={ink} transform={`rotate(35 ${-h * 0.48} ${h * 0.28})`} />
        </>
      ) : (
        <>
          <ellipse cx={0} cy={h * 0.42} rx={h * 0.36} ry={h * 0.46} fill={ink} />
          <ellipse cx={h * 0.32} cy={h * 0.22} rx={h * 0.13} ry={h * 0.24} fill={ink} transform={`rotate(-35 ${h * 0.32} ${h * 0.22})`} />
        </>
      )}
    </g>
  );
};

export type StickmanProps = {
  who: string;
  x: number; y: number; h?: number;
  at?: number; until?: number;
  pose?: string | Pose;
  moves?: Move[];
  walk?: Walk[];
  facing?: "front" | "left" | "right"; // куда смотрят ступни, пока стоит (при ходьбе — по направлению)
  emotion?: Emotion; // эмоция с самого начала (дальше — в moves)
  look?: Look; // куда смотрят глаза
  talk?: (Seg | [number, number])[]; // когда говорит: фразы озвучки (рот по словам) или отрезки [от, до]
  fx?: CharFx[]; // эффекты на персонаже: пот, zzz, пар, дрожь, «?» «!», лампочка-идея, вонь, мошкара
  cover?: boolean | string; // укрыт одеялом (в кровати): true или цвет одеяла; видна только голова
  shadow?: boolean; // тень на земле (по умолчанию есть)
  holdR?: React.ReactNode | string; holdL?: React.ReactNode | string; // предмет в руке: имя клипарта ("spear") или свой элемент
  holdSize?: number; holdRot?: number; // размер предмета (по умолчанию 40% роста) и наклон
  holdUntil?: number; // с этого момента рука пуста (предмет брошен — дальше летит <Clip fly=…>)
  enter?: "left" | "right"; // входит в кадр с этой стороны в момент at и доходит до x
  exit?: { t: number; to: "left" | "right"; run?: boolean }; // в момент t уходит (убегает) за край кадра
  appear?: "pop" | "draw"; // появление: pop — выскакивает (по умолчанию), draw — прорисовывается пером: туловище, ноги, руки, голова проявляется
  auto?: boolean; // «живость» в паузах: оглядывается, переминается, кивает (по умолчанию да)
  // работа с предметом (правая рука; item — имя клипарта, по умолчанию holdR; at — точка на земле, по умолчанию у ног):
  pickup?: { t: number; item?: string; at?: [number, number] }; // до t предмет лежит на земле, в t — наклон и он в руке
  putdown?: { t: number; item?: string; at?: [number, number] }; // в t кладёт предмет из руки на землю, он там остаётся
  toss?: { t: number; to: [number, number]; item?: string; vanish?: boolean }; // в t бросает предмет по дуге в точку to (в костёр — vanish: исчезает)
  // взаимодействие с другим персонажем сцены (to / lookAt — его id, а без id — его who):
  id?: string; // имя этого персонажа в сцене (нужно, если одинаковых who несколько)
  lookAt?: string; // всё время смотрит на этого персонажа (глаза и ступни к нему)
  give?: { t: number; to: string; item?: string }; // в t протягивает предмет из правой руки — он переходит в руку другого
  push?: { t: number; to: string }; // в t толкает другого — тот отшатывается и отъезжает назад
  // пузыри комикса над головой: реплика (speech), крик (shout), мысль (think: текст или картинка clip)
  say?: Say[];
  z?: number;
};

/** Прямоугольник, который персонаж занимает в кадре в момент tt (null — его нет). Стоя: от ступней до макушки. */
export const stickBox = (p: StickmanProps, tt: number, W: number): Box | null => {
  const at = p.at ?? 0, h = p.h ?? 480;
  if (tt < at - 0.01 || (p.until != null && tt > p.until + 0.4)) return null;
  const { wx, wy } = stickRoute(p, W)(tt);
  const seq = [{ t: at, pose: p.pose ?? "stand" }, ...(p.moves ?? []).filter((m) => m.pose != null)].sort((a, b) => a.t - b.t);
  const pose = [...seq].reverse().find((m) => m.t <= tt)?.pose ?? "stand";
  const lying = typeof pose === "string" ? ["lie", "sleep", "dead", "fall"].includes(pose) : Math.abs(pose?.rot ?? 0) > 45;
  if (lying) return { x0: wx - h * 0.62, x1: wx + h * 0.62, y0: wy - h * 0.42, y1: wy };
  return { x0: wx - h * 0.27, x1: wx + h * 0.27, y0: wy - h * 1.04, y1: wy };
};

export const Stickman: React.FC<StickmanProps> = ({
  who, x, y, h = 480, at = 0, until, pose = "stand", moves = [], walk = [], facing = "front", emotion = "neutral", look, talk = [], fx = [],
  holdR, holdL, holdSize, holdRot = 0, holdUntil, cover, shadow = true, enter, exit, auto = true, pickup, putdown, toss,
  id, lookAt, give, push, say = [], z, appear = "pop",
}) => {
  const clk = useClock();
  const th = useTheme();
  const { t } = clk;
  const { W: frameW, H: frameH } = useUnits();
  const rig = useRig(who);
  const others = useCharacters();
  if (!rig || t < at - 0.01 || (until != null && t > until + 0.4)) return null;

  const s = h / (rig.head.ay + rig.ground);
  const sw = rig.stroke * s;
  const seed = [...who].reduce((a, c) => a + c.charCodeAt(0), 0) % 97;

  // поза, лицо и взгляд (этапы движения — stickpose.ts)
  const { all, seq, cur: pose0, curName, curStart } = poseAt(moves, at, pose, t);
  let cur = pose0;
  const face = faceAt({ t, at, all, curName, emotion, baseSmile: rig.face?.mouth.curve ?? 0, fx, look });
  const { emo, blinkExtra } = face;
  let lookV = face.lookV;

  // ходьба: от точки к точке, скорость ~ 0.7 роста в секунду (бег — 1.8, крадётся — 0.35); шаг длинный и спокойный
  // enter — входит из-за края кадра; exit — уходит за край
  const walkAt = stickRoute({ x, y, h, at, walk, enter, exit }, frameW);
  const W0 = walkAt(t);
  let px = W0.wx, py = W0.wy;
  const walking = W0.on, run = W0.rn, sneak = W0.sn, phase = W0.ph;
  // стоит лицом туда, куда шёл последним (если не задано facing)
  let dir = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  if (walking) dir = W0.d;
  // другие персонажи сцены: где они в любой момент
  const myId = id ?? who;
  const peer = (oid: string, tt: number) => {
    const e = others.find((o) => { const op = o.props as StickmanProps; return (op.id ?? op.who) === oid && oid !== myId; });
    if (!e) return null;
    const op = e.props as StickmanProps, r = stickRoute(op, frameW)(tt);
    return { x: r.wx, y: r.wy, h: op.h ?? 480, props: op };
  };
  if (lookAt) {
    const o = peer(lookAt, t);
    if (o) {
      const side = o.x >= px ? 1 : -1;
      if (look == null && !all.some((mm) => mm.look != null && mm.t <= t)) lookV = [side * 0.9, 0];
      if (!walking) dir = side;
    }
  }
  // меня толкнули: отшатнулся и отъехал назад
  let shove = 0, shoveLean = 0;
  for (const e of others) {
    const op = e.props as StickmanProps;
    if (!op.push || op.push.to !== myId || (op.id ?? op.who) === myId || t < op.push.t) continue;
    const pr = stickRoute(op, frameW)(op.push.t), side = px >= pr.wx ? 1 : -1, u = clamp((t - op.push.t - 0.05) / 0.35, 0, 1);
    shove += side * h * 0.22 * Easing.out(Easing.cubic)(u);
    shoveLean += side * 16 * Math.sin(Math.min(1, (t - op.push.t) / 0.7) * Math.PI) * (u > 0 ? 1 : 0);
  }
  px += shove;
  // звуки: шаг — когда нога опускается (каждые пол-оборота фазы); значки над головой
  if (walking) {
    const p0 = walkAt(t - 1 / clk.fps).ph;
    if (p0 >= 0 && Math.floor(phase * 2) > Math.floor(p0 * 2)) sfx(clk, `step${(Math.floor(phase * 2) % 3) + 1}`, t, run ? 0.5 : sneak ? 0.15 : 0.35);
  }
  for (const e of fx) {
    const kind = String(e.kind);
    const snd = kind === "!" ? "ding" : kind === "?" || kind === "?!" ? "huh" : kind === "idea" ? "idea" : "";
    if (snd) sfx(clk, snd, e.at ?? at, 0.8);
  }
  if (walking) {
    cur = walkPose(cur, phase, dir, run);
    // крадётся: присел, корпус вперёд, руки перед собой, шаг мелкий
    if (sneak) cur = { ...cur, legL: [cur.legL[0] * 0.8 - 18, cur.legL[1] + 45], legR: [cur.legR[0] * 0.8 + 18, cur.legR[1] - 45], armL: [dir * 25, dir * 115], armR: [dir * 40, dir * 105], lean: dir * 7, handL: "mitt", handR: "mitt" };
    lookV = [dir * 0.8, sneak ? 0.2 : 0]; // идёт — смотрит по ходу
  }
  const blink = Math.max(blinkAt(t, seed), blinkExtra);
  const talkOpen0 = talk.length ? talkAt(t, talk) : 0;

  // «живость» и действия во времени: ест, пьёт, копает, хлопает, мёрзнет, добывает огонь, падает…
  const lt = t - curStart;
  const act = actionPose(cur, { clk, seed, walking, curName, curStart, lt, dir });
  cur = act.cur;
  const { chew, bites } = act;
  let jitDeg = act.jitDeg, jitX = 0;
  // жесты во время речи; рука с предметом не жестикулирует
  const busyR = !!holdR && (holdUntil == null || t < holdUntil) || curName === "point" || curName === "hold";
  const busyL = !!holdL && (holdUntil == null || t < holdUntil) || curName === "pointLeft";
  cur = gesturePose(cur, { t, talk, walking, curName, busyR, busyL });
  // работа с предметом и с соседом: поднять, положить, передать, принять, толкнуть, бросить
  const faceD = facing === "left" ? -1 : 1;
  const groundAt = (op: { t: number; at?: [number, number] }): [number, number] => {
    if (op.at) return op.at;
    const w = walkAt(op.t);
    return [w.wx + faceD * h * 0.2, w.wy];
  };
  const recv = others.map((e) => e.props as StickmanProps).filter((op) => op.give && op.give.to === myId && (op.id ?? op.who) !== myId)
    .map((op) => ({ t: op.give!.t, item: op.give!.item ?? (typeof op.holdR === "string" ? op.holdR : undefined), from: op.id ?? op.who }))[0];
  ({ cur, dir } = handlingPose(cur, dir, { clk, px, walking, shoveLean, pickup, putdown, toss, give, push, recv, groundAt, peer }));
  // «живость» в паузах: оглядывается, переминается, наклоняет голову
  const lastChange = Math.max(curStart, ...all.filter((m) => m.t <= t).map((m) => m.t), at);
  ({ cur, lookV } = autoPose(cur, lookV, { t, auto, walking, curName, lastChange, talking: talk.length > 0, who, seed }));
  const typing = say.some((b) => b.kind !== "think" && t >= b.t + 0.12 && t <= b.t + 0.12 + (b.text?.length ?? 0) / 20);
  const talkOpen = Math.max(talkOpen0, chew, typing ? Math.abs(Math.sin(t * 17)) * 0.75 : 0);
  // дрожь (fx "shiver"): мелкая тряска всего тела, как в мультфильмах
  const shivering = fx.some((e) => e.kind === "shiver" && t >= (e.at ?? at) && (e.until == null || t <= e.until));
  if (shivering) {
    jitDeg += Math.sin(t * 95) * 1.2;
    jitX += Math.sin(t * 101) * h * 0.005;
  }

  // скелет в локальных координатах (0,0 — земля под ногами, y вниз)
  const torso = (rig.hip - rig.neck) * s, legLen = rig.leg * s, armLen = rig.arm * s;
  const legSpread = sw * 0.5;
  const tmpHip: V = [0, 0];
  const lL = limbPath(add(tmpHip, [-legSpread, 0]), cur.legL[0], cur.legL[1], legLen);
  const lR = limbPath(add(tmpHip, [legSpread, 0]), cur.legR[0], cur.legR[1], legLen);
  const fh = rig.foot[1] * s, fw = rig.foot[0] * s;
  const lowest = Math.max(lL.end[1], lR.end[1]);
  const lift = (cur.lift ?? 0) * h;
  const hip: V = [0, -lowest - fh * 0.45 - lift];
  const off = (v: V): V => [v[0], v[1] + hip[1]];
  const legL = limbPath(off([-legSpread, 0]), cur.legL[0], cur.legL[1], legLen);
  const legR = limbPath(off([legSpread, 0]), cur.legR[0], cur.legR[1], legLen);
  const neck = add(hip, dirv(180 + cur.lean), torso);
  const shoulder = add(neck, dirv(cur.lean), rig.shoulder * s);
  // голова: руки обходят её (у большеголовых персонажей поднятая рука иначе ложится на лицо)
  const hc = add(neck, dirv(180 + cur.lean + cur.head), (rig.head.ay - rig.head.h * 0.5) * s);
  const hrx = rig.head.w * s * 0.5, hry = rig.head.h * s * 0.5;
  const inHead = (p: V) => ((p[0] - hc[0]) / hrx) ** 2 + ((p[1] - hc[1]) / hry) ** 2 < 1;
  const reach = (limb: Limb, side: -1 | 1) => {
    let [a, b] = limb;
    for (let i = 0; i < 12 && !cur.touch; i++) {
      const lp = limbPath(shoulder, a, b, armLen);
      const mid = add(shoulder, dirv(a), armLen / 2);
      if (!inHead(lp.end) && !inHead(mid)) break;
      a += Math.sign(side * 90 - a) * 6; // плечо — к горизонтали наружу
      b -= Math.sign(b) * Math.min(Math.abs(b), 5); // локоть — распрямляется
    }
    return limbPath(shoulder, a, b, armLen);
  };
  const armL = reach(cur.armL, -1);
  const armR = reach(cur.armR, 1);
  const hw = rig.hand[0] * s, hh = Math.max(rig.hand[0], rig.hand[1]) * s * 0.8;
  const handsUp = Math.min(armL.end[1], armR.end[1]) < neck[1] + rig.shoulder * s * 0.5;

  // ступни смотрят наружу (анфас) или по ходу
  const footDir = (side: -1 | 1) => (dir === 0 ? side : dir);
  const foot = (end: V, side: -1 | 1) => (
    <ellipse cx={end[0] + footDir(side) * fw * 0.22} cy={end[1] + fh * 0.1} rx={fw * 0.5} ry={fh * 0.5} fill={rig.ink} />
  );

  // появление: «выскакивает»; уход — сжимается
  const kin = clamp((t - at) / 0.35, 0, 1), kout = until != null ? clamp((t - until) / 0.3, 0, 1) : 0;
  const draw = appear === "draw";
  const pop = (draw ? 1 : Easing.out(Easing.back(2))(kin)) * (1 - Easing.in(Easing.cubic)(kout));
  const rot = cur.rot ?? 0;
  // лёжа: тело поворачивается вокруг таза; x — середина лежащего тела, y — линия, на которой оно лежит (земля, кровать)
  let offX = 0, offY = 0;
  if (Math.abs(rot) > 1) {
    const kr = Math.min(1, Math.abs(rot) / 90), r0 = rad(rot);
    const R = (p: V): V => [p[0] * Math.cos(r0) - (p[1] - hip[1]) * Math.sin(r0), hip[1] + p[0] * Math.sin(r0) + (p[1] - hip[1]) * Math.cos(r0)];
    const hcR = R(hc), ftR = R([0, -fh * 0.5]), nkR = R(neck), hpR = R(hip);
    offX = -((hcR[0] + ftR[0]) / 2) * kr;
    // поверхность — под туловищем: тело лежит, голова наполовину на подушке/земле
    offY = -(Math.max(nkR[1], hpR[1]) + sw * 0.7 + (cover ? hrx * 0.25 : 0)) * kr;
    // лежащий не уходит под субтитры: линия, на которой он лежит, — не ниже 78% кадра
    const maxY = frameH * 0.78;
    if (py > maxY) offY -= (py - maxY) * kr;
  }

  {
    const r0 = rad(rot), o: V = [0, hip[1]];
    const F = (p: V): V => { const dx = (p[0] - o[0]) * pop, dy = (p[1] - o[1]) * pop; return [px + offX + dx * Math.cos(r0) - dy * Math.sin(r0), py + offY + o[1] + dx * Math.sin(r0) + dy * Math.cos(r0)]; };
    const c = F(hc), m = frameH * 0.02, rr = Math.max(hrx, hry) * pop;
    if (!walking && pop > 0.9) {
      if (c[1] - rr < m) offY += m - (c[1] - rr);
      if (c[0] - rr < m) offX += m - (c[0] - rr);
      else if (c[0] + rr > frameW - m) offX -= c[0] + rr - (frameW - m);
    }
  }

  const line = { stroke: rig.ink, strokeWidth: sw, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  // «кипящий» контур: точки линий 8 раз в секунду чуть сдвигаются (сдвиг — от самой точки: суставы не расходятся);
  // random с ключом — кадр в кадр одинаково при каждом рендере
  const amp = (th.boil ?? 0) * sw * 0.16, bt = Math.floor(t * 8);
  const jig = (k: string) => (random(`boil-${seed}-${bt}-${k}`) - 0.5) * 2 * amp;
  const bp = (x: number, y: number): V => {
    if (!amp) return [x, y];
    const k = `${Math.round(x / 3)},${Math.round(y / 3)}`;
    return [x + jig(k + "x"), y + jig(k + "y")];
  };
  const boil = (d: string) => amp ? d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a, b) => { const q = bp(+a, +b); return `${f1(q[0])} ${f1(q[1])}`; }) : d;
  const jigDeg = amp ? (random(`boilr-${seed}-${bt}`) - 0.5) * 1.1 : 0; // голова и костюм чуть покачиваются в такт
  // прорисовка пером: доля линии от и до (с момента at); 1 — линия целиком
  const dk = (a: number, b: number) => (draw ? clamp((t - at - a) / (b - a), 0, 1) : 1);
  const pen = (k: number) => (k >= 1 ? {} : { pathLength: 1, strokeDasharray: "1 1", strokeDashoffset: 1 - k, opacity: k > 0 ? 1 : 0 });
  const kHead = dk(0, 0.4), kBody = dk(0.1, 0.3), kLegs = dk(0.25, 0.5), kArms = dk(0.35, 0.62), kRest = dk(0.45, 0.6); // голова → туловище от шеи → ноги → руки
  const headDeg = cur.lean + cur.head;
  const img = (part: Part, at2: V, deg: number) => (
    <Img
      src={partUrl(who, part.file)}
      style={{
        position: "absolute", left: 0, top: 0, width: part.w * s, height: part.h * s, maxWidth: "none",
        transformOrigin: `${part.ax * s}px ${part.ay * s}px`,
        transform: `translate(${at2[0] - part.ax * s}px, ${at2[1] - part.ay * s}px) rotate(${deg}deg)`,
      }}
    />
  );
  const hold = (node: React.ReactNode | string, end: V, angle: number, side: -1 | 1) =>
    heldItem(node, end, angle, side, { h, holdSize, holdRot, curName, bites, lean: cur.lean, armLEnd: armL.end, armREnd: armR.end });
  const svg = (children: React.ReactNode) => (
    <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>{children}</svg>
  );
  // рука из рукава: плечо до локтя — под костюмом, предплечье и ладонь — поверх
  const [slL, slR] = rig.costume ? rig.sleeve ?? [false, false] : [false, false];
  const underSleeve = (slL || slR) && svg(
    <>
      {slL && <path d={boil(armL.d1)} {...line} {...pen(kArms)} />}
      {slR && <path d={boil(armR.d1)} {...line} {...pen(kArms)} />}
    </>,
  );
  const arms = svg(
    <>
      <path d={boil(slL ? armL.d2 : armL.d)} {...line} {...pen(kArms)} />
      <path d={boil(slR ? armR.d2 : armR.d)} {...line} {...pen(kArms)} />
      <g opacity={kRest}>
        <HandShape at={bp(...armL.end)} angle={armL.endAngle} w={hw} h={hh} ink={rig.ink} kind={cur.handL ?? "mitt"} mirror />
        <HandShape at={bp(...armR.end)} angle={armR.endAngle} w={hw} h={hh} ink={rig.ink} kind={cur.handR ?? "mitt"} mirror={false} />
      </g>
    </>,
  );

  const coverColor = typeof cover === "string" ? cover : "#5B9BD5";
  const blanket = cover && (() => {
    const top = neck[1] + rig.shoulder * s * 0.4, bot = Math.max(legL.end[1], legR.end[1]) + fh * 0.6, w = Math.max(hrx * 1.25, legLen * 0.35);
    return svg(
      <>
        <rect x={-w / 2} y={top} width={w} height={bot - top} rx={w * 0.22} fill={coverColor} stroke={rig.ink} strokeWidth={sw * 0.9} />
        <rect x={-w / 2} y={top} width={w} height={(bot - top) * 0.13} rx={w * 0.1} fill="#FFFFFF" stroke={rig.ink} strokeWidth={sw * 0.8} />
        <path d={`M${f1(-w * 0.3)} ${f1(top + (bot - top) * 0.4)} Q0 ${f1(top + (bot - top) * 0.45)} ${f1(w * 0.3)} ${f1(top + (bot - top) * 0.42)}`} stroke={rig.ink} strokeWidth={sw * 0.5} fill="none" strokeLinecap="round" opacity={0.6} />
      </>,
    );
  })();

  // эффекты: точки головы и тела в координатах кадра (с учётом поворота лёжа и «выскакивания»)
  // правая рука: предмет из holdR / pickup; после putdown или toss рука пуста
  let rItem: React.ReactNode | string | undefined = pickup?.item ?? putdown?.item ?? toss?.item ?? give?.item ?? holdR;
  let rOn = !!rItem && (holdUntil == null || t < holdUntil);
  if (give && t >= give.t + 0.05) rOn = false;
  if (recv?.item && t >= recv.t + 0.25) { rItem = recv.item; rOn = true; }
  if (pickup && t < pickup.t + 0.15) rOn = false;
  if (putdown && t >= putdown.t) rOn = false;
  if (toss && t >= toss.t) rOn = false;
  const toFrame = (p: V): V => {
    const o: V = [0, hip[1]], r = rad(rot), dx = (p[0] - o[0]) * pop, dy = (p[1] - o[1]) * pop;
    return [px + offX + o[0] + dx * Math.cos(r) - dy * Math.sin(r), py + offY + o[1] + dx * Math.sin(r) + dy * Math.cos(r)];
  };
  const headC = toFrame(hc), headTop = toFrame(add(hc, dirv(180 + cur.lean + cur.head), hry));
  const bodyC = toFrame([(neck[0] + hip[0]) / 2, (neck[1] + hip[1]) / 2]);
  const hsz = rig.head.w * s;
  const fxAll: CharFx[] = curName === "sleep" && !fx.some((e) => e.kind === "zzz") ? [...fx, { kind: "zzz", at: seq.find((m) => m.pose === "sleep")?.t ?? at }] : fx;
  const fxEls = fxAll.map((e, i) => {
    const p = { at: e.at ?? at, until: e.until ?? until, z };
    switch (e.kind) {
      case "sweat": return <Sweat key={i} x={headC[0]} y={headC[1]} size={hsz} {...p} />;
      case "steam": return <Steam key={i} x={headC[0]} y={headC[1]} size={hsz} {...p} />;
      case "zzz": return <Zzz key={i} x={headTop[0]} y={headTop[1]} size={hsz} {...p} />;
      case "shiver": return <Shiver key={i} x={bodyC[0]} y={bodyC[1]} size={h} {...p} />;
      case "idea": return <Idea key={i} x={headTop[0]} y={headTop[1]} size={hsz} {...p} />;
      case "stink": return <Stink key={i} x={headC[0]} y={headTop[1]} size={hsz} {...p} />;
      case "bugs": return <Bugs key={i} x={headC[0]} y={headC[1]} size={hsz} {...p} />;
      default: return <Mark key={i} kind={e.kind} x={headTop[0]} y={headTop[1]} size={hsz} {...p} />;
    }
  });

  // пузыри комикса над головой — в сторону от центра кадра (у края пузырь сам вернётся в кадр)
  const bubbleSide: 1 | -1 = headC[0] < frameW / 2 ? -1 : 1; // наружу: у двух героев пузыри не сталкиваются
  const bubbles = say.map((b, i) => (
    <Bubble key={`say${i}`} {...b} mouth={toFrame(add(hc, [0, hry * 0.35]))} top={headTop} side={bubbleSide} size={clamp(h * 0.11, 60, 96)}
      headR={hrx} frameW={frameW} frameH={frameH} z={(z ?? 0) + 60} />
  ));

  const loose = looseItems({ clk, h, z, ink: rig.ink, sw, curName, curStart, lt, dir, px, py, offX, offY, toFrame, armLEnd: armL.end, armREnd: armR.end,
    rItem, holdSize, pickup, putdown, give, toss, groundAt, peer });
  const lying = Math.abs(rot) > 45;
  const shadowEl = shadow && !cover && pop > 0.05 && (() => {
    const fl = toFrame(legL.end), fr = toFrame(legR.end), hcF = toFrame(hc);
    const gy = lying ? Math.max(fl[1], fr[1], hcF[1]) + sw : py + offY;
    const cx = lying ? (hcF[0] + (fl[0] + fr[0]) / 2) / 2 : (fl[0] + fr[0]) / 2;
    const rx = lying ? Math.abs(hcF[0] - (fl[0] + fr[0]) / 2) / 2 + hrx : Math.abs(fl[0] - fr[0]) / 2 + fw * 1.1;
    const k = 1 - Math.min(0.6, ((cur.lift ?? 0) * h) / (h * 0.25));
    return <div style={{ position: "absolute", left: cx - rx * k, top: gy - fh * 0.45, width: rx * 2 * k, height: fh * 0.9, borderRadius: "50%", background: "rgba(40,28,18,0.16)", zIndex: z }} />;
  })();

  return (
    <>
    {shadowEl}
    {loose}
    <div
      style={{
        position: "absolute", left: px + offX, top: py + offY, width: 0, height: 0, zIndex: z,
        // дрожь — вокруг ступней (0, 0): с началом в тазу поворот у ступней = сдвиг к ним, поворот, сдвиг обратно
        transform: `${jitDeg || jitX ? `translate(${f1(jitX)}px, ${f1(-hip[1])}px) rotate(${jitDeg.toFixed(2)}deg) translate(0px, ${f1(hip[1])}px) ` : ""}scale(${pop}) rotate(${rot}deg)`,
        transformOrigin: `0px ${hip[1]}px`,
      }}
    >
      {svg(
        <>
          <path d={boil(legL.d)} {...line} {...pen(kLegs)} />
          <path d={boil(legR.d)} {...line} {...pen(kLegs)} />
          <g opacity={kRest}>
            {foot(bp(...legL.end), -1)}
            {foot(bp(...legR.end), 1)}
          </g>
          <path d={boil(`M${f1(neck[0])} ${f1(neck[1])} L${f1(hip[0])} ${f1(hip[1])}`)} {...line} {...pen(kBody)} />
        </>,
      )}
      {underSleeve}
      {/* костюм висит от шеи вдоль туловища: туловище — dirv(lean) от шеи (при lean > 0 таз правее шеи), а CSS-поворот
          по часовой уводит низ картинки влево — поэтому угол с минусом, иначе на наклоне (ноша, ходьба) одежда «улетает» в сторону */}
      {rig.costume && dk(0.3, 0.6) > 0 && <div style={{ opacity: dk(0.3, 0.6) }}>{img(rig.costume, bp(...neck), -cur.lean + jigDeg)}</div>}
      {!handsUp && arms}
      {holdL && (holdUntil == null || t < holdUntil) && hold(holdL, armL.end, armL.endAngle, -1)}
      {rItem && rOn && hold(rItem, armR.end, armR.endAngle, 1)}
      {blanket}
      <div
        style={{
          position: "absolute", left: 0, top: 0, width: rig.head.w * s, height: rig.head.h * s,
          transformOrigin: `${rig.head.ax * s}px ${rig.head.ay * s}px`,
          transform: `translate(${neck[0] - rig.head.ax * s}px, ${neck[1] - rig.head.ay * s}px) rotate(${headDeg + jigDeg}deg)`,
          ...(kHead < 1 ? { clipPath: `circle(${(kHead * 75).toFixed(1)}% at 50% 50%)` } : {}),
        }}
      >
        <Img src={partUrl(who, rig.head.file)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", maxWidth: "none" }} />
        {rig.face && (
          <svg viewBox={`0 0 ${rig.head.w} ${rig.head.h}`} width={rig.head.w * s} height={rig.head.h * s} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            <StickFace face={rig.face} emo={emo} blink={blink} look={lookV} talk={talkOpen} />
          </svg>
        )}
      </div>
      {handsUp && arms}
    </div>
    {fxEls}
    {bubbles}
    </>
  );
};

// раскладка текста знает, где стоят персонажи (текст обходит их)
registerCharacter(Stickman, stickBox);
