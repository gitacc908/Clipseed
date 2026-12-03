import { useRef, useState } from "react";
import { LabHeader, t } from "./chrome";
import type { BaseProps } from "../types";
import { storyTiming, type StoryShot } from "../../shared/secondlook";

export type StorySource = {
  style: "secondlook";
  jobId: string;
  name: string;
  originalUrl: string;
  shots: StoryShot[];
  props: BaseProps;
  artworkReview?: { status: string; reason?: string };
};

export function StoryReel({
  source,
  initialTime,
  reels,
}: {
  source: StorySource;
  initialTime: number;
  reels: { jobId: string; name: string }[];
}) {
  const { props, shots } = source;
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(initialTime);
  const [opening, clue, ending] = shots;
  if (opening?.view !== "opening" || clue?.view !== "clue" || ending?.view !== "return")
    return (
      <>
        <LabHeader />
        <main>
          <h1>{source.name}</h1>
          <div className="story-workbench"><video controls src={source.originalUrl} /></div>
        </main>
      </>
    );
  const { reveal, back } = storyTiming(clue, props.segments);
  const starts = [0, reveal, back];
  const active = time >= back ? 2 : time >= reveal ? 1 : 0;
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
            <h1>Clue &amp; Choice</h1>
            <p>{source.name}</p>
          </div>
          <label className="open-controls">
            {t("Open saved reel")}
            <select
              value={source.jobId}
              onChange={(e) => location.assign("/motion-lab/?job=" + encodeURIComponent(e.target.value))}
            >
              {reels.map((r) => (
                <option key={r.jobId} value={r.jobId}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="story-workbench">
          <video
            ref={video}
            controls
            playsInline
            preload="metadata"
            src={source.originalUrl}
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime = initialTime;
            }}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          />
          <section className="story-passages" aria-label={t("Storyboard")}>
            {["Opening", "Clue", "Return"].map((name, i) => (
              <article key={name}>
                <button aria-current={active === i ? "step" : undefined} onClick={() => select(i)}>
                  {t(name)} · {starts[i].toFixed(2)}s
                </button>
                <p>{props.segments[i]?.text}</p>
                {i === 1 && <small>Reveal on “{clue.cue}”</small>}
                {i === 2 && <small>{ending.choices.join(" / ")}</small>}
                {props.secondLook?.art[shots[i].art] && (
                  <details>
                    <summary>{t("Source illustration")}</summary>
                    <img
                      loading="lazy"
                      alt={props.secondLook.art[shots[i].art].observation}
                      src={
                        "/motion-lab/jobs/" +
                        encodeURIComponent(source.jobId) +
                        "/public/" +
                        props.secondLook.art[shots[i].art].file
                      }
                    />
                  </details>
                )}
              </article>
            ))}
            {source.artworkReview && (
              <details>
                <summary>{t("Frame review")} · {source.artworkReview.status}</summary>
                <p>{source.artworkReview.reason}</p>
              </details>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
