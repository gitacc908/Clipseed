import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { BoardSource } from "./BoardReel";
import { t } from "./chrome";

export type ReviewHandle = { seek: (seconds: number) => void };
type Preview = { url: string; from: number; to: number; label: string };
type Settings = {
  source: BoardSource;
  initialTime: number;
  active: number;
  onTime: (seconds: number) => void;
};
const modes = ["Full mix", "Muted", "Sound only"] as const;

// The storyboard always uses the original recording clock. Keep that
// position when crossing into or out of a temporary rehearsal.
export const WhatIfReview = forwardRef<ReviewHandle, Settings>(
  function WhatIfReview({ source, initialTime, active, onTime }, ref) {
    const { segments, fps } = source.props;
    const media = useRef<HTMLMediaElement | null>(null);
    const screen = useRef<HTMLDivElement | null>(null);
    const [running, setRunning] = useState(false);
    const [rate, setRate] = useState(1);
    const [clock, setClock] = useState({
      time: initialTime,
      duration: source.props.durationInSeconds,
    });
    const display = (value: number) =>
      Math.floor(value / 60) +
      ":" +
      String(Math.floor(value % 60)).padStart(2, "0");
    const cursor = useRef(initialTime);
    const resume = useRef(false);
    const request = useRef<AbortController | null>(null);
    const [length, setLength] = useState(1);
    const [busy, setBusy] = useState("");
    const [warning, setWarning] = useState("");
    const [draft, setDraft] = useState<Preview | null>(null);
    const [showDraft, setShowDraft] = useState(false);
    const [mode, setMode] = useState<(typeof modes)[number]>("Full mix");
    const showing = showDraft && draft;
    const url = showing ? draft.url : source.originalUrl;
    const offset = showing ? draft.from : 0;
    const audio = mode === "Sound only";
    useEffect(() => () => request.current?.abort(), []);
    useEffect(
      () => () => {
        if (draft) URL.revokeObjectURL(draft.url);
      },
      [draft],
    );
    const options = segments
      .slice(active)
      .filter((x) => x.end - segments[active].start <= 60);
    const count = Math.min(length, options.length);
    const range = (start: number, n: number) =>
      n > 1 ? start + 1 + "–" + (start + n) : String(start + 1);
    const capture = () => {
      const el = media.current;
      if (!el) return;
      resume.current = !el.paused;
      if (el.readyState) cursor.current = el.currentTime + offset;
      el.pause();
    };
    useImperativeHandle(ref, () => ({
      seek(seconds) {
        cursor.current = seconds;
        if (
          showing &&
          (seconds < draft.from - 0.5 / fps || seconds >= draft.to)
        ) {
          resume.current = !!media.current && !media.current.paused;
          setShowDraft(false);
        } else if (media.current)
          media.current.currentTime = Math.max(0, seconds - offset);
        onTime(seconds);
      },
    }));
    const preview = async () => {
      if (!count || request.current) return;
      const ctl = new AbortController();
      request.current = ctl;
      setWarning("");
      const label = range(active, count);
      setBusy(label);
      media.current?.pause();
      try {
        const response = await fetch(
          "/api/motion-lab/jobs/" +
            encodeURIComponent(source.jobId) +
            "/whatif-rehearsal",
          {
            method: "POST",
            signal: ctl.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ first: active + 1, last: active + count }),
          },
        );
        if (response.status === 404)
          throw Error(t("Restart the Studio server to load the rehearsal tools."));
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw Error(body?.message || t("Rehearsal unavailable"));
        }
        if (!response.headers.get("content-type")?.startsWith("video/mp4"))
          throw Error(t("Rehearsal unavailable"));
        const blob = await response.blob();
        if (ctl.signal.aborted) return;
        const from = Math.round(segments[active].start * fps) / fps;
        const to = Math.round(segments[active + count - 1].end * fps) / fps;
        cursor.current = from;
        resume.current = false;
        setDraft({ url: URL.createObjectURL(blob), from, to, label });
        setShowDraft(true);
        onTime(segments[active].start);
      } catch (e) {
        if (!ctl.signal.aborted)
          setWarning(e instanceof Error ? e.message : String(e));
      } finally {
        if (request.current === ctl) {
          request.current = null;
          setBusy("");
        }
      }
    };
    const player = {
      preload: showing ? ("auto" as const) : ("metadata" as const),
      src: url,
      onPlay: () => setRunning(true),
      onPause: () => setRunning(false),
      onError: () => setWarning(t("Playback unavailable")),
      ref: (el: HTMLMediaElement | null) => {
        media.current = el;
      },
      onLoadedMetadata: ({
        currentTarget: el,
      }: {
        currentTarget: HTMLMediaElement;
      }) => {
        el.playbackRate = rate;
        el.currentTime = Math.min(
          Math.max(0, cursor.current - offset),
          Math.max(0, el.duration - 0.5 / fps),
        );
        setClock({ time: el.currentTime, duration: el.duration });
        setRunning(false);
        if (resume.current) void el.play().catch(() => {});
        resume.current = false;
      },
      onTimeUpdate: ({
        currentTarget: el,
      }: {
        currentTarget: HTMLMediaElement;
      }) => {
        if (el !== media.current || !el.readyState) return;
        setClock({ time: el.currentTime, duration: el.duration });
        const absolute = el.currentTime + offset;
        cursor.current = showing
          ? Math.min(absolute, draft.to - 1 / fps)
          : absolute;
        onTime(cursor.current + 0.5 / fps);
      },
    };
    const play = () => {
      const el = media.current;
      if (!el) return;
      if (el.paused)
        void el.play().catch(() => setWarning(t("Playback unavailable")));
      else el.pause();
    };
    const seek = (next: number) => {
      const el = media.current;
      if (!el?.readyState) return;
      const time = Math.max(0, Math.min(next, el.duration - 0.5 / fps));
      el.currentTime = time;
      setClock({ time, duration: el.duration });
      cursor.current = time + offset;
      onTime(cursor.current + 0.5 / fps);
    };
    const expand = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await screen.current?.requestFullscreen();
      } catch {
        setWarning(t("Full screen unavailable"));
      }
    };
    return (
      <div className="if-review" ref={screen}>
        {audio ? (
          <audio key={url} {...player} />
        ) : (
          <video
            key={url}
            {...player}
            playsInline
            muted={mode === "Muted"}
            onClick={play}
          />
        )}
        <div className="review-controls">
          <div className="review-transport">
            <button
              type="button"
              className="if-play"
              onClick={play}
              title={t(running ? "Pause" : "Play")}
              aria-label={t(running ? "Pause" : "Play")}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  d={
                    running ? "M3 2h4v12H3zm6 0h4v12H9z" : "M3 1.5L14 8 3 14.5Z"
                  }
                />
              </svg>
            </button>
            <input
              type="range"
              aria-label={t("Playback position")}
              min={0}
              max={clock.duration}
              step={1 / fps}
              value={clock.time}
              onChange={(e) => seek(Number(e.target.value))}
            />
            <span>
              {display(clock.time)} / {display(clock.duration)}
            </span>
            <select
              aria-label={t("Playback speed")}
              value={rate}
              onChange={(e) => {
                const next = Number(e.target.value);
                setRate(next);
                if (media.current) media.current.playbackRate = next;
              }}
            >
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                <option value={n} key={n}>
                  {n}×
                </option>
              ))}
            </select>
            {!audio && document.fullscreenEnabled && (
              <button
                type="button"
                title={t("Full screen")}
                aria-label={t("Full screen")}
                onClick={expand}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4" />
                </svg>
              </button>
            )}
          </div>
          {draft && (
            <div className="review-sources">
              <button
                type="button"
                aria-pressed={!showDraft}
                onClick={() => {
                  if (showDraft) {
                    capture();
                    setShowDraft(false);
                  }
                }}
              >
                {t("Original render")}
              </button>
              <button
                type="button"
                aria-pressed={showDraft}
                onClick={() => {
                  if (!showDraft) {
                    capture();
                    if (
                      cursor.current < draft.from ||
                      cursor.current >= draft.to
                    )
                      cursor.current = draft.from;
                    setShowDraft(true);
                  }
                }}
              >
                {t("Rehearsal")} {draft.label}
              </button>
            </div>
          )}
          <div className="review-modes">
            {modes.map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={mode === m}
                onClick={() => {
                  if (audio !== (m === "Sound only")) capture();
                  setMode(m);
                }}
              >
                {t(m)}
              </button>
            ))}
          </div>
          <div className="review-range">
            {busy ? (
              <>
                <span role="status">
                  {t("Rehearsing")} {busy}…
                </span>
                <button type="button" onClick={() => request.current?.abort()}>
                  {t("Cancel")}
                </button>
              </>
            ) : (
              <>
                <label>
                  {t("Passage")}
                  <select
                    aria-label={t("Rehearsal range")}
                    value={count}
                    disabled={!count}
                    onChange={(e) => setLength(Number(e.target.value))}
                  >
                    {!count && (
                      <option value="0">{t("Over one minute")}</option>
                    )}
                    {options.map((s, i) => (
                      <option key={i} value={i + 1}>
                        {range(active, i + 1)} ·{" "}
                        {(s.end - segments[active].start).toFixed(1)}s
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="rehearse-now"
                  disabled={!count}
                  onClick={preview}
                >
                  {t("Rehearse")}
                </button>
              </>
            )}
          </div>
          {warning ? (
            <p role="alert">{warning}</p>
          ) : (
            <p>
              {t(
                "Current animation, saved voices, no music. Nothing is added to your library.",
              )}
            </p>
          )}
        </div>
      </div>
    );
  },
);
