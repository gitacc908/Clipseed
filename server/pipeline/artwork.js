// A render may arrive as a direct Studio build, without going through the writer in this process.
import { directionTime, evidenceCueTime, motionWindow, repBeats } from "../../shared/anime-directions.ts";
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
import { log, setStage } from "../job.js";
import { run } from "../proc.js";
import { recordCheck } from "../runlog.js";

/**
 * The artwork a passage shows, checked against its plan. A passage the storyboard let through with an objection, its
 * turns spent, keeps what it chose: the frame review decides, and a second refusal here would cost the reel after all.
 */
export function passageArtwork(theme, shot, plan, catalog, anatomy) {
  const allowed = [...plan.allowed, ...(plan.chosen || [])];
  const verified = { ...catalog };
  plan.chosen?.forEach((k, j) => {
    if (plan.observedMarks?.[j] && catalog[k])
      verified[k] = { ...catalog[k], marks: [...new Set([...catalog[k].marks, ...plan.observedMarks[j]])] };
  });
  try { return checkShot(theme, shot, { ...plan, allowed }, verified, anatomy); }
  catch (e) {
    if (!plan.doubt || !plan.chosen?.length || !plan.chosen.every((k) => catalog[k])) throw e;
    return plan.chosen;
  }
}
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
      // The storyboard's drawing check objected and its repairs were spent: the frame review below decides.
      if (plan.doubt) passage.doubt = plan.doubt;
      if (scene.kind === "storyboard") {
        // Allow only the specific generated candidates already qualified by the writer.
        const chosen = passageArtwork(P.theme, shot, plan, catalog, P.chalkGym?.anatomy);
        passage.assets = chosen.map((id) => ({ id, hash: catalog[id].hash, observed: catalog[id].visible }));
      }
    }
    persist(ctx);
    recordCheck(job, "artwork selection", "pass");
  } catch (e) {
    report.status = "unresolved";
    report.reason = e.message;
    if (!job.cancelled && !job.timedOut)
      recordCheck(job, "artwork selection", "fail", { passage: current ? report.passages.indexOf(current) + 1 : undefined, reason: e.message });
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
    // The same window the renderer plays: the motion words in spoken order.
    const window = motionWindow(seg, shot.motionOn, shot.motionEnd);
    const start = window ? seg.start + window.start : evidenceCueTime(seg, shot.motionOn),
      finish = window ? seg.start + window.end : evidenceCueTime(seg, shot.motionEnd);
    if (start !== undefined && finish !== undefined && finish > start) {
      // The middle cel can fall entirely between two samples of a short movement.
      for (const time of [start, (start + finish) / 2, finish])
        frames.push(Math.min(end, Math.max(first, Math.round(time * fps))));
    }
  }
  if (shot.pose === "movement" && shot.repsOn?.length) {
    // A counted loop: the far end of each repetition, and the frame its count lands on.
    for (const beat of repBeats([shot], [seg], 0, 0))
      for (const time of [beat.from + (beat.at - beat.from) * 0.49, beat.at])
        frames.push(Math.min(end, Math.max(first, Math.round(time * fps))));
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
// The count words of a looping movement with the times the renderer lands each repetition on. A count word the passage
// also says earlier ("Set two. One. Two.") is the later mention; a cue time takes the first, and the reviewer was given
// "Two" before "One" and called it a timing error (anime_025, 2026-12-08).
function counted(shot, seg) {
  if (shot.pose !== "movement" || !shot.repsOn?.length || !seg) return shot.repsOn;
  const beats = repBeats([shot], [seg], 0, 0);
  return beats.length === shot.repsOn.length ? shot.repsOn.map((word, k) => ({ word, time: Math.round(beats[k].at * 100) / 100 })) : shot.repsOn;
}

const framePrompt = [
  "Independently inspect the actual encoded picture. Each attached sheet shows one passage in chronological order,",
  "left to right and then top to bottom. Compare the visible subject, exercise or mechanism, permanent markings,",
  "any required muscle emphasis, and explicit phase or direction against its spoken passage and context. A neutral",
  "presenter is acceptable when introducing an idea. Ignore style preferences and cosmetic defects. A caption alone",
  "cannot demonstrate a required action or identify a precise region. Unrelated anatomy highlights, wrong",
  "equipment, missing essential teaching visuals, or reversed movement are failures. Only claim what the attached",
  "frames support. A continued shot includes a lead-in frame to show the preceding pose. Check requested camera and graphic cues against the visible target.",
  // The renderer's counting rule, which the reviewer read as "off by one rep" without it (anime_018, 2026-12-07).
  "When a passage lists countedRepetitions, each repetition of its looping movement finishes, back at the start pose, on",
  "the listed spoken word, and a count marker appears as that repetition completes: the first repetition is performed",
  "before the first count word and the figure rests after the last. That is correct, not a miscount.",
  "Each count is listed with the time its word is spoken as a count: when the passage also says that word earlier,",
  "the count is the listed time, not the earlier mention that spokenCues may give.",
  // The medium, which the reviewer held to the standard of filmed motion: a pulldown reel was flagged twice because the
  // bar was "never shown starting down", when the pose did change from overhead to face height on its cue (2026-12-08).
  "A drawn movement in these styles is three still drawings (start, halfway, far end) switched on spoken words, not",
  "filmed motion: one pose replacing another between two frames is the movement, and a pose held after its cue is",
  "correct. Never fail a passage for missing in-between motion, speed or a gradual start; do fail it when the pose",
  "the words need never appears.",
  "Also fail these production mistakes a viewer notices, even though they are visual: a character flipping direction",
  "within the passage; an impossible pose, extra or missing limbs; a caption, card or counter covering a face; colored",
  "fringes or leftover background patches around a cut-out figure.",
  // Facing is the drawing check's job, on the full-size strip. Here it was read from a head a few pixels wide and came
  // out both ways for one drawing ("faces away from the rack", then "faces the rack the whole time"); 9 of 21 Chalkboard
  // Gym objections were about facing, and the strips they named face their machine (2026-12-08).
  "Which way a figure faces relative to its rack, bench, machine or bar was checked on the full-size drawing before it",
  "was used, and frames this small have been misread both ways. When a figure seems to face away from its equipment,",
  'or its head and legs seem to point opposite ways, answer "uncertain" and say what you see: never "mismatch" for',
  "that alone, and never as the reason an otherwise correct passage fails.",
  'Return {"checks":[{"index":0,"verdict":"pass|mismatch|uncertain","reason":"visible evidence"}]}',
  "in attachment order."
].join(" ");
/**
 * The final frame check advises; it never costs the finished video. A mismatch flags the published reel (job.review,
 * and job.artworkIssue so the writer can try a repair), an "uncertain" verdict is a note, and a reviewer that could
 * not answer leaves the reel published as unreviewed.
 */
export async function reviewRender(ctx, review = codexJSON) {
  const { job, P, dir, out, totalFrames, artwork } = ctx;
  setStage(job, "Claude · checking rendered artwork", 98);
  const folder = path.join(dir, "artwork-frames");
  fs.mkdirSync(folder, { recursive: true });
  const issues = [], notes = [];
  let unfinished;
  try {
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
        countedRepetitions: counted(p.shot, job.segments[start + i]),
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
        // "uncertain": the frames could not settle it. That is for a person to look at, not a defect to repair.
        (p.review.verdict === "uncertain" ? notes : issues).push({ index: start + i, quote: p.quote, reason: p.review.reason,
          key: p.assets?.find(a => a.id.startsWith("asset:"))?.id, revision: p.revision });
      } else if (p.doubt) {
        // The frames pass a drawing that its own check doubted before the render: the doubt stays with the reel as a note.
        notes.push({ index: start + i, quote: p.quote, reason: "The drawing check before the render objected: " + p.doubt });
      }
    }
  } catch (e) {
    throwIfStopped(job);
    unfinished = e.message;
  }
  throwIfStopped(job);
  const line = (row) => "Passage " + (row.index + 1) + " “" + row.quote + "”: " + row.reason;
  for (const row of notes) {
    recordCheck(job, "frame review", "note", { passage: row.index + 1, reason: row.reason });
    log(job, "💬 Frame review could not confirm · " + line(row));
  }
  for (const row of issues) recordCheck(job, "frame review", "flag", { passage: row.index + 1, reason: row.reason });
  if (unfinished) recordCheck(job, "frame review", "flag", { reason: "Not reviewed: " + unfinished });
  if (issues.length) {
    const first = issues[0], reason = line(first);
    job.artworkIssue = { ...first, issues, reason, shot: artwork.passages[first.index].shot, repairable: artwork.kind === "storyboard" };
    artwork.status = "flagged";
    artwork.reason = reason;
    for (const row of issues) log(job, "🚩 Frame review · " + line(row));
  } else if (unfinished) {
    artwork.status = "unreviewed";
    artwork.reason = unfinished;
    log(job, "⚠ Frame review did not finish; the video is published unreviewed: " + unfinished);
  } else {
    artwork.status = "verified";
    recordCheck(job, "frame review", "pass");
  }
  job.review = {
    status: artwork.status,
    reason: artwork.reason,
    issues: issues.map((row) => ({ passage: row.index + 1, quote: row.quote, reason: row.reason })),
    notes: notes.map((row) => ({ passage: row.index + 1, quote: row.quote, reason: row.reason }))
  };
  persist(ctx);
}
