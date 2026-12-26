import { useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { sfx, shotMark } from "../kit/sfx";
import type { ScienceShot } from "../../shared/flatscience";
import { timeScience } from "./timing";
import { frameAt } from "./scene";

export type { ScienceShot };

export const FlatScience: FC<BaseProps & { shots: ScienceShot[] }> = ({ shots, segments, durationInSeconds }) => {
  const frame = useCurrentFrame(),
    { fps, width, height } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const timed = useMemo(() => timeScience(shots, segments), [shots, segments]);
  useLayoutEffect(() => {
    const handle = delayRender("Flat Science · Inter");
    const font = new FontFace("Inter", `url('${staticFile("fonts/Inter.ttf")}')`, { weight: "100 900" });
    font
      .load()
      .then((face) => {
        document.fonts.add(face);
        setReady(true);
        continueRender(handle);
      })
      .catch(cancelRender);
    return () => {
      document.fonts.delete(font);
    };
  }, []);
  useLayoutEffect(() => {
    if (ready) frameAt(canvas.current!.getContext("2d")!, timed, frame / fps, durationInSeconds);
  }, [ready, timed, frame, fps, durationInSeconds]);
  for (const { start, shot, cue, change } of timed) {
    shotMark({ frame, fps }, start);
    if (start && change) sfx({ frame, fps }, "whoosh_soft", start, 0.31);
    if (shot.sound) sfx({ frame, fps }, shot.sound, cue, 0.42);
  }
  return (
    <AbsoluteFill style={{ background: "#0b1026" }}>
      <canvas width={width} height={height} ref={canvas} />
    </AbsoluteFill>
  );
};
