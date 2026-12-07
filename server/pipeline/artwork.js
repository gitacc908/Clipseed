// A render may arrive as a direct Studio build, without going through the writer in this process.
import { directionTime, evidenceCueTime } from "../../shared/anime-directions.ts";
import fs from "node:fs";
import path from "node:path";
import {
  artworkCatalog,
  checkShot,
  codexJSON,
  planArtwork,
  reviewedFrames,
  savedSelection
} from "../artwork-review.js";
import { inspectScene } from "../motion-lab/moments.js";
import { throwIfStopped } from "../operation.js";
import { setStage } from "../job.js";
import { run } from "../proc.js";

function persist(ctx) {
  const file = path.join(ctx.dir, "artwork-review.json");
  fs.writeFileSync(file + ".tmp", JSON.stringify(ctx.artwork, null, 2));
  fs.renameSync(file + ".tmp", file);
}
export async function prepareArtwork(ctx) {
  const { P, job } = ctx;
  const scene = inspectScene(P.code, P.theme);
  const source = savedSelection(P);
  const lines = job.segments.map((s) => s.text);
  const params = {
    theme: P.theme,
    animeCharacter: P.anime?.character.id,
    artTopic: P.artTopic || source?.topic,
    gymAnatomy: P.chalkGym?.anatomy===false?"off":undefined,
    idea: P.artDirection || source?.direction
  };
  setStage(job, "Claude · checking shot selection", 23);
  const report = (ctx.artwork = {
    kind: scene.kind,
    topic: params.artTopic || "",
    direction: params.idea || "",
    passages: [],
    status: "checking"
  });
  let current;
  try {
    const catalog =
      scene.kind === "storyboard"
        ? await artworkCatalog(params, job, undefined, undefined, {
            publicDir: ctx.publicDir,
            pack: P.anime?.character,
            moves: P.chalkGym?.moves ?? P.anime?.character.moves
          })
        : {};
    let plans = source?.decisions;
    if (
      plans?.length !== lines.length ||
      plans.some(
        (p, i) =>
          !lines[i].includes(p.quote) || p.chosen.some((k, j) => (catalog[k]?.hash ?? null) !== p.hashes[j])
      )
    )
      plans = null;
    if (!plans) plans = await planArtwork(params, lines, catalog, [], job);
    for (const [i, plan] of plans.entries()) {
      const shot = scene.shots[Math.min(i, scene.shots.length - 1)] || {};
      const passage = {
        text: lines[i],
        need: plan.need,
        coverage: plan.coverage,
        gap: plan.gap,
        cues: plan.cues ?? [],
        marks: plan.marks,
        requiredMarks: plan.requiredMarks,
        quote: plan.quote,
        shot
      };
      report.passages.push(passage);
      current = passage;
      passage.revision = plan.revision;
      if (scene.kind === "storyboard") {
        // Allow only the specific generated candidates already qualified by the writer.
        const allowed = [...plan.allowed, ...(plan.chosen || [])];
        const verified = { ...catalog };
        plan.chosen?.forEach((k, j) => {
          if (plan.observedMarks?.[j])
            verified[k] = { ...catalog[k], marks: [...new Set([...catalog[k].marks, ...plan.observedMarks[j]])] };
        });
        const chosen = checkShot(P.theme, shot, { ...plan, allowed }, verified, P.chalkGym?.anatomy);
        passage.assets = chosen.map((id) => ({ id, hash: catalog[id].hash, observed: catalog[id].visible }));
      }
    }
    persist(ctx);
  } catch (e) {
    report.status = "unresolved";
    report.reason = e.message;
    job.artworkIssue = {
      reason: e.message,
      issues: current ? [{ index: report.passages.indexOf(current), quote: current.quote, reason: e.message, revision: current.revision }] : [],
      shot: current?.shot,
      quote: current?.quote,
      revision: current?.revision,
      repairable: !!current && scene.kind === "storyboard"
    };
    persist(ctx);
    throw Error("Artwork selection: " + e.message);
  }
}
export function evidenceFrames(seg, shot, fps, total, cues = []) {
  const first = Math.min(total - 1, Math.max(0, Math.ceil(seg.start * fps - 1e-7)));
  const end = Math.min(total - 1, Math.max(first, Math.ceil(seg.end * fps - 1e-7) - 1));
  const span = end - first;
  const frames = [0.06, 0.27, 0.53, 0.76, 0.96].map((f) => first + Math.round(span * f));
  // A word at the beginning of a continued passage can change the pose on its first frame.
  // Include the preceding frame so the reviewer sees both sides of that change.
  if (shot.continueShot && first>0) frames.push(first-1);
  const boundary=(time) => Math.max(0,Math.min(total-1,Math.ceil(time*fps-1e-7)));
  if (shot.pose === "movement" && ["down","up"].includes(shot.playback) && shot.motionOn && shot.motionEnd) {
    const start = evidenceCueTime(seg, shot.motionOn), finish = evidenceCueTime(seg, shot.motionEnd);
    if (start !== undefined && finish !== undefined && finish > start) {
      // The middle cel can fall entirely between two samples of a short movement.
      for (const time of [start, (start + finish) / 2, finish])
        frames.push(Math.min(end, Math.max(first, Math.round(time * fps))));
    }
  }
  for (const cue of cues) {
    const time = evidenceCueTime(seg, cue);
    if (time === undefined) continue;
    const f = Math.min(end, Math.max(first, boundary(time)));
    frames.push(Math.max(first, f - 1), f, Math.min(end, f + Math.ceil(fps * .18)));
  }
  for (const direction of shot.directions??[]) {
    const start=directionTime(seg,direction.on,direction.occurrence);
    if (start===undefined) continue;
    const f=boundary(start);
    frames.push(Math.max(shot.continueShot?0:first,f-1),f,Math.min(end,f+Math.ceil(fps*.35)));
    if (direction.until) {
      const stop=directionTime(seg,direction.until,direction.untilOccurrence);
      if (stop!==undefined) frames.push(Math.max(first,boundary(stop)-1),Math.min(end,boundary(stop)));
    }
  }
  if (shot.continueShot) for (const word of [shot.lowerOn,shot.riseOn]) {
    const time=word && directionTime(seg,word);
    if (typeof time==="number") frames.push(Math.max(0,boundary(time)-1),boundary(time));
  }
  let revealTime = seg.start;
  for (const cue of [shot.cue, shot.lowerOn, shot.riseOn, shot.motionOn, shot.motionEnd]) {
    const token = cue?.toLowerCase().split(/\s+/)[0];
    const word =
      token &&
      seg.words?.find((w) => w.w.toLowerCase().replace(/[\p{P}]/gu, "") === token.replace(/[\p{P}]/gu, ""));
    if (word) {
      frames.push(Math.max(first, Math.min(end, Math.round((word.start + 0.18) * fps))));
      if (cue === shot.cue) revealTime = Math.min(word.start, seg.start + 0.78 * (seg.end - seg.start));
    }
  }
  if (shot.curl || (shot.fromPhase && !shot.phase)) {
    frames.push(first);
    const finish = shot.finishAt ?? (shot.curl === "half-hold" ? 0.4 : 0.85);
    const completion = Math.ceil((revealTime + finish * (seg.end - revealTime)) * fps - 1e-7);
    for (const f of [completion - 1, completion, Math.round((revealTime * fps + completion) / 2)])
      frames.push(Math.max(first, Math.min(end, f)));
  }
  return [...new Set(frames)].sort((a, b) => a - b);
}
const framePrompt = [
  "Independently inspect the actual encoded picture. Each attached sheet shows one passage in chronological order,",
  "left to right and then top to bottom. Compare the visible subject, exercise or mechanism, permanent markings,",
  "any required muscle emphasis, and explicit phase or direction against its spoken passage and context. A neutral",
  "presenter is acceptable when introducing an idea. Ignore style preferences and cosmetic defects. A caption alone",
  "cannot demonstrate a required action or identify a precise region. Unrelated anatomy highlights, wrong",
  "equipment, missing essential teaching visuals, or reversed movement are failures. Only claim what the attached",
  "frames support. A continued shot includes a lead-in frame to show the preceding pose. Check requested camera and graphic cues against the visible target.",
  "Also fail these production mistakes a viewer notices, even though they are visual: a character facing away from the",
  "rack, bench, machine or bar they use or are about to use (with it behind their back; judge facing by where the nose,",
  "chest and toes point, not by where a board or the plates on a back-squat bar sit, since those plates are behind the head);",
  "a character flipping direction",
  "within the passage; an impossible pose, extra or missing limbs; a caption, card or counter covering a face; colored",
  "fringes or leftover background patches around a cut-out figure.",
  'Return {"checks":[{"index":0,"verdict":"pass|mismatch|uncertain","reason":"visible evidence"}]}',
  "in attachment order."
].join(" ");
export async function reviewRender(ctx, review = codexJSON) {
  const { job, P, dir, out, totalFrames, artwork } = ctx;
  setStage(job, "Claude · checking rendered artwork", 98);
  const folder = path.join(dir, "artwork-frames");
  fs.mkdirSync(folder, { recursive: true });
  try {
    const issues = [];
    for (let start = 0; start < artwork.passages.length; start += 4) {
      const batch = artwork.passages.slice(start, start + 4),
        files = [];
      for (const [i, p] of batch.entries()) {
        const segment = job.segments[start + i],
          frames = evidenceFrames(segment, p.shot, P.fps, totalFrames, p.cues);
        const file = path.join(folder, start + i + 1 + ".jpg");
        const first = frames[0],
          select = frames.map((f) => "eq(n," + (f - first) + ")").join("+");
        await run(job, "ffmpeg", [
          "-nostdin",
          "-loglevel",
          "error",
          "-y",
          "-ss",
          String(Math.max(0, first - 0.1) / P.fps),
          "-i",
          out,
          "-vf",
          "select='" +
            select +
            // 400x520 per frame (2026-12-07): at 300x390 the check often answered "can't confirm at this frame size" on depth and heel details.
            "',scale=400:520:force_original_aspect_ratio=decrease,tile=" +
            Math.min(4, frames.length) +
            "x" +
            Math.ceil(frames.length / 4),
          "-frames:v",
          "1",
          "-q:v",
          "2",
          file
        ]);
        if (!fs.existsSync(file)) throw Error("Failed to sample passage " + (start + i + 1));
        p.frames = frames;
        p.sheet = path.relative(dir, file);
        files.push(file);
      }
      const input = batch.map((p, i) => ({
        text: p.text,
        need: p.need,
        allowedEmphasis: p.marks,
        requiredEmphasis: p.requiredMarks,
        spokenCues: (p.cues ?? []).map(word => ({ word, time: evidenceCueTime(job.segments[start + i], word) })),
        fps: P.fps,
        visualDirections: p.shot.directions,
        continuesPreviousShot: p.shot.continueShot,
        frames: p.frames
      }));
      const context = batch.map((p, i) => ({
        shot: p.shot,
        assets: p.assets,
        segment: job.segments[start + i],
        fps: P.fps,
        code: P.code
      }));
      const checks = await reviewedFrames(framePrompt, artwork.topic, input, files, context, job, review);
      batch.forEach((p, i) => {
        p.review = checks[i];
      });
      persist(ctx);
      for (const [i, p] of batch.entries()) if (p.review.verdict !== "pass") {
        issues.push({ index: start + i, quote: p.quote, reason: p.review.reason, key: p.assets?.find(a => a.id.startsWith("asset:"))?.id,
          revision: p.revision });
      }
    }
    if (issues.length) {
      const first = issues[0], reason = "Passage " + (first.index + 1) + " “" + first.quote + "”: " + first.reason;
      job.artworkIssue = { ...first, issues, reason, shot: artwork.passages[first.index].shot, repairable: artwork.kind === "storyboard" };
      throw Error(reason);
    }
    throwIfStopped(job);
    artwork.status = "verified";
    persist(ctx);
  } catch (e) {
    artwork.status = "unresolved";
    artwork.reason = e.message;
    job.artworkIssue ??= { reason: e.message, repairable: false };
    persist(ctx);
    throw Error("Artwork review: " + e.message);
  }
}
