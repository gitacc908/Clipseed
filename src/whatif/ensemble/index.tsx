import { basketMotion, Scenery } from "./scenery";
import { soundtrack } from "../../../shared/whatif-foley";
import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import type { Score } from "../../../shared/whatif-ensemble";
import { shotMark, ambient, sfx } from "../../kit/sfx";
import { PaintHotel } from "../hotel";
import { Badge, ink, seq, tr } from "../hotel-actors";
import { framing } from "./camera";
import { prop, badgePoint, behindCast } from "./sampler";
import { House, StageLighting } from "./theater";
import { Ropeway } from "./ropeway";
import { Lighting, Seascape, Shore } from "./light";
import { Letter, SetPieces, Served, CabinGate } from "./machinery";
import { Player } from "./acting";

export function Performance({ tracks }: { tracks: Score }) {
  const frame = useCurrentFrame(),
    f = framing(tracks, frame);
  const { s, plate, dx, dy, zoom, plane, angle } = f;
  const { w, t, view, e } = s;
  const clock = { fps: tracks.fps, frame };
  const { kit, weather, memory, place } = w.scene;
  const rain = weather === "rain";
  const outside = ["vista", "coast", "cable"].includes(angle);
  const reverse = angle === "house";
  const duskAmount = f.dark * (outside ? 1 : 1 - w.glow * 0.4);
  const light = memory
    ? "#f19a3a"
    : rain || weather === "night"
      ? "#101041"
      : weather === "gold"
        ? "#ff903a"
        : "#504978";
  const actors = f.actors;
  const basket = basketMotion(f);
  const load = prop(s);
  const armSide = angle === "shoulder" ? f.listener.side : "";
  const world = plane(640);
  const effects = React.useMemo(() => soundtrack(tracks), [tracks]);
  for (const cue of effects.get(frame) ?? []) {
    if (cue.bed) ambient(clock, cue.name, true, cue.level);
    else sfx(clock, cue.name, frame / tracks.fps, cue.level, cue.pan);
  }
  if (view.holdFrom === undefined) shotMark(clock, view.frame / tracks.fps);
  const paint: React.CSSProperties = {
    position: "absolute",
    width: "100%",
    height: "100%",
    transformOrigin: "0 0",
    transform: `translate(${dx / 12.8}%,${dy / 7.2}%) scale(${zoom})`,
    filter: memory ? "sepia(.7)" : undefined,
  };
  const layer = (name: string) =>
    actors.map((h) => (
      <g
        key={h.side}
        transform={
          h.side === "partner" && f.cabinDepth > 0
            ? tr(h.a.x, 428, 1 - f.cabinDepth * 0.15) + tr(-h.a.x, -428)
            : undefined
        }
      >
        <g
          transform={
            name === "head"
              ? tr(...h.head) +
                " scale(" +
                f.headScale +
                " " +
                1 / f.headScale +
                ")" +
                tr(-h.head[0], -h.head[1])
              : undefined
          }
        >
          <Player
            actor={h}
            s={s}
            layer={name}
            reverse={reverse || h.side === armSide}
          />
        </g>
        {name === "body" && h.side === "hero" && w.bag.sticker >= 0.98 && (
          <g transform={tr(...badgePoint(w.bag, h.head, h.scale), 0.93, -33)}>
            <Badge />
          </g>
        )}
      </g>
    ));
  return (
    <AbsoluteFill style={{ background: "#252042", overflow: "hidden" }}>
      <Img src={staticFile("whatif/" + plate)} style={paint} />
      {f.blend && (
        <Img
          src={staticFile("whatif/" + f.blend.root + ".webp")}
          style={{ ...paint, opacity: f.blend.weight }}
        />
      )}
      {f.dark > 0 && (
        <Img
          src={staticFile("whatif/" + f.moon)}
          style={{
            ...paint,
            opacity: duskAmount,
            ...(w.scene.design?.backdrop
              ? { filter: "brightness(.37) saturate(.66) hue-rotate(12deg)" }
              : {}),
          }}
        />
      )}
      {f.blend && f.dark > 0 && (
        <Img
          src={staticFile("whatif/" + f.blend.root + "-night.webp")}
          style={{ ...paint, opacity: f.blend.weight * duskAmount }}
        />
      )}
      {basket && (
        <Img
          src={staticFile("whatif/" + (f.dark > 0.5 ? f.moon : plate))}
          style={{
            ...paint,
            maskImage: basket.maskImage,
            transform: paint.transform + ` translateY(${basket.offset / 7.2}%)`,
          }}
        />
      )}
      {angle === "coast" && (
        <Img
          src={staticFile(
            "whatif/v2/cliff/coastlit" +
              (duskAmount > 0.5 ? "-night" : "") +
              ".webp",
          )}
          style={{ ...paint, opacity: w.glow }}
        />
      )}
      <svg
        style={{ position: "relative" }}
        width="100%"
        height="100%"
        viewBox="0 0 1280 720"
        fill="none"
        stroke={ink}
        strokeWidth="6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <PaintHotel />
        <Lighting f={f} />
        {angle === "ceiling" ? null : angle === "cable" ? (
          <Ropeway f={f} large />
        ) : angle === "coast" ? (
          <Shore f={f} />
        ) : angle === "vista" ? (
          <Seascape f={f} />
        ) : (
          <>
            <g transform={tr(dx, dy, zoom)}>
              {reverse && (
                <House
                  raised={w.curtain}
                  opening={e.action === "curtain"}
                  live={w.curtain > 0}
                />
              )}
              {place === "stage" && w.curtain > 0 && !reverse && (
                <StageLighting level={w.curtain} />
              )}
              {(memory || (weather !== "sun" && weather !== "night")) && (
                <rect
                  width={1280}
                  height={720}
                  stroke="none"
                  fill={light}
                  opacity={
                    memory
                      ? 0.36
                      : rain
                        ? 0.64
                        : weather === "night"
                          ? 0.74 - w.glow * 0.46
                          : 0.21
                  }
                />
              )}
              {rain && !memory && (
                <path
                  d={seq(155)
                    .map((i) => {
                      const y = (i * 139 + t * (720 + (i % 4) * 64)) % 870;
                      return `M${((i * 221 + 1620 - y * 0.36) % 1570) - 138} ${y - 89}l-13 34`;
                    })
                    .join(" ")}
                  stroke="#bcf4ff"
                  strokeWidth="3"
                  opacity=".42"
                />
              )}
              <Scenery f={f} />
              <g transform={world}>
                <SetPieces f={f} layer="far" />
                {behindCast(w) && <SetPieces f={f} layer="prop" />}
                {kit === "lantern" && w.glow > 0 && (
                  <ellipse
                    cx={load[0]}
                    cy="617"
                    rx="320"
                    ry="76"
                    stroke="none"
                    fill="url(#halo)"
                    opacity={w.glow * 0.82}
                  />
                )}
                {layer("shadow")}
                <g
                  style={{
                    filter:
                      f.dark > 0
                        ? `brightness(${1 - f.dark * (0.37 - 0.31 * w.glow)})`
                        : undefined,
                  }}
                >
                  {layer("body")}
                </g>
                {w.scene.design?.object && layer("sleeves")}
                {!behindCast(w) && <SetPieces f={f} layer="prop" />}
                {kit === "doors" && <CabinGate f={f} />}
                <Letter f={f} />
                {layer("hands")}
                {kit === "tray" && w.served > 0.01 && <Served f={f} />}
                {layer("head")}
              </g>
            </g>
            {f.near && (
              <g
                transform={
                  tr(f.near.x, f.near.y, f.near.scale) +
                  tr(-f.listener.head[0], -f.listener.head[1])
                }
              >
                <Player actor={f.listener} s={s} layer="body" reverse />
                <Player actor={f.listener} s={s} layer="head" reverse />
              </g>
            )}
          </>
        )}
      </svg>
    </AbsoluteFill>
  );
}
