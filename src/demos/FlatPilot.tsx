// Пробный ролик стиля «Плоский» (наука и космос), ~24 с: «Что будет, если Солнце исчезнет?»
// Один непрерывный пролёт камеры: Солнце гаснет → последний свет летит к Земле (8:20) → Земля темнеет и мёрзнет →
// срывается с орбиты в темноту. Без звука — только картинка. Рендер: --props='{"durationInSeconds":24,"fps":60}'.
import React from "react";
import { AbsoluteFill, random } from "remotion";
import {
  FLAT, FONT, W, H, useT, track, span, ease, easeIn, easeOut, lerp, clamp01, type Cam,
  World, Sky, Stars, Sun, Earth, Ring, Burst, Pop, Pill, Thermo,
} from "../flat";

const SUN_R = 170, ORBIT = 1150, EARTH_R = 95;
const T_VANISH = 5.85; // Солнце схлопнулось
const T_ARRIVE = 11.0; // последний свет дошёл до Земли
const T_LEAVE = 18.4; // Земля сходит с орбиты
const SPEED = 380; // скорость ухода, единиц мира в секунду

const orbitAngle = (t: number) => 0.62 - 0.006 * Math.min(t, T_LEAVE);
const earthPos = (t: number): [number, number] => {
  const a = orbitAngle(t);
  const p: [number, number] = [Math.cos(a) * ORBIT, Math.sin(a) * ORBIT];
  if (t <= T_LEAVE) return p;
  // по касательной: прямо, без притяжения
  const d = (t - T_LEAVE) * SPEED * (0.6 + 0.4 * clamp01((t - T_LEAVE) / 1.2));
  return [p[0] + Math.sin(a) * d, p[1] - Math.cos(a) * d];
};

export const FlatPilot: React.FC = () => {
  const t = useT();
  const [ex, ey] = earthPos(t);
  const [ax, ay] = earthPos(T_ARRIVE);

  // фронт последнего света: от места Солнца к Земле
  const front = span(t, T_VANISH, T_ARRIVE, (x) => x);
  const fx = ax * front, fy = ay * front;

  // камера: общий план → к Солнцу → вслед за светом → наезд на Землю → отъезд → вслед за Землёй
  const follow = clamp01((t - 19.2) / 2.5);
  const cam: Cam = {
    x: track(t, [
      { t: 0, v: 470 }, { t: 4.2, v: 490 }, { t: 5.1, v: 60 }, { t: 6.7, v: 90 },
      { t: 10.6, v: ax * 0.86 }, { t: 12.2, v: ax + 200 }, { t: 17.4, v: ax + 215 }, { t: 19.2, v: 640 },
    ]) * (1 - follow) + lerp(640, ex + 260, ease(follow)) * follow,
    y: track(t, [
      { t: 0, v: 320 }, { t: 4.2, v: 335 }, { t: 5.1, v: 40 }, { t: 6.7, v: 60 },
      { t: 10.6, v: ay * 0.86 }, { t: 12.2, v: ay }, { t: 17.4, v: ay + 8 }, { t: 19.2, v: 360 },
    ]) * (1 - follow) + lerp(360, ey - 150, ease(follow)) * follow,
    z: track(t, [
      { t: 0, v: 0.62 }, { t: 4.2, v: 0.74 }, { t: 5.1, v: 1.15, e: ease }, { t: 6.7, v: 1.05 },
      { t: 10.6, v: 0.95 }, { t: 12.2, v: 2.5, e: easeOut }, { t: 17.4, v: 2.62 }, { t: 19.2, v: 0.6, e: ease }, { t: 24, v: 1.05 },
    ]),
  };
  // живая камера: лёгкое покачивание
  cam.x += Math.sin(t * 0.7) * 6;
  cam.y += Math.cos(t * 0.53) * 5;
  const scr = (wx: number, wy: number): [number, number] => [W / 2 + (wx - cam.x) * cam.z, H / 2 + (wy - cam.y) * cam.z];

  // Солнце: вспышка → схлопывание
  const heat = span(t, 4.9, 5.5) * (1 - span(t, 5.55, T_VANISH));
  const sunS = 1 - span(t, 5.5, T_VANISH, easeIn);
  const boom = (t - T_VANISH) / 1.1;

  // Земля темнеет, когда свет кончился, потом мёрзнет
  const lit = 1 - span(t, T_ARRIVE, T_ARRIVE + 0.9);
  const frost = span(t, 13.4, 17.2) * 0.62;
  const light = Math.atan2(-ey, -ex);

  // термометр и температура
  const thermoS = span(t, 12.5, 13.0, easeOut) * (1 - span(t, 17.3, 17.7, easeIn));
  const warm = 1 - span(t, 13.0, 16.2);
  const temp = Math.round(lerp(-18, 15, warm));

  // обратный отсчёт: 8:20 → 0:00
  const rem = Math.max(0, Math.round(500 * (1 - span(t, 6.4, T_ARRIVE, (x) => x))));
  const countOp = span(t, 6.3, 6.6) * (1 - span(t, 11.4, 11.8));

  const orbitOp = span(t, 17.8, 18.6) * (1 - span(t, 22.5, 23.5)) * 0.55;
  const a = orbitAngle(T_LEAVE);
  const [lx, ly] = earthPos(T_LEAVE);
  const [esx, esy] = scr(ex, ey);
  const fade = span(t, 0, 0.45) * (1 - span(t, 23.4, 24));

  return (
    <AbsoluteFill style={{ background: FLAT.bg0 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <Sky cam={cam} t={t} />
        <Stars cam={cam} t={t} />
        <World cam={cam}>
          {/* орбита и путь ухода */}
          {orbitOp > 0 && (
            <>
              <circle r={ORBIT} fill="none" stroke={FLAT.dim} strokeWidth={4 / cam.z} strokeDasharray={`${18 / cam.z} ${22 / cam.z}`} opacity={orbitOp} />
              <line x1={lx} y1={ly} x2={lx + Math.sin(a) * 4000} y2={ly - Math.cos(a) * 4000} stroke={FLAT.sun} strokeWidth={5 / cam.z}
                strokeDasharray={`${26 / cam.z} ${20 / cam.z}`} strokeDashoffset={-t * 60 / cam.z} opacity={orbitOp * span(t, 18.2, 18.8) * 1.4} />
            </>
          )}
          <Sun x={0} y={0} r={SUN_R} t={t} s={sunS} heat={heat} />
          <Ring x={0} y={0} k={boom} r0={20} r1={900} color={FLAT.sun} w={40} />
          <Ring x={0} y={0} k={boom * 1.3 - 0.15} r0={10} r1={600} color="#FFFFFF" w={18} />
          <Burst x={0} y={0} k={boom} n={46} dist={720} seed="sunb" colors={[FLAT.sun, FLAT.sun2, FLAT.hot, "#FFFFFF"]} size={16} />
          {/* последний свет: луч от фронта к Земле, по нему бегут фотоны */}
          {t > T_VANISH && t < T_ARRIVE + 0.2 && (
            <g opacity={1 - span(t, T_ARRIVE, T_ARRIVE + 0.2)}>
              <line x1={fx} y1={fy} x2={ax} y2={ay} stroke={FLAT.sun} strokeWidth={34} strokeLinecap="round" opacity={0.18} />
              <line x1={fx} y1={fy} x2={ax} y2={ay} stroke={FLAT.sun} strokeWidth={10} strokeLinecap="round" strokeDasharray="40 30" strokeDashoffset={-t * 260} />
              <circle cx={fx} cy={fy} r={34 + Math.sin(t * 12) * 4} fill={FLAT.sun} opacity={0.35} />
              <circle cx={fx} cy={fy} r={16} fill="#FFF6C9" />
            </g>
          )}
          {/* линии скорости при уходе */}
          {t > T_LEAVE + 0.3 && Array.from({ length: 9 }, (_, i) => {
            const off = (random(`sl${i}`) - 0.5) * EARTH_R * 2.6, back = EARTH_R * (1.3 + random(`sb${i}`) * 1.5);
            const len = EARTH_R * (1.2 + random(`sn${i}`) * 2.2) * span(t, T_LEAVE + 0.3, T_LEAVE + 1);
            const dx = Math.sin(a), dy = -Math.cos(a), nx = -dy, ny = dx;
            const ph = ((t * 2.2 + random(`sp${i}`)) % 1);
            const bx = ex + nx * off - dx * (back + ph * EARTH_R * 2), by = ey + ny * off - dy * (back + ph * EARTH_R * 2);
            return <line key={i} x1={bx} y1={by} x2={bx - dx * len} y2={by - dy * len} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" opacity={0.35 * (1 - ph)} />;
          })}
          {/* след при уходе с орбиты */}
          {t > T_LEAVE && Array.from({ length: 7 }, (_, i) => {
            const [qx, qy] = earthPos(t - (i + 1) * 0.09);
            return <circle key={i} cx={qx} cy={qy} r={EARTH_R * (0.9 - i * 0.1)} fill={FLAT.cyan} opacity={0.12 * (1 - i / 7)} />;
          })}
          <Earth x={ex} y={ey} r={EARTH_R} t={t} light={light} lit={lit} frost={frost} />
        </World>
        {/* снег: экранный слой, пока Земля мёрзнет */}
        {frost > 0.01 && t < 18.2 && Array.from({ length: 70 }, (_, i) => {
          const sp = 40 + random(`fs${i}`) * 70;
          const x = random(`fx${i}`) * W + Math.sin(t * 0.8 + i) * 24;
          const y = ((random(`fy${i}`) * H + t * sp) % (H + 40)) - 20;
          return <circle key={i} cx={x} cy={y} r={3 + random(`fr${i}`) * 5} fill="#FFFFFF" opacity={(frost / 0.62) * 0.75 * (1 - span(t, 17.4, 18.2))} />;
        })}
        <Thermo x={1240} y={700} h={380} k={warm} s={thermoS} />
      </svg>

      {/* надписи (экран) */}
      <Pop text="WHAT IF THE SUN" at={0.5} out={4.1} size={92} x={130} y={800} align="left" />
      <Pop text="JUST VANISHED?" at={0.95} out={4.1} size={112} x={130} y={915} align="left" mark={{ "VANISHED?": FLAT.sun }} />
      <Pop text="POOF." at={5.95} out={6.9} size={140} y={850} color={FLAT.sun} />
      {countOp > 0 && (
        <div style={{ position: "absolute", left: W / 2, top: 120, transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * countOp})`, opacity: countOp, textAlign: "center", fontFamily: FONT, fontWeight: 700 }}>
          <div style={{ fontSize: 44, color: FLAT.dim, letterSpacing: 6 }}>LIGHT STILL ON ITS WAY</div>
          <div style={{ fontSize: 132, color: FLAT.sun, fontVariantNumeric: "tabular-nums", textShadow: "0 8px 0 rgba(4,6,30,0.55)" }}>
            {Math.floor(rem / 60)}:{String(rem % 60).padStart(2, "0")}
          </div>
        </div>
      )}
      <Pop text="Earth doesn't know yet" at={7.4} out={10.4} size={64} y={960} mark={{ "doesn't": FLAT.sun }} />
      <Pop text="Lights out." at={11.35} out={12.7} size={110} y={940} />
      {thermoS > 0.01 && (
        <div style={{ position: "absolute", left: 1360, top: 470, opacity: thermoS, fontFamily: FONT, fontWeight: 700, transform: `scale(${0.8 + 0.2 * thermoS})`, transformOrigin: "left center" }}>
          <div style={{ fontSize: 150, color: temp > 0 ? FLAT.sun2 : FLAT.cyan, fontVariantNumeric: "tabular-nums", textShadow: "0 9px 0 rgba(4,6,30,0.55)" }}>
            {temp > 0 ? "+" : temp < 0 ? "−" : ""}{Math.abs(temp)}°C
          </div>
        </div>
      )}
      <Pop text="One week without the Sun" at={13.1} out={17.1} size={66} y={960} mark={{ week: FLAT.cyan }} />
      <Pill text="30 km/s" at={19.0} out={23.2} x={esx + 150 * cam.z + 120} y={esy - 40} size={52} bg={FLAT.sun} />
      <Pop text="No orbit. No brakes." at={19.4} out={21.6} size={80} y={940} />
      <Pop text="Straight into the dark." at={21.9} out={23.4} size={88} y={940} mark={{ dark: FLAT.violet }} />

      {/* виньетка и затемнение в начале и в конце */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(3,4,20,0.55) 100%)" }} />
      <AbsoluteFill style={{ background: "#03041A", opacity: 1 - fade }} />
    </AbsoluteFill>
  );
};
