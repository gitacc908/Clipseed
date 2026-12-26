// Atlas Toons: narrated vertical 3D cartoons, built and filmed in Three.js (the atlas-toons skill's toolkit), cut on the spoken words.
import { useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { sfx, shotMark } from "../kit/sfx";
import { captionsOf, SOUNDS, timeScenes, type AtlasShot } from "../../shared/atlastoons";
import { createEngine } from "./engine.js";

export type { AtlasShot };

const FONTS = [["Archivo Black", "ArchivoBlack.ttf", "400"], ["Inter Atlas", "Inter.ttf", "900"]];
/** Canvas text drawn before its font loads would keep the fallback, so the first frame waits. */
function useFonts() {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const handle = delayRender("Atlas Toons fonts");
    Promise.all(FONTS.map(([name, file, weight]) => new FontFace(name, `url('${staticFile("fonts/" + file)}')`, { weight }).load()))
      .then((faces) => { faces.forEach((f) => document.fonts.add(f)); setReady(true); continueRender(handle); }).catch(cancelRender);
  }, []);
  return ready;
}

export const AtlasToons: FC<BaseProps & { shots: AtlasShot[] }> = ({ shots, segments, durationInSeconds }) => {
  const frame = useCurrentFrame(), { fps, width, height } = useVideoConfig(), clock = { frame, fps }, ready = useFonts();
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<ReturnType<typeof createEngine> | null>(null), film = useRef<unknown[] | null>(null);
  const timed = useMemo(() => timeScenes(shots, segments, durationInSeconds), [shots, segments, durationInSeconds]), captions = useMemo(() => captionsOf(segments), [segments]);
  useLayoutEffect(() => {
    if (!ready || !canvas.current) return;
    engine.current ??= createEngine(canvas.current);
    film.current ??= timed.map((s, i) => ({ ...s, make: engine.current!.compile(shots[0].world ?? "", shots[i].draw) }));
    engine.current.expose(film.current, captions, frame / fps);
  }, [ready, frame, fps, shots, timed, captions]);
  timed.forEach((s, i) => {
    s.cuts.forEach((c, n) => { shotMark(clock, s.start + c); if (i + n) sfx(clock, n ? "swish" : "whoosh_soft", Math.max(0, s.start + c - 0.08), n ? 0.22 : 0.3); });
    for (const c of shots[i].cues) if (c.sound) sfx(clock, c.sound, s.start + s.at[c.id], SOUNDS[c.sound] * 0.85);
  });
  return <AbsoluteFill style={{ background: "#0f0523" }}><canvas ref={canvas} width={width} height={height} style={{ width: "100%", height: "100%", display: "block" }} /></AbsoluteFill>;
};
