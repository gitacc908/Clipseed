// Pixel space on the hotel plates. The preview, export and continuity pass all sample the same pose.
import { ease } from "../../shared/whatif.ts";
import type { HotelTracks } from "../../shared/whatif-hotel.ts";
export type XY = [number, number];
type Contact = { point: XY; anchor?: XY; pointing?: boolean };
const { sin, cos, PI, min, max } = Math;
export const clamp = (n: number, a: number, b: number) => max(a, min(b, n));
export function hotelPose(tracks: HotelTracks, frame: number, last: number) {
  const { views, fps } = tracks;
  let i = 0;
  while (views[i + 1]?.frame <= frame) i++;
  const view = views[i],
    { hotel: h, angle, passage: j } = view;
  const { set, actor, partner, move: m, mood, line } = h;
  const t = frame / fps,
    dt = (frame - view.frame) / fps,
    p = (frame - view.frame) / max(1, (views[i + 1]?.frame ?? last) - view.frame);
  const play = ease(p * 1.24),
    hit = ease(dt * 4),
    beat = sin(t * 6.8);
  const is = (...list: string[]) => list.includes(m);
  const memory = m === "flashback" || (j === 57 && m === "bell"),
    age = m === "squash" && set === "lobby" ? 6 : h.age;
  const adult = age === 18,
    young = age === 6;
  const dock = set === "station",
    storm = h.weather === "rain",
    terrace = set === "terrace",
    cabin = set === "cabin";
  const board = is("journal", "book", "photo"),
    bell = m === "bell";
  const falling = is("squash"),
    flat = falling || (j <= 2 && partner === "kid");
  const two = partner !== "solo",
    hugging = m === "hug";
  const wheeling = is("wheel", "stuck", "brace", "wind", "rescue");
  const churning = is("churn", "jam", "spin") || (m === "sugar" && angle !== "face");
  const lever = is("spring", "brake", "hook", "weight");
  const drinks = terrace && is("tray", "wobble", "freeze", "gust") && !(m === "gust" && actor === "bram");
  const trip = drinks && j === 28;
  const toss = trip
    ? angle === "low"
      ? 0.18 * play
      : angle === "detail"
        ? 0.18 + 0.64 * play
        : 0.82 + 0.18 * play
    : 0;
  const bench = dock && j === 51 && is("carry", "listen");
  const mat = j === 11 && is("peek", "listen");
  const cart = is("mixer", "plug", "icecream");
  const luggage =
    bench ||
    is("strain", "hoist", "carry", "hold", "burst", "bricks", "peek", "hook", "weight") ||
    (falling && !terrace) ||
    (cabin && j >= 39 && j <= 43 && m !== "radio" && !bell && [actor, partner].includes("kid")) ||
    (set === "hall" && is("talk", "listen") && [actor, partner].includes("kid")) ||
    (set === "lobby" && j < 5 && is("point", "listen", "talk") && [actor, partner].includes("kid"));
  const carriedByPartner = luggage && !flat && actor === "mom" && partner === "kid" && !is("carry");
  const prop = churning || wheeling || luggage || lever || drinks || bell || cart || board || m === "radio";
  const stageRight =
    (actor === "gran" && luggage) ||
    wheeling ||
    lever ||
    actor === "kid" ||
    (actor === "bram" && partner !== "kid") ||
    (!two && is("reveal", "walk", "run", "listen", "talk", "laugh"));
  const dir = stageRight ? 1 : -1;
  const running = m === "run",
    walking = is("carry", "walk", "run") || (drinks && m === "tray") || m === "reveal";
  const pace = running ? 15 : young ? 9.2 : 7.7;
  const phase = dt * pace,
    stride = sin(phase),
    travel = walking ? (two ? 88 : angle === "travel" ? 335 : running ? 360 : 148) * (0.5 - p) * dir : 0;
  const floor =
    angle === "low" || angle === "feet"
      ? 633
      : angle === "over" || angle === "face" || angle === "travel"
        ? 617
        : 626;
  const base = two ? 640 : 638,
    side = dir * (prop ? 179 : two ? 197 : 0);
  const wobble = is("gust", "wobble", "freeze") || (storm && is("brace", "rescue"));
  const rocking = wobble ? (m === "freeze" ? cos(dt * 9) * Math.exp(-dt * 3) * 0.45 : sin(t * 5.2)) : 0;
  const counter =
    m === "spring"
      ? ease(p * 2.6)
      : m === "brake"
        ? 1 - play
        : m === "hook"
          ? actor === "gran"
            ? play
            : 1 - play
          : 0;
  const leverX = actor === "gran" ? 409 : 435,
    leverY = floor - 235 - counter * (actor === "gran" ? 56 : 88);
  const swing = bench
    ? 0
    : m === "carry"
      ? stride * 3.6
      : m === "hoist"
        ? sin(play * PI) * (adult ? -12 : -5)
        : m === "strain"
          ? beat * 1.1
          : 0;
  const squash = flat && j !== 31;
  const lean =
    m === "strain"
      ? sin(p * PI) * 32
      : m === "jam"
        ? sin(p * PI) * 24
        : m === "hoist"
          ? 27 * (1 - play)
          : is("gust", "wobble")
            ? 18 + rocking * 17
            : is("brace", "stuck", "wheel", "churn", "rescue", "wind")
              ? 19 + beat * 9
              : m === "knock"
                ? 16
                : falling
                  ? 34
                  : 0;
  const wheelX = 460,
    wheelY = floor - 211;
  const churnX = base - 33 * dir + travel,
    churnY = floor - 178;
  // Carry rotation across a change of lens. Brake at the angle reached on the freeze word.
  let start = i;
  while (
    start > 0 &&
    ["brace", "wind", "rescue"].includes(views[start - 1].hotel.move) &&
    views[start - 1].passage === j
  )
    start--;
  const wheelSeconds =
    views
      .slice(start, i + 1)
      .reduce(
        (sum, v, k) =>
          sum +
          (["wind", "rescue"].includes(v.hotel.move)
            ? k + start === i
              ? frame - v.frame
              : views[k + start + 1].frame - v.frame
            : 0),
        0,
      ) / fps;
  const rotation = wheeling
    ? m === "wheel"
      ? j === 60
        ? -300 * play
        : 16 * play
      : m === "stuck"
        ? 2.1 * beat
        : wheelSeconds * 142
    : m === "jam"
      ? beat * 3
      : m === "spin"
        ? -610 * play
        : m === "churn"
          ? t * (j < 23 ? 127 : 223)
          : 0;
  const whirl = (rotation * PI) / 180;
  const handle: XY = [churnX + 72 * cos(whirl) * dir, churnY + 72 * sin(whirl)];
  // Alternate hands down the rim. On the return stroke, peel the palm away and reach up.
  const ring = (far: boolean): Contact => {
    const u = (rotation / 140 + (far ? 0.5 : 0) + 10) % 1;
    const returnStroke = u > 0.62,
      phase = returnStroke ? 1 - ease((u - 0.62) / 0.38) : u / 0.62;
    const a = (phase - 0.5) * 1.515,
      reach = returnStroke ? 58 * sin(((u - 0.62) / 0.38) * PI) : 0;
    const anchor: XY = [wheelX + 174 * cos(a), wheelY + 174 * sin(a)];
    return returnStroke ? { point: [anchor[0] + reach, anchor[1]] } : { point: [...anchor], anchor };
  };
  let mainX = base + side + travel + (wheeling ? 3 : 0);
  if (lever) mainX = actor === "gran" ? 679 : 665 + travel;
  if (!two && actor === "gran" && luggage) mainX = 822;
  const actionDir = mainX >= base ? 1 : -1;
  const followerX = carriedByPartner
    ? 852
    : wheeling
      ? 1072
      : hugging
        ? base - dir * 116
        : base - (prop ? 340 : 197) * dir;
  if (hugging) mainX = base + dir * 116;
  if (squash) mainX = actor === "kid" ? 827 : 283;
  if (falling && terrace) mainX = 674;
  const bagDrop = falling && j === 0 && angle === "wide" ? ease(dt * 3.2) : 1;
  const bagX = lever
    ? leverX
    : carriedByPartner
      ? 639
      : squash
        ? 616
        : mainX - actionDir * (actor === "gran" ? 243 : adult ? 200 : 199);
  const settle =
    m === "strain"
      ? 23 + 8 * beat
      : m === "hoist"
        ? 26 + play * (adult ? 78 : 32)
        : m === "carry"
          ? 38 + 5 * stride
          : m === "burst"
            ? 51 - play * 20
            : m === "bricks"
              ? 25
              : m === "hold"
                ? (young ? 43 : 79) + 4 * sin(t * 4)
                : m === "peek"
                  ? 19
                  : 42;
  const bagY = lever
    ? leverY
    : bench
      ? floor - 287 - (m === "carry" ? 34 * (1 - play) : 0)
      : mat
        ? floor - 221
        : squash
          ? floor - 256 - 61 * (1 - bagDrop)
          : floor - 216 - settle;
  const bagScale = lever ? 1.04 : 1;
  const bagPoint = (x: number): XY => [
    bagX + x * cos((swing * PI) / 180),
    bagY + x * sin((swing * PI) / 180),
  ];
  const trayX = mainX - dir * 219,
    trayY = floor - (actor === "mom" ? 243 : 207) - absWalk() * 9 + rocking * 6;
  const trayAngle = rocking * (m === "wobble" ? 17 : 8) + toss * 14;
  const trayHand = (x: number): XY => [
    trayX + x * cos((trayAngle * PI) / 180),
    trayY + 9 + x * sin((trayAngle * PI) / 180),
  ];
  const taps = (line.match(/ding\b/gi) || []).length;
  const tap =
    bell && (taps > 0 || !["cabin", "station"].includes(set))
      ? Math.pow(max(0, sin(p * PI * 2 * (taps || 1) - 0.45)), 3)
      : 0;
  const bellX = mainX - dir * 129,
    bellY = floor - (actor === "kid" && !adult ? 155 : 191) + sin(t * 4) * 2;
  const bookX = mainX - dir * 115,
    bookY = floor - 153;
  const workX = mainX - dir * 180,
    workY = floor - 122;
  function absWalk() {
    return walking ? Math.abs(stride) : 0;
  }
  function character(role: string, second: boolean) {
    const active = !second,
      hero = role === "kid",
      bram = role === "bram",
      gran = role === "gran";
    const size = memory
      ? 0.72
      : hero
        ? ({ 6: 0.674, 10: 0.706, 14: 0.748, 18: 0.784 }[age] ?? 0.78)
        : gran
          ? 0.672
          : bram
            ? 0.834
            : 0.78;
    const sign = second ? -dir : actionDir;
    const down = (role === "kid" && flat) || (falling && active);
    const downP = down
      ? m === "squash" && views[i - 1]?.hotel.move !== "squash" && angle === "wide"
        ? ease(dt * 3.2)
        : 1
      : 0;
    const leg = memory ? 93 : hero ? age * 5.25 + 47 : gran ? 78 : bram ? 125 : 139;
    const trunk = memory ? 100 : hero ? age * 3.8 + 63 : gran ? 82 : bram ? 141 : 130;
    const bouncing = active && (walking || (drinks && m === "wobble"));
    const bounce = bouncing ? absWalk() * 10 : 0;
    const forced = active && is("spring", "brake") && bram;
    const seated = forced ? counter * 87 : 0;
    const push = active && (wheeling || churning || is("strain", "hoist", "carry", "gust"));
    const swingX = active && wheeling ? sin(whirl) * 14 : active && churning ? cos(whirl) * dir * 28 : 0;
    const xx = second ? (squash && hero ? 825 : lever ? 990 : followerX) : mainX;
    const x = xx + sign * (downP * 19 + seated * 0.6) + swingX;
    const level = floor - (second ? 7 : 0) - seated - (active && m === "cheer" ? 44 * sin(play * PI) : 0);
    const shoes = (k: number): XY => [
      x +
        k * (push ? 61 : 41) * size +
        (bouncing ? k * stride * 46 : 0) +
        (active && m === "jam" && j === 15
          ? -play * 87
          : active && luggage && young && k < 0
            ? -sign * (46 + beat * 6)
            : 0) -
        sign * downP * (175 + k * 32),
      level - max(0, bouncing ? k * cos(phase) * 38 : 0) - (active && m === "freeze" && k === 1 ? 49 : 0),
    ];
    const feet = [shoes(-1), shoes(1)];
    const bend = active ? lean * (luggage ? 0.54 : 1) : 0;
    const hipY = level - leg + bend - bounce - (luggage && hero && !adult ? 12 : 0);
    const hip: XY = [x - sign * downP * 113, hipY + (level - 29 - hipY) * downP];
    const tilt = active
      ? luggage
        ? (gran ? 11 : adult ? 4 : 21) + beat * 5
        : wheeling
          ? -10 + beat * 7
          : drinks
            ? -9 + rocking * 19
            : wobble
              ? -38 + rocking * 28
              : push
                ? -22 + sin(t * 5) * 15
                : m === "listen"
                  ? -8
                  : walking
                    ? -17
                    : is("talk", "point", "knock")
                      ? -12
                      : 0
      : sin(t * 2.9) * 5;
    const top: XY = [x + sign * tilt - sign * downP * 66, hipY - trunk + sin(4 * t + (second ? 2 : 0)) * 3];
    top[1] += (level - 61 - top[1]) * downP;
    const face: XY = [
      top[0] + sign * (tilt * 0.44 + downP * 87 + (hugging ? -8 : 0)),
      top[1] - size * 124 + downP * 58 + sin(3 * t) * 2,
    ];
    if (carriedByPartner && second) face[0] += 20;
    if (down) face[1] = min(face[1], level - size * 123);
    if (active && wheeling) face[0] = max(face[0], 793);
    if (active && cabin && m === "gust") face[0] = x + sign * tilt * 0.62;
    if (hugging && second) face[0] -= dir * 7;
    const shoulders: XY[] = [-1, 1].map((k) => [top[0] + k * sign * 53 * size, top[1] + 16]) as XY[];
    const hands: Contact[] = shoulders.map(([a, b], k) => {
      const side = k ? 1 : -1;
      const at = (anchor: XY): Contact => ({ point: [...anchor], anchor });
      if (down) return { point: [face[0] - sign * (135 + 57 * k), level - 24 - k * 7] };
      if (hugging) return { point: [base - sign * (k ? 138 : 6), max(top[1] + 48, level - 196) + k * 24] };
      if (carriedByPartner && second) return at(bagPoint((k ? 1 : -1) * 26));
      if (active) {
        if (wheeling) return ring(!!k);
        if (churning) return at([handle[0] + side * 16, handle[1] + side * 5]);
        if (lever && m !== "weight" && (!gran || !k)) return at([leverX + side * 20, leverY - 4]);
        if (drinks) return at(trayHand(side * 61));
        if (bell) return at(k ? [bellX, bellY - 93 + (tap ? tap * 25 : 0)] : [bellX - sign * 20, bellY + 7]);
        if (board) return at([bookX + side * 119, bookY + 25 + side * 6]);
        if (m === "plug" && k === 0) return at([x - sign * 65, level - 156 + play * 19]);
        if (m === "radio" && !k) return at([workX + sign * 44, workY - 64]);
        if (
          luggage &&
          !squash &&
          !carriedByPartner &&
          !mat &&
          !(bench && m === "listen") &&
          !is("weight") &&
          (!is("point", "talk", "listen", "bricks") || k === 1) &&
          (!gran || !k)
        )
          return at(bagPoint((k ? 1 : -1) * 26));
        if ((m === "point" && !k) || (m === "knock" && !k))
          return {
            point: [a - sign * (m === "point" ? 135 : 118 + beat * 22), b + 20 + beat * 9],
            pointing: m === "point",
          };
        if ((m === "wave" && !k) || m === "cheer")
          return { point: [a + side * sign * (114 + beat * 17), b - 76 + cos(t * 10) * 12] };
        if ((m === "talk" || m === "laugh" || m === "reveal") && !k)
          return { point: [a - sign * (57 + 28 * sin(t * 5.1)), b + 54 + sin(t * 7.4) * 25] };
      }
      return {
        point: [
          a + side * sign * 22 + (bouncing ? stride * 58 * side : sin(t * 3) * 7),
          b + trunk * 0.87 + beat * 3,
        ],
      };
    });
    const effort = active && push && (is("strain", "jam", "stuck", "brace") || sin(t * 5) > 0.58);
    const moodNow = active
      ? mood
      : down
        ? "shocked"
        : storm
          ? "worried"
          : hugging
            ? "happy"
            : role === "mom"
              ? "smug"
              : "neutral";
    return {
      role,
      sign,
      level,
      size,
      top,
      shoulders,
      face,
      hip,
      feet,
      hands,
      effort,
      mood: moodNow,
      active,
      headTilt: downP * 54 * sign + (active ? rocking * 8 + sin(t * 4) * 3 + tilt * 0.22 : sin(t * 3) * 2),
      talk:
        active &&
        (is("talk", "laugh", "point", "cheer") ||
          (/["“”?!]/.test(line) && !is("listen", "journal", "book", "photo", "squash", "flashback"))),
      gaze:
        active && prop && !is("talk", "point")
          ? 0.71
          : !hero && age <= 10 && two
            ? 0.81
            : hero && age < 14 && two
              ? -0.49
              : 0,
    };
  }
  const lead = character(actor, false);
  const cast = two ? [character(partner, true), lead] : [lead];
  let focus: XY = [base, 363],
    zoom = 1.02;
  const eyes = lead.face;
  if (angle === "wide") {
    focus = [base + travel * 0.4, 365];
    zoom = 1.025 + 0.045 * play;
  }
  if (angle === "travel") {
    focus = [base + travel * 0.59, 367];
    zoom = 1.15 + 0.11 * play;
  }
  if (angle === "low") {
    focus = [base + travel * 0.67, 399];
    zoom = 1.15 + 0.11 * play;
  }
  if (angle === "two" || angle === "over") {
    focus = [two ? base : mainX - (prop ? 89 : 0) * dir, clamp(eyes[1] + (squash ? -55 : 70), 272, 484)];
    zoom = (angle === "over" ? 1.68 : two && prop ? 1.27 : 1.48) + 0.066 * play;
  }
  if (angle === "face") {
    zoom = 2.36 + 0.23 * play;
    focus = [eyes[0] - dir * 51, eyes[1] + 15];
  }
  if (squash && two && angle === "two") {
    zoom = 1.19 + 0.04 * play;
    focus = [584, 386];
  }
  if ((m === "soaked" || trip) && angle === "face") {
    focus[1] -= trip ? 107 : 60;
    zoom = (trip ? 1.78 : 2.18) + 0.11 * play;
  }
  if ((angle === "over" || angle === "two") && two && prop && !squash) {
    zoom = 1.22 + 0.05 * play;
    focus = [base, 344];
  }
  if (m === "bricks" && angle === "over") {
    focus = [bagX + 138, 447];
    zoom = 1.4;
  }
  if (angle === "feet") {
    zoom = 2.22 + 0.14 * play;
    focus = [mainX - dir * (luggage ? 105 : 0), floor - 79];
  }
  if (angle === "detail" || (board && m !== "book") || (m === "book" && angle === "over")) {
    zoom = 2.18 + 0.2 * play;
    focus = board
      ? [bookX, bookY]
      : bell
        ? [bellX, bellY - 34]
        : churning
          ? [churnX, churnY]
          : wheeling
            ? [wheelX + 85, wheelY]
            : lever
              ? [leverX, leverY + 88]
              : cart && m === "plug"
                ? [mainX - dir * 49, floor - 135]
                : cart || m === "radio"
                  ? [workX, workY - 84]
                  : drinks
                    ? [trayX, trayY - 48]
                    : luggage
                      ? [bagX, bagY + 106]
                      : [mainX, lead.top[1] + 103];
    if (bell || board || m === "plug") zoom = board ? 2.91 + 0.19 * play : 3.25 + 0.21 * play;
  }
  const shake = is("spring", "squash", "blackout", "burst") ? sin(dt * 63) * 11 * Math.exp(-dt * 6) : 0;
  if (angle === "face" && actor === "bram") focus[1] -= 34;
  const dx = clamp(640 - focus[0] * zoom + shake, 1280 * (1 - zoom), 0);
  const dy = clamp(360 - focus[1] * zoom + shake, 720 * (1 - zoom), 0);
  return {
    i,
    j,
    view,
    h,
    age,
    actor,
    set,
    m,
    angle,
    lead,
    cast,
    frame,
    t,
    dt,
    p,
    play,
    hit,
    beat,
    floor,
    base,
    dir,
    zoom,
    dx,
    dy,
    storm,
    terrace,
    memory,
    dock,
    hugging,
    wheeling,
    churning,
    lever,
    drinks,
    cart,
    board,
    bell,
    luggage,
    trip,
    toss,
    bench,
    flat,
    bagX,
    bagY,
    bagScale,
    swing,
    wheelX,
    wheelY,
    churnX,
    churnY,
    rotation,
    handle,
    leverX,
    leverY,
    workX,
    workY,
    trayX,
    trayY,
    trayAngle,
    bookX,
    bookY,
    bellX,
    bellY,
    tap,
    taps,
  };
}
export type ScenePose = ReturnType<typeof hotelPose>;
export type PlayerPose = ScenePose["lead"];

// Local cabin coordinates keep the occupants inside the windows even as the suspended car rolls.
export function passengers({ j, t }: ScenePose) {
  const roles = j === 9 ? [] : j < 39 ? ["bram"] : j < 49 ? ["mom", "kid"] : ["mom"];
  return roles.map((role, k) => ({
    role,
    x: roles.length === 1 ? 0 : k ? 68 : -68,
    y: 192 + Math.sin(t * 6) * 2,
    size: 0.346,
  }));
}
