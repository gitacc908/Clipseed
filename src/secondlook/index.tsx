import type { CSSProperties, FC } from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { alignWords } from "../kit/core/captions";
import { hasUnspacedWords, textTokens } from "../text-tokens";
import type { BaseProps, Segment } from "../types";
import { storyTiming, type StoryShot } from "../../shared/secondlook";
export type { StoryShot } from "../../shared/secondlook";

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const ink = "#182a36",
  paper = "#fff1d7",
  amber = "#edb25d";
const fill: CSSProperties = { position: "absolute", inset: 0 };

function spokenCaption(segment: Segment, time: number) {
  const tokens = textTokens(segment.text);
  const aligned = alignWords(segment);
  const index = aligned
    ? aligned.filter((w) => w.start <= time).length - 1
    : Math.min(
        tokens.length - 1,
        Math.floor((tokens.length * (time - segment.start)) / Math.max(0.01, segment.end - segment.start)),
      );
  if (index < 0) return "";
  // Show original words only as they are spoken, including the word carrying the twist.
  const from = Math.floor(index / 5) * 5;
  return tokens.slice(from, index + 1).join(hasUnspacedWords(segment.text) ? "" : " ");
}

function Dial({ time, reveal }: { time: number; reveal: number }) {
  const turn = time < reveal ? Math.floor(time) : Math.ceil(reveal) - 2 - Math.floor(time - reveal);
  const hand = (degrees: number, length: number, stroke: string, weight: number) => (
    <line
      x1="50"
      y1="50"
      x2="50"
      y2={50 - length}
      stroke={stroke}
      strokeWidth={weight}
      strokeLinecap="round"
      transform={"rotate(" + degrees + " 50 50)"}
    />
  );
  return (
    <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      {hand(-1, 23, ink, 3.6)}
      {hand(-5, 34, ink, 2.6)}
      {hand((42 + turn) * 6, 43, "#ab3d27", 1.7)}
      <circle cx="50" cy="50" r="2.5" fill={ink} />
    </svg>
  );
}

export const SecondLook: FC<BaseProps & { shots: StoryShot[] }> = ({ shots, segments, secondLook }) => {
  const frame = useCurrentFrame();
  const { fps, width: w, height: h } = useVideoConfig();
  const time = frame / fps,
    [first, clue, last] = shots;
  if (
    !secondLook ||
    first?.view !== "opening" ||
    clue?.view !== "clue" ||
    last?.view !== "return" ||
    segments.length !== 3
  )
    throw Error("This Second Look reel is missing its registered shots or narration.");
  const { reveal, back } = storyTiming(clue, segments);
  const close = time >= reveal && time < back;
  const ending = time >= back;
  const art = secondLook.art[close ? clue.art : first.art];
  const [x0, y0, x1, y1] = art.box;
  const bw = x1 - x0,
    bh = y1 - y0,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const zoom = close ? clamp(Math.min(0.76 / bw, 0.49 / bh), 1.07, 3.6) : 1;
  const dx = clamp(0.5 - cx * zoom, 1 - zoom, 0),
    dy = clamp(0.4 - cy * zoom, 1 - zoom, 0);
  const box: CSSProperties = { position: "absolute", left: x0 * w, top: y0 * h, width: bw * w, height: bh * h };
  const seg = time >= segments[2].start ? segments[2] : time >= segments[1].start ? segments[1] : segments[0];
  const caption = spokenCaption(seg, time);
  const lettering = { fontFamily: "Georgia, 'DejaVu Serif', serif", fontWeight: 700 };
  return (
    <AbsoluteFill style={{ background: "#101b26", overflow: "hidden", color: paper }}>
      <div
        style={{ ...fill, transformOrigin: "0 0", transform: `translate(${dx * w}px,${dy * h}px) scale(${zoom})` }}
      >
        <Img src={staticFile(art.file)} style={{ ...fill, width: "100%", height: "100%", objectFit: "cover" }} />
        {clue.kind === "clock" && (
          <div style={box}>
            <Dial time={time} reveal={reveal} />
          </div>
        )}
        {clue.kind === "inscription" && time >= reveal && (
          <div
            style={{
              ...box,
              ...lettering,
              display: "grid",
              placeItems: "center",
              color: ink,
              textAlign: "center",
              lineHeight: 1.05,
              overflowWrap: "anywhere",
              padding: "0 1%",
              fontSize: Math.min(bh * h * 0.47, (bw * w * 1.52) / Math.max(5, clue.inscription.length)),
            }}
          >
            {clue.inscription}
          </div>
        )}
      </div>
      <div
        style={{
          ...fill,
          background: "linear-gradient(180deg,transparent 53%,rgba(8,17,26,.10) 64%,rgba(7,16,24,.82) 100%)",
        }}
      />
      {ending && (
        <div
          style={{
            position: "absolute",
            left: "7%",
            right: "16%",
            bottom: "30%",
            display: "grid",
            gap: h * 0.009,
          }}
        >
          {last.choices.map((choice, i) => (
            <div
              key={choice}
              style={{
                display: "flex",
                alignItems: "center",
                background: "rgba(13,28,40,.94)",
                borderLeft: `${w * 0.005}px solid ${amber}`,
                padding: `${h * 0.009}px ${w * 0.022}px`,
                gap: w * 0.022,
                ...lettering,
                fontSize: w * 0.045,
                lineHeight: 1.12,
              }}
            >
              <span style={{ color: amber, fontFamily: "monospace", fontSize: w * 0.031 }}>
                {i === 0 ? "A" : "B"}
              </span>
              {choice}
            </div>
          ))}
        </div>
      )}
      {caption && (
        <div
          style={{
            position: "absolute",
            left: "7%",
            right: "15%",
            top: "75%",
            fontFamily: "'DejaVu Sans', sans-serif",
            fontWeight: 650,
            fontSize: w * 0.047,
            lineHeight: 1.24,
            overflowWrap: "anywhere",
            textShadow: "0 2px 5px #101923",
          }}
        >
          <span style={{ background: "rgba(12,25,36,.91)", boxDecorationBreak: "clone", padding: ".12em .3em" }}>
            {caption}
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};
