import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { sample, type Sample } from "../../shared/whatif";
import { Hand, Head, Paint, Shoe, type Beat } from "./stage";
import { add, layout, type Layout, type Point, type Production } from "./world";
import { sfx, shotMark } from "../kit/sfx";
import { Luggage } from "./luggage";

const ink = "#251743";
const transform = ([x, y]: Point, s: number) => `translate(${x} ${y}) scale(${s})`;
export function limb(start: Point, end: Point, s: number, bend: number, leg = false) {
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]],
    len = Math.max(1, Math.hypot(dx, dy));
  const offset =
    bend * Math.min(0.18 * s, Math.sqrt(Math.max(0, (s * (leg ? 0.268 : 0.283)) ** 2 - (len / 2) ** 2)));
  const mid = [start[0] + dx / 2 - (dy / len) * offset, start[1] + dy / 2 + (dx / len) * offset];
  const d = `M${start}L${mid}L${end}`,
    w = leg ? 0.138 : 0.116;
  const angle = (Math.atan2(end[1] - mid[1], end[0] - mid[0]) * 180) / Math.PI;
  return (
    <g fill="none">
      <path d={d} strokeWidth={s * (w + 0.024)} />
      <path
        d={d}
        strokeWidth={s * w}
        stroke={leg ? "var(--pants,url(#pants))" : "var(--jacket,url(#coat))"}
      />
      <path
        d={d}
        strokeWidth={s * 0.009}
        stroke={leg ? "#777aba" : "var(--seam,#69deeb)"}
        transform={`translate(${-0.028 * s} ${-0.032 * s})`}
      />
      {!leg && (
        <g transform={transform(end, s) + ` rotate(${angle})`}>
          <rect
            x="-.105"
            y="-.062"
            width=".067"
            height=".124"
            rx=".016"
            fill="url(#cuff)"
            strokeWidth=".01"
          />
        </g>
      )}
    </g>
  );
}
function Actor({ pose, state }: { pose: Layout; state: Sample }) {
  const { hips, shoulders, face, feet, hands, unit: s, relax, gaze, turn } = pose;
  const { t, acting, sister } = pose;
  const { frame } = state;
  const sign = sister ? -1 : 1;
  const arm = (i: number) => limb(hands[i].shoulder, hands[i].wrist, s, sign * (i ? -0.86 : -0.54));
  const angle = (Math.atan2(shoulders[0] - hips[0], hips[1] - shoulders[1]) * 180) / Math.PI;
  const length = Math.hypot(hips[0] - shoulders[0], hips[1] - shoulders[1]);
  const emotion = acting?.action === "relax" && !relax ? "curious" : (acting?.emotion as Beat["emotion"]);
  return (
    <g
      style={
        sister ? ({ "--jacket": "url(#coral)", "--pants": "#603b69" } as React.CSSProperties) : undefined
      }
    >
      {feet.map((foot, i) => (
        <g key={i}>
          {limb(
            add(hips, [sign * (i ? 1 : -1) * s * 0.064, 0]),
            add(foot, [0, -s * 0.079]),
            s,
            sign * 0.65,
            true,
          )}
          <g
            data-foot={i}
            transform={transform(foot, s * 0.00227) + ` scale(${sign} 1) translate(0 -5)`}
            strokeWidth="5"
          >
            <g transform={`rotate(${pose.roll[i]} ${i ? -67 : 32} 5)`}>
              <Shoe />
            </g>
          </g>
        </g>
      ))}
      {arm(0)}
      <g
        transform={`translate(${hips}) rotate(${angle}) scale(${s * 0.00225} ${length / 153})`}
        strokeWidth="5"
      >
        <path
          d="M-66 -155Q-94 -131 -79 -59L-88 -7Q-70 34 79 11Q94 1 79 -42L78 -129Q68 -173 33 -179Z"
          fill="var(--jacket,url(#coat))"
        />
        <path
          d="M-83 -9Q-20 11 84 -9L81 14Q10 31 -81 14Z"
          fill={sister ? "#a53352" : "#136395"}
          strokeWidth="4"
        />
        <path
          d="M-68 -53L-38 -74H17L46 -47V-21H-66Z"
          fill={sister ? "#cf4960" : "#187fa3"}
          stroke="#204679"
          strokeWidth="4"
        />
        <path d="M-67 -52L-44 -66M39 -49L20 -67" stroke="#64d4dd" strokeWidth="4" />
        <path
          d="M-26 -153Q-111 -158 -90 -204Q-74 -231 52 -205Q112 -211 101 -174Q90 -124 -26 -153Z"
          fill="var(--jacket,url(#coat))"
        />
        <path d="M-37 -152L-40 -111M-4 -149L-1 -92" stroke="#fff0af" strokeWidth="7" />
        <path d="M-40 -111v8M-1 -92v9" strokeWidth="9" />
      </g>
      {arm(1)}
      {hands.map(({ wrist, s }, i) => (
        <circle key={i} cx={wrist[0]} cy={wrist[1]} r={s * 0.057} fill="url(#skin)" strokeWidth={s * 0.01} />
      ))}
      <g
        data-face={sister ? "sister" : "hero"}
        transform={
          transform(face, s * 0.00223) +
          ` scale(${sign} 1) rotate(${angle * 0.19 * sign + Math.sin(3 * t) * 1.4 - gaze * 8})`
        }
        strokeWidth="5.6"
      >
        {sister && (
          <g fill="#873747">
            <circle cx="110" cy="-50" r="64" />
            <path d="M78 -112Q110 -135 147 -87L106 -50Z" fill="#ffc142" />
          </g>
        )}
        <Head
          sister={sister}
          t={t}
          turn={turn}
          gaze={gaze}
          emotion={emotion}
          talk={acting?.action === "talk" && frame - acting.frame < 48}
          strain={pose.effort}
        />
        <path
          d="M-128 18Q-120 75 -65 104"
          fill="none"
          stroke="#a1f7ff"
          strokeWidth="7"
          opacity={state.view.place === "hall" ? 0 : state.door * 0.86}
        />
      </g>
    </g>
  );
}
function Fingers({ pose }: { pose: Layout }) {
  return (
    <>
      {pose.hands.map(({ wrist, s, amount }, i) => (
        <g
          key={i}
          data-hand={i}
          transform={transform(wrist, s * 0.00214) + ` scale(${(i ? -1 : 1) * (pose.sister ? -1 : 1)} 1)`}
          strokeWidth="4.5"
        >
          {amount > 0.74 ? (
            <g fill="url(#skin)">
              <path d="M-26 1Q-33 -28 -10 -29Q13 -33 24 -16Q32 -5 27 4L18 4Q14 14 4 5Q-4 15 -11 4Q-22 12 -26 1Z" />
              <path d="M-11 4V-6M4 5V-6M18 4V-5" fill="none" strokeWidth="3" />
              <path d="M26 6Q24 20 8 22Q-7 23 -6 14Q-6 9 5 9H12" strokeWidth="3.6" />
            </g>
          ) : (
            <Hand grip={false} point={pose.acting?.action === "point" && !i} />
          )}
        </g>
      ))}
    </>
  );
}
function Shadows({
  pose,
  state,
  marks,
}: {
  pose: Layout;
  state: Sample;
  marks: Production["assets"]["marks"];
}) {
  function shadow(p: Point, w: number, h: number, opacity: number, key: string) {
    const o = pose.at(p),
      x = pose.at(add(p, [w, 0, 0])),
      y = pose.at(add(p, [0, h, 0]));
    return (
      <circle
        key={key}
        transform={`matrix(${x[0] - o[0]} ${x[1] - o[1]} ${y[0] - o[0]} ${y[1] - o[1]} ${o})`}
        r={1}
        opacity={opacity}
      />
    );
  }
  const [x, y, z] = pose.origin;
  return (
    <g fill="url(#shadow)" stroke="none">
      {pose.plants.map((p, i) => shadow(p, 0.242, 0.193, 1.5, "shoe" + i))}
      {shadow([pose.sister ? -0.656 : 0.797, 0.107, 0], 0.69, 0.32, 0.61, "cast")}
      {state.caseVisible &&
        !pose.sister &&
        shadow(
          [x + 0.08 + z * 0.37, y + 0.045, 0],
          0.515 + z * 0.5,
          0.331 + z * 0.29,
          1.4 - state.lift * 0.85,
          "bag",
        )}
      {state.caseVisible &&
        !pose.sister &&
        marks.case.wheels.map((p, i) => shadow(add([x, y, 0], p), 0.097, 0.073, 1 - state.lift, "wheel" + i))}
    </g>
  );
}
const style: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };
export function Hybrid({ tracks, assets }: Production) {
  const state = sample(tracks, useCurrentFrame());
  const clock = { frame: state.frame, fps: tracks.fps };
  shotMark(clock, state.view.frame / tracks.fps);
  if (state.view.angle === "insert")
    return <Img style={style} src={staticFile("whatif/" + state.view.art + ".webp")} />;
  const pose = layout(assets, state);
  const second = state.view.place === "hall" ? layout(assets, state, true) : null;
  for (const e of tracks.events) {
    const sound = (
      {
        open: "whoosh_soft",
        close: "wood",
        drop: "thump",
        lower: "land",
        grip: "click",
        float: "swish",
        handoff: "click",
      } as Record<string, string>
    )[e.action];
    if (sound) sfx(clock, sound, (["lower", "drop"].includes(e.action) ? e.end : e.frame) / tracks.fps, 0.48);
  }
  const angle = state.view.floorDetail ? "landing" : state.view.angle,
    door = second
      ? 0
      : angle === "track"
        ? pose.step
        : angle === "door"
          ? Math.round(state.door * 20)
          : state.door > 0.5
            ? 20
            : 0;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img
        src={staticFile(`whatif/v2/${angle}-${door}.webp`)}
        style={angle === "door" ? { ...style, transformOrigin: "0 100%", transform: `scale(${pose.framing})` } : style}
      />
      <svg
        key={state.frame}
        viewBox="0 0 1280 720"
        style={style}
        stroke={ink}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <Paint />
        <defs>
          <linearGradient id="coral" x2=".28" y2="1">
            <stop stopColor="#ff9370" />
            <stop offset=".7" stopColor="#e94d54" />
            <stop offset="1" stopColor="#a32c53" />
          </linearGradient>
        </defs>
        {second && <Shadows pose={second} state={state} marks={assets.marks} />}
        {!state.view.solo && <Shadows pose={pose} state={state} marks={assets.marks} />}
        {second && angle !== "hero" && <Actor pose={second} state={state} />}
        {!state.view.solo && angle !== "sister" && <Actor pose={pose} state={state} />}
        {state.caseVisible && <Luggage layout={pose} model={assets.marks.case} />}
        {second && angle !== "hero" && <Fingers pose={second} />}
        {!state.view.solo && angle !== "sister" && <Fingers pose={pose} />}
      </svg>
      {angle === "track" && <Img src={staticFile(`whatif/v2/counter-${pose.step}.webp`)} style={style} />}
    </AbsoluteFill>
  );
}
