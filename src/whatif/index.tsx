import {Performance} from "./ensemble";
import type {Ensemble, Passage as EnsemblePassage} from "../../shared/whatif-ensemble";
import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps } from "../types";
import { Stage, type WhatIfShot as Legacy } from "./stage";
import { cutsFor } from "./timing";
import { Hybrid } from "./hybrid";
import type { Passage } from "../../shared/whatif";
import type { HotelPassage } from "../../shared/whatif-hotel";
import { Hotel } from "./hotel";
export type WhatIfShot = Legacy | Passage | HotelPassage | EnsemblePassage;
type Episode = NonNullable<BaseProps["whatIf"]>;
function isEnsemble(episode:Episode):episode is Ensemble {return "production" in episode.assets && episode.assets.production==="ensemble"}
function isHotel(episode: Episode): episode is Extract<Episode, { assets: { production: "clifftop" } }> {
  return "production" in episode.assets && episode.assets.production === "clifftop";
}
export function WhatIf(props: BaseProps & { shots: WhatIfShot[] }) {
  if ("version" in props.shots[0]) {
    if (!props.whatIf) throw Error("Missing recorded What If tracks. Prepare the storyboard in Studio.");
    if (isEnsemble(props.whatIf)) return <Performance tracks={props.whatIf.tracks}/>;
    if (isHotel(props.whatIf)) return <Hotel tracks={props.whatIf.tracks} />;
    return <Hybrid {...props.whatIf} />;
  }
  return <LegacyStage {...props} shots={props.shots as Legacy[]} />;
}

export function LegacyStage({ shots, segments, durationInSeconds }: BaseProps & { shots: Legacy[] }) {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const cuts = React.useMemo(
    () => cutsFor(shots, segments, durationInSeconds),
    [shots, segments, durationInSeconds],
  );
  const cut = cuts.find((c) => c.end > t) ?? cuts[cuts.length - 1];
  const p = (t - cut.actionStart) / Math.max(0.001, cut.actionEnd - cut.actionStart);
  const image = (
    <Img
      src={staticFile("whatif/" + (cut.beat.art || cut.place) + ".webp")}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
  if (cut.beat.art)
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `scale(${1 + 0.055 * p})` }}>{image}</AbsoluteFill>
      </AbsoluteFill>
    );
  return <Stage showCase={cut.showCase} beat={cut.beat} t={t} p={p} background={image} />;
}
