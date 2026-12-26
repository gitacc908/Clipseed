// Tiny Cinema (style id tinycinema): narrated shorts made of directed 3D scenes, on the director skill's stage.
import { useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { sfx, shotMark } from "../kit/sfx";
import { timeScenes, type CinemaShot } from "../../shared/tinycinema";
import sounds from "../../shared/tinycinema-sounds.json";
import { compile, open } from "./skill";

export type { CinemaShot };

const BLUR = 6; // pictures averaged into a frame while something moves fast
const LEVEL = 4; // every baked sound is equally loud and quiet; this puts the skill's full hit just under the voice
const ALIAS: Record<string, string> = { swoosh: "whoosh", swish: "air", boom: "hit", bell: "chime", ding: "chime", clock: "tick", ignite: "spark", wing: "flutter" };

/** Words are painted on a canvas, which would keep a fallback font, so the first frame waits for the real one. */
function useFont() {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const handle = delayRender("Inter font");
    new FontFace("Inter", `url('${staticFile("fonts/Inter.ttf")}')`, { weight: "100 900" }).load()
      .then((f) => { document.fonts.add(f); setReady(true); continueRender(handle); });
  }, []);
  return ready;
}

export const TinyCinema: FC<BaseProps & { shots: CinemaShot[] }> = ({ shots, ...props }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), clock = { frame, fps }, now = frame / fps;
  const box = useRef<HTMLDivElement>(null), set = useRef<{ i: number; stage: ReturnType<typeof open> } | null>(null);
  const ready = useFont();
  const timed = useMemo(() => timeScenes(shots, props.segments, props.durationInSeconds), [shots, props.segments, props.durationInSeconds]);
  const films = useMemo(() => shots.map((s, i) => compile(s, shots[0].world ?? "", { at: timed[i].at, d: timed[i].end - timed[i].start }, fps)), [shots, timed, fps]);
  let active = 0;
  timed.forEach((s, i) => { if (now >= s.start - 1e-6) active = i; });

  useLayoutEffect(() => {
    if (!ready || !box.current) return;
    if (set.current?.i !== active) {
      set.current?.stage.close();
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "width:100%;height:100%;display:block";
      box.current.replaceChildren(canvas);
      set.current = { i: active, stage: open(films[active], canvas) };
    }
    set.current.stage.seek(now - timed[active].start, { blur: BLUR });
  }, [ready, active, now, films, timed]);

  timed.forEach((s, i) => {
    shotMark(clock, s.start);
    for (const c of films[i].cues) {
      const name = ALIAS[c.s] ?? c.s, sound = (sounds as Record<string, { db: number; sync: Record<string, number> }>)[name];
      if (!sound) continue;
      const pitch = (c.pitch ?? 1) < 0.9 ? "lo" : (c.pitch ?? 1) > 1.12 ? "hi" : "mid";
      sfx(clock, `cine_${name.replaceAll("-", "_")}_${pitch}`, Math.max(0, s.start + c.t - sound.sync[pitch]), LEVEL * 10 ** ((sound.db + (c.db ?? 0)) / 20));
    }
  });
  return <AbsoluteFill ref={box} style={{ background: "#04060a" }} />;
};
