import React from "react";
import { Head, Hand, Shoe, type Beat } from "./stage";
import { limb } from "./hybrid";
import type { ScenePose, PlayerPose } from "./hotel-pose";

export const ink = "#251743";
export const tr = (x: number, y: number, s = 1, r = 0) => `translate(${x} ${y}) rotate(${r}) scale(${s})`;
export const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export function Badge() {
  return (
    <g strokeWidth="3">
      <circle r="28" fill="#fffbde" />
      <circle r="23" fill="#76e6ff" stroke="none" />
      <path d="M-24 9L-7-15 1-1 9-9 23 10Q0 34-24 9" fill="#277494" />
      <path d="M-12-7L-7-15-1-4-7-6Z" fill="white" stroke="none" />
      <circle r="4" cy="-11" cx="11" stroke="none" fill="#ffbd36" />
    </g>
  );
}
export function Cap() {
  return (
    <g strokeWidth={6}>
      <path d="M-106 -78Q-121 -149-68-160Q72-191 127-123L99-77Z" fill="url(#uniform)" />
      <path d="M-114-94Q-2-111 101-86L92-66Q-31-87-115-70Z" fill="url(#cuff)" />
      <path d="M-108-82Q-189-77-163-62Q-119-47 48-78Q-47-94-108-82" fill="#283853" />
      <circle cx="-36" cy="-127" r="21" fill="url(#cuff)" />
      <path d="M-36-141V-116M-46-124L-36-115-26-124" strokeWidth="4" fill="none" />
    </g>
  );
}
export function Portrait({
  role,
  t,
  mood = "neutral",
  talk = false,
  effort = false,
  gaze = 0,
  young = false,
  bare = false,
  profile = 0.34,
}: {
  role: string;
  t: number;
  mood?: string;
  talk?: boolean;
  effort?: boolean;
  gaze?: number;
  young?: boolean;
  bare?: boolean;
  profile?: number;
}) {
  const mom = role === "mom",
    gran = role === "gran",
    bram = role === "bram";
  const emotion: Beat["emotion"] =
    mood === "neutral"
      ? "curious"
      : mood === "angry"
        ? "determined"
        : mood === "sad"
          ? "worried"
          : (mood as Beat["emotion"]);
  return (
    <g strokeWidth="7" stroke={ink} strokeLinejoin="round" strokeLinecap="round">
      {(mom || gran) && (
        <g transform={tr(96, -91, young ? 0.65 : 1, Math.sin(t * 4) * 3)}>
          <circle r="62" fill={gran ? "#c4bcd4" : "#873851"} />
          <path d="M-47 0Q-39-48 6-47" stroke={gran ? "white" : "#e07660"} fill="none" />
          <path d="M-36-26Q-5 4 29 21" stroke="#f5ad39" strokeWidth="13" />
          <circle cx="30" cy="20" r="14" fill="url(#cuff)" />
        </g>
      )}
      {bram && [-1, 1].map((k) => <ellipse key={k} cx={k * 126} cy="18" rx="25" ry="35" fill="url(#skin)" />)}
      <Head
        t={t}
        strain={effort ? 1 : 0}
        turn={profile}
        talk={talk}
        emotion={emotion}
        sister={mom || gran}
        gaze={gaze}
      />
      {mom && (
        <>
          <circle cx="116" cy="54" r="11" fill="url(#cuff)" strokeWidth="4" />
          <path d="M91 -70Q117-27 105-7Q137-26 126-61" fill="#91374a" strokeWidth="4" />
        </>
      )}
      {gran && (
        <>
          <path
            d="M-126 -34Q-114-146 11-134Q127-122 134 6Q82-35 62-73Q-4-40-84-52L-45-84Q-108-58-126-34Z"
            fill="url(#shoe)"
          />
          <path d="M4-110L39-120M38-97L72-100" stroke="white" strokeWidth="8" />
          <g
            fill="none"
            stroke="#762f5f"
            strokeWidth="5"
            transform={tr(-31 - 44 * (profile - 0.34), 7 + 20 * gaze)}
          >
            {[-1, 1].map((k) => (
              <ellipse key={k} cx={k * 47} rx="37" ry="39" />
            ))}
            <path d="M-9 1Q0-7 10 1 M84 0L144-20" />
          </g>
        </>
      )}
      {bram && !young && (
        <>
          <path
            d="M-35 39Q-51 24-81 40Q-95 47-110 41Q-92 74-35 51Q-4 66 30 44Q8 46-9 35Q-25 30-35 39"
            fill="#71435b"
            strokeWidth="4"
          />
          {!bare && <Cap />}
        </>
      )}
    </g>
  );
}
export function Shadow({ x, y, w, h = 22 }: { x: number; y: number; w: number; h?: number }) {
  return <ellipse cx={x} cy={y} rx={w} ry={h} fill="url(#shadow)" stroke="none" />;
}
export function Body({ a, s, part }: { a: PlayerPose; s: ScenePose; part: "body" | "hands" | "head" }) {
  const { face, role, size: k, sign, hip, top, feet, hands, shoulders } = a;
  const { t, m, j, beat } = s;
  const mom = role === "mom",
    gran = role === "gran",
    bram = role === "bram",
    kid = role === "kid";
  const coat = mom ? "url(#rose)" : bram ? "url(#uniform)" : gran ? "url(#grape)" : "url(#coat)";
  const base = {
    "--jacket": coat,
    "--seam": kid ? "#75e5fb" : mom ? "#ff9474" : bram ? "#7c9bd4" : "#efa3fa",
  } as React.CSSProperties;
  const angle = (Math.atan2(top[0] - hip[0], hip[1] - top[1]) * 180) / Math.PI,
    len = Math.hypot(top[0] - hip[0], top[1] - hip[1]);
  const arm = (n: number) => limb(shoulders[n], hands[n].point, k * 375, -sign * (n ? 0.66 : 0.42));
  const outfit = tr(...top, k, angle) + ` scale(${sign} ${len / k / 154})`;
  if (part === "hands")
    return (
      <g style={base}>
        {!s.board && arm(1)}
        {hands.map(({ point, pointing, anchor }, i) => (
          <g
            key={i}
            transform={tr(...point, k * 1.13, pointing ? Math.sin(t * 7) * 6 : 0) + ` scale(${sign} 1)`}
          >
            <Hand point={!!pointing} grip={!!anchor || a.effort} />
          </g>
        ))}
      </g>
    );
  if (part === "head")
    return (
      <g transform={tr(...face, k, a.headTilt) + ` scale(${sign} 1)`}>
        <Portrait
          role={role}
          t={t + (a.active ? 0 : 0.463)}
          talk={a.talk}
          mood={a.mood}
          effort={a.effort}
          gaze={a.gaze}
          profile={
            s.angle === "face"
              ? 0.095
              : Math.min(0.67, 0.28 + Math.sin(t * 3) * 0.067 + (s.cast.length > 1 ? 0.206 : 0))
          }
          young={s.memory}
          bare={bram && ((j === 35 && m === "gust") || (j === 54 && m !== "wheel" && m !== "stuck"))}
        />
        {kid && m === "squash" && j < 6 && (
          <g transform={tr(87, 62, 0.91, -16)}>
            <Badge />
          </g>
        )}
        {kid && s.terrace && m === "soaked" && (
          <g transform={tr(12, -125, 1, 7 + beat * 5)}>
            <path d="M-44 0L-33-94H33L44 0Z" fill="#e6ffff" fillOpacity=".76" strokeWidth={5} />
            <path d="M-39-4Q0-23 39-4Z" fill="#ffd141" />
            <ellipse cy="-92" rx="34" ry="7" fill="#98d5ff" strokeWidth={4} />
            <circle cx="44" cy="-17" r="21" fill="#ffda2c" stroke="#fffde7" strokeWidth={5} />
          </g>
        )}
        {kid && m === "sugar" && (
          <g fill="white" strokeWidth="3">
            <path d="M-121-57Q-126-123-76-117Q-73-157-25-139Q7-175 38-140Q93-148 98-110Q130-114 122-59Q84-103 77-68Q62-51 32-77Q-17-65-56-81Q-108-91-121-57Z" />
          </g>
        )}
      </g>
    );
  return (
    <g style={base} strokeWidth={6}>
      {arm(0)}
      {s.board && arm(1)}
      {feet.map((foot, i) => (
        <g key={i}>
          {limb(
            [hip[0] + (i ? 1 : -1) * k * 29, hip[1] - 12],
            [foot[0], foot[1] - 31 * k],
            k * 379,
            sign * (i ? 0.74 : 0.52),
            true,
          )}
          <g transform={tr(...foot, k) + ` scale(${sign} 1)`}>
            <Shoe />
          </g>
        </g>
      ))}
      <g transform={outfit}>
        <path
          d="M-72 9Q-60-33 0-31Q78-34 78 33L92 147Q71 179-4 176Q-68 175-89 145Z"
          fill={coat}
          strokeWidth="9"
        />
        <path d="M-84 136Q-6 157 89 139" fill="none" strokeWidth="7" opacity=".65" />
        {mom ? (
          <g>
            <path
              d="M-43-5L-59 58L-91 171Q-53 191 72 177L41 54L34-10L14-8L19 24H-23L-20-4Z"
              fill="url(#shoe)"
              strokeWidth="5"
            />
            <path d="M-59 85H19V123Q-23 151-59 120Z" fill="white" strokeWidth="5" />
          </g>
        ) : bram ? (
          <g fill="url(#cuff)">
            <path d="M-42 0L-19 56L15 2M-19 56V161" fill="none" />
            {[72, 104, 136].map((y) => (
              <circle key={y} cx="-1" cy={y} r="6" strokeWidth="3" />
            ))}
            <path d="M17 39L52 44V69L35 78L17 68Z" strokeWidth="4" />
          </g>
        ) : gran ? (
          <>
            <path d="M-65-1Q-35 63 53 6" fill="none" strokeWidth="16" stroke="white" strokeDasharray="1 18" />
            <circle cy="45" r="15" fill="url(#cuff)" />
          </>
        ) : (
          <>
            <path d="M-75 87L-45 68H13L48 106L40 130H-72Z" fill="#097c9f" strokeWidth="4" />
            <path d="M-34-6L-41 58M8-5L12 61" stroke="#fff4da" strokeWidth="7" />
            <path d="M-81-34Q10-10 75-47Q125-30 92 19Q24 42-64 17Z" fill="url(#coat)" />
          </>
        )}
      </g>
      {gran && m !== "hold" && m !== "hook" && (
        <g transform={tr(hip[0] + sign * 95, hip[1], 1, 5)}>
          <path
            d="M0-92q24 0 24-19q0-17-24-17q-17 1-17 29v178"
            stroke="#3a1637"
            fill="none"
            strokeWidth="10"
          />
          <path d="M-55-69L-18 86L22-69L-11-57L-29-68Z" fill="url(#rose)" />
        </g>
      )}
    </g>
  );
}
