// Ink Stage: hand-inked puppet films on a small theatre stage, cut to the narrator's words. The film is data; stage.js draws it.
import { useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { ambient, sfx, shotMark } from "../kit/sfx";
import { cueTime } from "../../shared/whatif";
import { buildOf, outdoors, spread, type InkShot, type TimedView } from "../../shared/inkstage";
import { draw, prepare, viewAt } from "./stage.js";
import { beats } from "./inserts.js";

export type { InkShot };
type Film = ReturnType<typeof prepare>;
const W = 1920, H = 1080;
const FONTS: [string, string][] = [["Patrick Hand SC", "PatrickHandSC"], ["Nunito", "Nunito"], ["Zen Kaku Gothic New", "ZenKakuGothicNew-Black"]];
const POSE_SOUND: Record<string, [string, number, number]> = { fall: ["thump", 0.42, 0.5], jump: ["swish", 0.05, 0.3], throw: ["swish2", 0.28, 0.35], kick: ["hit", 0.24, 0.35], cheer: ["pop", 0, 0.2], push: ["cine_slide_mid", 0, 0.25], hammer: ["wood", 0.4, 0.3], bow: ["whoosh_soft", 0.05, 0.25], hands_up: ["swish", 0, 0.25], point: ["swish", 0, 0.2], type: ["typekey", 0.1, 0.25], write: ["pencil", 0.1, 0.3] };
const INSERT_SOUND: Record<string, [string, number]> = { note: ["pencil", 0.22], plan: ["marker", 0.22], phone: ["blip", 0.26], counter: ["flap", 0.35], clock: ["tick", 0.4], news: ["paper", 0.4], chart: ["marker", 0.3], closeup: ["swish", 0.28], card: ["stamp", 0.35] };
const MARK_SOUND: Record<string, string> = { exclaim: "pop2", question: "huh", idea: "idea", anger: "pop2", hearts: "pop", dizzy: "pop" };
const LIGHT_SOUND: Record<string, [string, number]> = { dark: ["cine_power_down_mid", 0.35], spot: ["if_board", 0.3], alarm: ["if_alarm", 0.22], flicker: ["cine_spark_mid", 0.25], room: ["click", 0.4], dim: ["click", 0.4] };

function sounds(film: Film, view: TimedView, clock: { frame: number; fps: number }) {
  const at = view.frame0 / clock.fps, end = view.frame1 / clock.fps, length = end - at, seg = film.segments[view.passage], place = film.places[view.place ?? ""];
  const when = (cue: { phrase: string; occurrence: number }) => Math.max(at, cueTime(seg, cue)), play = (name: string, t: number, vol: number) => { if (t < end) sfx(clock, name, t, vol); };
  shotMark(clock, at);
  if (view.insert) { const [name, vol] = INSERT_SOUND[view.insert.kind]; for (const b of beats(view.insert, length)) play(name, at + b, vol); return; }
  if (view.past) play("shutter", at, 0.3);
  if (view.say) play("pop", at + 0.08, 0.24);
  if (view.think) play("plop", at + 0.08, 0.2);
  if (view.crowd?.emotion === "laugh") play("if_laugh", at + 0.1, 0.26);
  if (view.light && view.light !== "room" && view.light !== "dim") { const s = LIGHT_SOUND[view.light]; play(s[0], at + 0.02, s[1] * 0.7); }
  for (const l of view.lights ?? []) { const s = LIGHT_SOUND[l.to]; play("click", when(l.cue), 0.4); play(s[0], when(l.cue) + 0.03, s[1]); }
  for (const o of view.things ?? []) if (o.motion === "drop") play("land", at + 0.42, 0.42); else if (o.motion === "grow") play("pop", at + 0.05, 0.28);
  for (const e of view.fx ?? []) if (e.kind === "lightning") play("boom_low", at + 0.05, 0.5); else if (e.kind === "confetti") play("pop2", at, 0.3); else if (e.kind === "papers") play("cine_flutter_mid", at, 0.3); else if (e.kind === "sparks") play("cine_spark_mid", at, 0.3);
  spread(view, film.people, place).forEach((s, i) => {
    const a = view.cast![i], who = film.people[a.who], k = buildOf(who).k, far = Math.abs(s.to - s.x);
    if (a.pose && POSE_SOUND[a.pose]) { const [name, late, vol] = POSE_SOUND[a.pose]; if (["fall", "jump", "throw", "kick", "hammer", "type", "write"].includes(a.pose)) play(name, at + late, vol); }
    if (a.mark && MARK_SOUND[a.mark]) play(MARK_SOUND[a.mark], at + 0.02, 0.28);
    for (const c of a.then ?? []) { const t = when(c.cue), p = c.pose && POSE_SOUND[c.pose]; if (p) play(p[0], t + p[1], p[2]); if (c.mark && MARK_SOUND[c.mark]) play(MARK_SOUND[c.mark], t, 0.28); }
    if (far > 40 && a.pose !== "float") {
      // Steps land with the feet: the same distance and pace the puppet walks at.
      const run = a.pose === "run", stride = (run ? 215 : a.pose === "sneak" ? 92 : 135) * k, cycle = run ? 0.42 : a.pose === "sneak" ? 0.9 : 0.5, time = far / Math.max((2 * stride) / cycle, far / Math.max(0.3, length - 0.15)), n = Math.min(16, Math.floor(far / stride));
      const soft = outdoors(place) || place?.floor === "carpet" ? 0.1 : 0.18; for (let j = 0; j < n; j++) play(`step${1 + (j % 3)}`, at + ((j + 0.5) / n) * time, a.pose === "sneak" ? soft * 0.5 : soft);
    }
  });
}

export const InkStage: FC<BaseProps & { shots: InkShot[] }> = ({ shots, ...props }) => {
  const frame = useCurrentFrame(), { fps, width, height } = useVideoConfig(), canvas = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState(false), clock = { frame, fps };
  useLayoutEffect(() => {
    const handle = delayRender("Loading the lettering"); let open = true;
    Promise.all(FONTS.map(([name, file]) => new FontFace(name, `url('${staticFile(`fonts/${file}.ttf`)}')`).load().then((face) => document.fonts.add(face))))
      .then(() => { if (open) { setReady(true); open = false; continueRender(handle); } }).catch((error) => { if (open) cancelRender(error); });
    return () => { if (open) { open = false; continueRender(handle); } };
  }, []);
  const film = useMemo(() => prepare(shots, props.segments, fps, props.durationInSeconds), [shots, props.segments, fps, props.durationInSeconds]);
  useLayoutEffect(() => {
    const g = canvas.current?.getContext("2d"); if (!g || !ready) return;
    g.setTransform(width / W, 0, 0, height / H, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; draw(g, film, frame);
  }, [film, frame, ready, width, height]);
  for (const v of film.views as TimedView[]) if (frame >= v.frame0 - 1 && frame <= v.frame1) sounds(film, v, clock);
  const now = viewAt(film, frame) as TimedView, fx = (kind: string) => !!now.fx?.some((e) => e.kind === kind), place = now.insert ? undefined : film.places[now.place ?? ""];
  ambient(clock, "amb_rain", fx("rain"), 0.35);
  ambient(clock, "amb_fire", fx("fire"), 0.35);
  ambient(clock, "if_sea", !!now.flood || (place?.kind === "outdoor" && ["water", "deck"].includes(place.ground ?? "")), 0.16);
  ambient(clock, "amb_wind", fx("snow") || !!place?.moving || (place?.kind === "outdoor" && ["snow"].includes(place.ground ?? "")), 0.18);
  return <AbsoluteFill style={{ background: "#120a1c" }}><canvas ref={canvas} width={width} height={height} style={{ width: "100%", height: "100%" }} /></AbsoluteFill>;
};
