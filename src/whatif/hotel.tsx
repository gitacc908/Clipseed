import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { shotMark, sfx, ambient } from "../kit/sfx";
import { hotelPlate, type HotelTracks } from "../../shared/whatif-hotel";
import { Paint } from "./stage";
import { hotelPose, type ScenePose } from "./hotel-pose";
import { Body, ink, seq, Shadow, tr } from "./hotel-actors";
import { Objects } from "./hotel-props";
import { Bay } from "./hotel-bay";

const colors = {
  rose: ["#ff9666", "#ed493a", "#aa203e"],
  grape: ["#e693e7", "#a756ad", "#512f73"],
  uniform: ["#6284ad", "#344566", "#232344"],
  oak: ["#ffc378", "#b96239", "#783641"],
  steel: ["#f5fcff", "#91b1c8", "#415174"],
  gold: ["#fff797", "#ffbb14", "#bd5033"],
  day: ["#36aee8", "#7ae2ff", "#ffebc0"],
  dusk: ["#5362a4", "#72b9dc", "#f8c88b"],
  thunder: ["#151540", "#55527d", "#db92b9"],
  cliff: ["#cc8454", "#935251", "#442e4d"],
  deep: ["#384876", "#182b59", "#111437"],
  ocean: ["#47e2ed", "#1c92bb", "#1c5085"],
};
export function PaintHotel() {
  return (
    <>
      <Paint />
      <defs>
        {Object.entries(colors).map(([id, c]) => (
          <linearGradient key={id} id={id} x2=".17" y2="1">
            <stop stopColor={c[0]} />
            <stop offset=".54" stopColor={c[1]} />
            <stop offset="1" stopColor={c[2]} />
          </linearGradient>
        ))}
        <radialGradient id="halo">
          <stop stopColor="#fff7db" />
          <stop offset="1" stopColor="#ffce60" stopOpacity="0" />
        </radialGradient>
      </defs>
    </>
  );
}
function Air({ s }: { s: ScenePose }) {
  const { storm, t, terrace, beat, m, play, churnX, churnY } = s;
  return (
    <g stroke="none" fill="none">
      {storm && (
        <path
          d={seq(123)
            .map((i) => {
              const f = (i * 127 + t * (670 + (i % 3) * 69)) % 840;
              return `M${((i * 413 + 1500 - f * 0.38) % 1520) - 126} ${f - 70}l-13 32`;
            })
            .join(" ")}
          stroke="#9ae6ff"
          strokeWidth="3.4"
          opacity=".56"
        />
      )}
      {terrace && (
        <g stroke="#fffcdd" opacity=".86" strokeWidth="4">
          {seq(9).map((i) => (
            <path
              key={i}
              d={`M${((t * 490 + i * 367) % 1630) - 340} ${98 + i * 56}q55 -24 117 ${beat * 6 - 12}t124-17`}
            />
          ))}
        </g>
      )}
      {m === "sugar" &&
        seq(38).map((i) => (
          <circle
            key={i}
            r={3 + (i % 6) * 2}
            cx={churnX + Math.cos(i * 4.23) * play * 518}
            cy={churnY + play * play * 443 - play * (369 + (i % 7) * 93)}
            fill="#fffbfa"
          />
        ))}
    </g>
  );
}
const sounds: Record<string, string> = {
  squash: "thump",
  knock: "wood",
  jam: "wood",
  spin: "swish",
  sugar: "whoosh",
  churn: "wood",
  wobble: "swish2",
  soaked: "plop",
  freeze: "tick",
  gust: "whoosh_soft",
  dock: "land",
  burst: "tear",
  bricks: "thump",
  journal: "paper",
  photo: "flip",
  book: "pencil",
  radio: "click",
  blackout: "boom_low",
  spring: "slam",
  hook: "key",
  brake: "hit",
  wheel: "wood",
  stuck: "tick",
  rescue: "wood",
  hug: "flap",
  reveal: "swish",
  hoist: "whoosh_soft",
  plug: "pop",
  run: "step3",
  walk: "step1",
  carry: "step2",
};
function mix(s: ScenePose, tracks: HotelTracks) {
  const clock = { fps: tracks.fps, frame: s.frame },
    at = s.view.frame / tracks.fps;
  shotMark(clock, at);
  const prior = tracks.views[s.i - 1]?.hotel;
  const bell = s.bell || /\bding\b/i.test(s.h.line);
  if (bell && s.taps) {
    const duration =
      ((tracks.views[s.i + 1]?.frame ?? s.view.frame + tracks.fps * 1.35) - s.view.frame) / tracks.fps;
    const offset = (s.h.line.toLowerCase().indexOf("ding") / s.h.line.length) * duration;
    for (let j = 0; j < s.taps; j++)
      sfx(clock, "bell", at + offset + ((duration - offset) * j) / s.taps, 0.63);
  }
  if (prior?.move !== s.m && sounds[s.m]) sfx(clock, sounds[s.m], at, s.m === "blackout" ? 0.61 : 0.42);
  if (s.set === "bay" && prior?.set !== "bay") sfx(clock, "whoosh_soft", at, 0.3);
  ambient(clock, "amb_wind", s.set === "bay" || s.terrace, 0.27);
  ambient(clock, "amb_rain", s.storm, 0.34);
}
export function Hotel({ tracks }: { tracks: HotelTracks }) {
  const frame = useCurrentFrame(),
    { durationInFrames } = useVideoConfig();
  const s = hotelPose(tracks, frame, durationInFrames);
  const { cast, storm, zoom, dx, dy, floor, view, h } = s;
  const file = hotelPlate(view);
  mix(s, tracks);
  return (
    <AbsoluteFill style={{ background: "#322443", overflow: "hidden" }}>
      {file && (
        <Img
          src={staticFile("whatif/" + file)}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            transformOrigin: "0 0",
            transform: `translate(${dx / 12.8}%,${dy / 7.2}%) scale(${zoom})`,
          }}
        />
      )}
      <svg
        style={{ position: "relative" }}
        viewBox="0 0 1280 720"
        width="100%"
        height="100%"
        stroke={ink}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <PaintHotel />
        {file ? (
          <g transform={tr(dx, dy, zoom)}>
            {h.weather !== "sun" && (
              <rect
                width="1280"
                height="720"
                fill={s.memory ? "#e7a358" : storm ? "#10113f" : h.weather === "gold" ? "#ffab5e" : "#534480"}
                opacity={s.memory ? 0.39 : storm ? 0.65 : h.weather === "gold" ? 0.21 : 0.26}
                stroke="none"
              />
            )}
            {s.m === "blackout" && (
              <rect width="1280" height="720" fill="#181439" opacity={s.hit * 0.46} stroke="none" />
            )}
            <Air s={s} />
            {s.terrace && s.drinks && (
              <g stroke="#9f6955" strokeWidth="3">
                <rect x="-10" y={floor - 8} width="1300" height="80" fill="#d1976a" />
                <rect x="-8" y={floor - 12} width="1296" height="20" fill="#ffefc4" />
                {seq(10).map((i) => (
                  <path key={i} d={`M${i * 134} ${floor + 8}v67`} />
                ))}
              </g>
            )}
            {s.dock && s.wheeling && (
              <g>
                <rect x="517" y={floor - 5} width="495" height="34" fill="url(#oak)" rx="9" />
                <path d={`M547 ${floor}h410`} stroke="#97d1e8" strokeWidth="6" />
              </g>
            )}
            {cast.map((a) => (
              <g key={a.role}>
                <Shadow x={a.hip[0]} y={floor} w={175} h={26} />
                {a.feet.map(([x, y], i) => (
                  <Shadow key={i} x={x} y={Math.max(y, floor - 4)} w={69} h={12} />
                ))}
              </g>
            ))}
            {cast.map((a) => (
              <Body key={a.role} part="body" a={a} s={s} />
            ))}
            <Objects s={s} />
            {cast.map((a) => (
              <Body key={a.role} part="hands" a={a} s={s} />
            ))}
            {cast.map((a) => (
              <Body key={a.role} part="head" a={a} s={s} />
            ))}
          </g>
        ) : (
          <>
            <Bay s={s} />
          </>
        )}
      </svg>
    </AbsoluteFill>
  );
}
