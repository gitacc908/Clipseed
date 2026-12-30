// Toon Tales (style id toontales): narrated 3D cartoon films made from data. Studio draws the film on the graphics card with
// src/toontales/worker.js; this component plays the same film in a page, for previews.
import { useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { loadScenery } from "../lifearc/scenery.js";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import type { ToonShot } from "../../shared/toontales";
import { createFilm } from "./film.js";

export type { ToonShot };
type Film = { dispose(): void; E: { ren: { dispose(): void; forceContextLoss(): void } }; render(t: number, o?: { most?: number }): HTMLCanvasElement };
const W = 1280, H = 720;

export const ToonTales: FC<BaseProps & { shots: ToonShot[] }> = ({ shots, ...props }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), canvas = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState<ToonShot[] | null>(null);
  useLayoutEffect(() => {
    const handle = delayRender("Loading the film artwork and fonts");
    let active = true, pending = true;
    const fonts = Promise.all([["Archivo Black", "ArchivoBlack"], ["Dela Gothic One", "DelaGothicOne"], ["Fredoka", "Fredoka"], ["Patrick Hand SC", "PatrickHandSC"], ["Luckiest Guy", "LuckiestGuy"]].map(([n, f]) => new FontFace(n, `url('${staticFile(`fonts/${f}.ttf`)}')`).load().then((x) => document.fonts.add(x))));
    Promise.all([fonts, loadScenery(shots[0]?.film, (id: string) => staticFile("lifearc/" + id + ".webp"))])
      .then(() => { if (active) { setReady(shots); pending = false; continueRender(handle); } })
      .catch((error) => { if (active) cancelRender(error); });
    return () => { active = false; if (pending) continueRender(handle); };
  }, [shots]);
  const film = useMemo<Film | null>(() => (ready === shots ? createFilm([W, H], { shots, segments: props.segments, duration: props.durationInSeconds }) : null), [ready, shots, props.segments, props.durationInSeconds]);
  useLayoutEffect(() => () => { film?.dispose(); film?.E.ren.dispose(); film?.E.ren.forceContextLoss(); }, [film]);
  useLayoutEffect(() => { if (film) canvas.current?.getContext("2d")?.drawImage(film.render(frame / fps, { most: 4 }), 0, 0); }, [film, frame, fps]);
  return <AbsoluteFill style={{ background: "#10131a" }}><canvas ref={canvas} width={W} height={H} style={{ width: "100%", height: "100%" }} /></AbsoluteFill>;
};
