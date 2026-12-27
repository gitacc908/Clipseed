import { useRef, useState } from "react";
import { LabHeader, t } from "./chrome";
import { WhatIfReview, type ReviewHandle } from "./WhatIfReview";
import type { BaseProps } from "../types";
import { GAINSCAN_TITLES, type GainScanStyle } from "../gainscan/family";

// Gym Motion and Gym Comic reels: a read-only view of the render beside its storyboard.
export type BoardSource = {
  style: "gymmotion" | "gymcomic" | "stickstory" | "chronicle" | "whatif" | "ifyou" | "flatscience" | "kutzergast" | "atlastoons" | "tinycinema" | "toontales" | GainScanStyle;
  jobId: string;
  name: string;
  originalUrl: string;
  shots: Record<string, unknown>[];
  props: BaseProps;
};

const titles: Record<string, string> = { gymmotion: "Gym Motion", gymcomic: "Gym Comic", stickstory: "Stick Story", chronicle: "Chronicle", whatif: "What If", ifyou: "If You Were", flatscience: "Flat Science", kutzergast: "Deep Dive", atlastoons: "Atlas Toons", tinycinema: "Tiny Cinema", toontales: "Toon Tales", ...GAINSCAN_TITLES };

function summary(shot: Record<string, unknown>) {
  if (typeof shot.view === "string" && typeof shot.badge === "string") {
    return { type: shot.badge, art: shot.view, words: [shot.title, shot.label].filter(Boolean).map(String), cue: String(shot.cue) };
  }
  if (Array.isArray(shot.acts) && Array.isArray(shot.views) && typeof shot.set === "string") {
    // Toon Tales: every view with the word it starts on, and what people do.
    const cues = Object.fromEntries((shot.cues as { id: string; phrase: string }[]).map((c) => [c.id, c.phrase])), at = (on: string) => (cues[on] ? ` on “${cues[on]}”` : "");
    return { type: String(shot.title), art: (shot.views as { size: string; of: string[]; on: string }[]).map((v) => `${v.size} ${v.of.join(", ")}${at(v.on)}`).join(" → "), words: (shot.acts as { who: string; do: string; to?: string; what?: string; on: string }[]).map((a) => [a.who, a.do, a.what, a.to && `→ ${a.to}`].filter(Boolean).join(" ")), cue: undefined };
  }
  if (typeof shot.draw === "string" && Array.isArray(shot.cues)) {
    // Deep Dive: the planned events and the words they land on. The drawing code itself is never run here.
    const cues = shot.cues as { phrase: string }[], enter = shot.enter as { kind: string } | undefined;
    return { type: String(shot.title), art: String(shot.story) + (enter ? ` (arrives by ${enter.kind})` : ""), words: Object.values((shot.labels ?? {}) as Record<string, string>), cue: cues.map((c) => c.phrase).join("”, “") };
  }
  if(shot.version===2 && Array.isArray(shot.events) && Array.isArray(shot.views)) {
    const events=shot.events.map(e=>e.action+" on “"+e.cue.phrase+"”");
    return { type:String(shot.place), art:shot.views.map(v=>v.angle).join(" → "), words:events, cue:undefined };
  }
  if (Array.isArray(shot.views) && typeof shot.place === "string") {
    // If You Were: one line per cut, with what it frames and the words it lands on.
    const views = shot.views as { cue?: { phrase: string }; frame?: string; place?: string; screen?: { kind: string }; cast?: { who: string; pose?: string }[]; say?: { text: string } }[];
    return { type: shot.place || "screen", cue: undefined, words: views.map((v) => v.say && `“${v.say.text}”`).filter((w): w is string => !!w),
      art: views.map((v) => (v.screen ? v.screen.kind + " screen" : `${v.frame ?? "wide"} ${(v.cast ?? []).map((a) => a.who + (a.pose ? " " + a.pose : "")).join(", ")}`.trim()) + (v.cue ? ` on “${v.cue.phrase}”` : "")).join(" → ") };
  }
  if (Array.isArray(shot.beats) && typeof shot.place === "string") {
    const art = shot.beats.map(b => b.art ? "illustration" : b.angle + " " + b.action).join(" → ");
    return { type: shot.place === "kitchen" ? "Kitchen" : "Location", art, words: [], cue: undefined };
  }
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
  const review = useRef<ReviewHandle>(null);
  const rehearse = source.style === "whatif" && shots[0]?.production === "ensemble" && !!props.whatIf;
  const starts = props.segments.map((s) => s.start);
  let active = 0;
  starts.forEach((s, i) => { if (time >= s) active = i; });
  const select = (seconds: number) => {
    if (review.current) return review.current.seek(seconds);
    if (!video.current) return;
    video.current.currentTime = seconds;
    setTime(seconds);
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
        <div className="story-workbench" data-style={source.style}>
          {rehearse ? <WhatIfReview key={source.jobId} ref={review} source={source} initialTime={initialTime} active={active} onTime={setTime} /> :
          <video ref={video} controls playsInline preload="metadata" src={source.originalUrl}
            style={source.style === "flatscience" ? { aspectRatio: props.width + "/" + props.height } : undefined}
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = initialTime; }}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />}
          <section className="story-passages" aria-label={t("Storyboard")}>
            {props.segments.map((segment, i) => {
              const shot = shots[i] ? summary(shots[i]) : null;
              return (
                <article key={i}>
                  <button aria-current={active === i ? "step" : undefined} onClick={() => select(starts[i])}>
                    {i + 1} · {shot?.type ?? "—"} · {segment.start.toFixed(2)}s
                  </button>
                  <p>{segment.text}</p>
                  {props.whatIf && <div className="view-links">{props.whatIf.tracks.views.filter(v=>v.passage===i).map(v=>
                    <button key={v.event+v.frame+v.angle} onClick={()=>{
                      const seconds=(v.frame+0.25)/props.fps;
                      select(seconds);
                    }}>{"floorDetail" in v&&v.floorDetail?"wheels":v.angle} · {v.frame}</button>)}</div>}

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
