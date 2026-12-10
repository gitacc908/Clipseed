import { useRef, useState } from "react";
import { LabHeader, t } from "./chrome";
import type { BaseProps } from "../types";
import { GAINSCAN_TITLES, type GainScanStyle } from "../gainscan/family";

// Gym Motion and Gym Comic reels: a read-only view of the render beside its storyboard.
export type BoardSource = {
  style: "gymmotion" | "gymcomic" | "stickstory" | "chronicle" | GainScanStyle;
  jobId: string;
  name: string;
  originalUrl: string;
  shots: Record<string, unknown>[];
  props: BaseProps;
};

const titles: Record<string, string> = { gymmotion: "Gym Motion", gymcomic: "Gym Comic", stickstory: "Stick Story", chronicle: "Chronicle", ...GAINSCAN_TITLES };

function summary(shot: Record<string, unknown>) {
  const frames = Array.isArray(shot.frames) ? (shot.frames as { framing?: string; cue?: string }[]) : null;
  const art = frames ? frames.map((f) => f.framing + (f.cue ? ` on “${f.cue}”` : "")).join(" → ") : Array.isArray(shot.art) ? shot.art.join(" + ") : shot.kind === "board" ? `${shot.board} board` : shot.clip ? `${shot.view} clip` : shot.pose;
  const card = shot.card as Record<string, unknown> | undefined, choice = shot.choice as Record<string, string> | undefined;
  const words = [shot.title, shot.heading, shot.exercise, shot.dose, shot.label, shot.headline, shot.cta, shot.value, shot.bubble, shot.caption, shot.myth && `${shot.myth} → ${shot.fact}`,
    card && [card.label, card.value, card.from, card.text, Array.isArray(card.items) ? card.items.join(", ") : ""].filter(Boolean).join(" · "),
    choice && `${choice.ask}: A ${choice.a} / B ${choice.b}`]
    .filter((v): v is string => typeof v === "string" && !!v);
  return { type: String(shot.kind ?? shot.layout ?? shot.tone), art: typeof art === "string" ? art : "", words, cue: (shot.cue ?? card?.cue) as string | undefined };
}

export function BoardReel({ source, initialTime, reels }: { source: BoardSource; initialTime: number; reels: { jobId: string; name: string }[] }) {
  const { props, shots } = source;
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(initialTime);
  const starts = props.segments.map((s) => s.start);
  let active = 0;
  starts.forEach((s, i) => { if (time >= s) active = i; });
  const select = (i: number) => {
    if (!video.current) return;
    video.current.currentTime = starts[i];
    setTime(starts[i]);
  };
  return (
    <>
      <LabHeader />
      <main>
        <div className="topline">
          <div>
            <h1>{titles[source.style]}</h1>
            <p>{source.name}</p>
          </div>
          <label className="open-controls">
            {t("Open saved reel")}
            <select value={source.jobId} onChange={(e) => location.assign("/motion-lab/?job=" + encodeURIComponent(e.target.value))}>
              {reels.map((r) => <option key={r.jobId} value={r.jobId}>{r.name}</option>)}
            </select>
          </label>
        </div>
        <div className="story-workbench">
          <video ref={video} controls playsInline preload="metadata" src={source.originalUrl}
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = initialTime; }}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
          <section className="story-passages" aria-label={t("Storyboard")}>
            {props.segments.map((segment, i) => {
              const shot = shots[i] ? summary(shots[i]) : null;
              return (
                <article key={i}>
                  <button aria-current={active === i ? "step" : undefined} onClick={() => select(i)}>
                    {i + 1} · {shot?.type ?? "—"} · {segment.start.toFixed(2)}s
                  </button>
                  <p>{segment.text}</p>
                  {shot && <small>{[shot.art && "Art: " + shot.art, ...shot.words, shot.cue && `Reveal on “${shot.cue}”`].filter(Boolean).join(" · ")}</small>}
                </article>
              );
            })}
          </section>
        </div>
      </main>
    </>
  );
}
