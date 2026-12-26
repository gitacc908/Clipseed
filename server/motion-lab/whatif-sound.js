// Reuse the recorded performance but score the current action. Never mix
// audio from the published movie over a rehearsal whose contacts changed.
import fs from "node:fs";
import path from "node:path";
import { soundtrack } from "../../shared/whatif-foley.ts";
import { noteSfx, sfxPlan } from "../sfx.js";

export function rehearsalSound(
  dir,
  tracks,
  windows,
  { voiceDelay = 0, niche = "" },
) {
  const voice = path.join(dir, "voiceover.mp3");
  if (!fs.existsSync(voice)) throw Error("The job has no saved voice track.");
  const { fps, length } = tracks;
  const ms = Math.round((Math.round(voiceDelay * fps) * 1000) / fps);
  // Work in a short interval, including the tail of the previous
  // sound and a pre-roll for room tone. A late scene should cost
  // roughly the same as the opening.
  const offset = Math.max(
    0,
    Math.min(...windows.map((w) => w.start)) - 2 * fps,
  );
  const limit = Math.min(length, Math.max(...windows.map((w) => w.end)) + fps);
  const duration = (limit - offset) / fps;
  const voiceIn =
    "[0:a]asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo,adelay=" +
    ms +
    ":all=1,apad,atrim=start=" +
    offset / fps +
    ":end=" +
    limit / fps +
    ",asetpts=PTS-STARTPTS";
  const job = { id: "rehearsal", log: [] };
  const settings = path.join(dir, "whatif-sound.json");
  const sound =
    fs.existsSync(settings) && JSON.parse(fs.readFileSync(settings, "utf8"));
  if (sound) {
    for (const [frame, cues] of soundtrack(tracks))
      for (const { bed, name, level, pan } of cues) {
        if (frame < offset || frame >= limit) continue;
        const marker = bed ? "[AMB] " : "[SFX] ";
        const pos = ((frame - offset) / fps).toFixed(bed ? 2 : 3);
        noteSfx(
          job,
          marker +
            pos +
            "|" +
            name +
            "|" +
            level.toFixed(2) +
            (pan == null ? "" : "|" + pan.toFixed(2)),
        );
      }
  }
  const plan = sfxPlan(job, duration, sound?.gain ?? 1, 1, niche, true);
  const channels = ["[voice]", ...plan.labels];
  const mix = plan.labels.length
    ? channels.join("") +
      "amix=inputs=" +
      channels.length +
      ":duration=first:normalize=0,alimiter=limit=0.97:level=false:latency=true"
    : "[voice]anull";
  const taps = windows.map((_, i) => "[tap" + i + "]");
  const stems = windows.map((_, i) => "[piece" + i + "]");
  const filters = [
    voiceIn + "[voice]",
    ...plan.filters,
    mix +
      ",aresample=48000,atrim=end_sample=" +
      Math.round(duration * 48000) +
      ",asplit=" +
      windows.length +
      taps.join(""),
    ...windows.map(({ start, end }, i) => {
      const from = Math.round(((start - offset) * 48000) / fps),
        to = Math.round(((end - offset) * 48000) / fps);
      const trim =
        "atrim=start_sample=" +
        from +
        ":end_sample=" +
        to +
        ",asetpts=PTS-STARTPTS";
      return (
        taps[i] +
        trim +
        ",afade=t=in:ns=240,afade=t=out:ss=" +
        Math.max(0, to - from - 240) +
        ":ns=240" +
        stems[i]
      );
    }),
    stems.join("") + "concat=n=" + windows.length + ":v=0:a=1[rehearsal]",
  ];
  return {
    inputs: ["-i", voice, ...plan.inputs],
    filter: filters.join(";"),
    summary: plan.summary,
  };
}
