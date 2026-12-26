// Deep Dive (style id kutzergast): narrated 2.5D science films drawn in Canvas code (the kutzergast skill's engine), timed by the spoken words.
import { useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { ambient, sfx, shotMark } from "../kit/sfx";
import { SOUNDS, timeShots, type KutzShot } from "../../shared/kutzergast";
import { createEngine, H, W } from "./engine.js";

export type { KutzShot };

const CUT_SOUND: Record<string, [string, number]> = { dive: ["whoosh", 0.6], pull: ["whoosh_soft", 0.6], whip: ["swish", 0.7], flash: ["boom_low", 0.8] };

/** The film's font. Canvas text drawn before it loads would keep the fallback, so the first frame waits for it. */
function useFont() {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const handle = delayRender("Nunito font");
    const face = new FontFace("Nunito", `url('${staticFile("fonts/Nunito.ttf")}')`, { weight: "200 1000" });
    face.load().then((f) => { document.fonts.add(f); setReady(true); continueRender(handle); });
  }, []);
  return ready;
}

export const Kutzergast: FC<BaseProps & { shots: KutzShot[] }> = ({ shots, ...props }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), clock = { frame, fps };
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<ReturnType<typeof createEngine> | null>(null);
  const ready = useFont();
  const timed = useMemo(() => timeShots(shots, props.segments, props.durationInSeconds), [shots, props.segments, props.durationInSeconds]);
  const drawn = useRef<unknown[] | null>(null);
  useLayoutEffect(() => {
    if (!ready || !canvas.current) return;
    engine.current ??= createEngine(canvas.current);
    drawn.current ??= shots.map((s) => engine.current!.compile(shots[0].world ?? "", s.draw));
    engine.current.expose(timed.map((s, i) => ({ ...s, draw: drawn.current![i] })), frame / fps);
  }, [ready, frame, fps, shots, timed]);
  timed.forEach((s, i) => {
    shotMark(clock, s.start);
    const cut = s.enter && CUT_SOUND[s.enter.kind];
    if (cut) sfx(clock, cut[0], Math.max(0, s.start - 0.1), cut[1]);
    for (const c of shots[i].cues) if (c.sound) sfx(clock, c.sound, s.start + s.at[c.id], SOUNDS[c.sound]);
    if (shots[i].ambience) ambient(clock, shots[i].ambience!, frame / fps >= s.start && frame / fps < s.end, 0.3);
  });
  return (
    <AbsoluteFill style={{ background: "#110a43" }}>
      <canvas ref={canvas} width={W} height={H} style={{ width: "100%", height: "100%", display: "block" }} />
    </AbsoluteFill>
  );
};
