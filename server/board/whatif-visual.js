import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";
import { ROOT } from "../config.js";
import { whatIfAssets, stageWhatIf } from "../whatif-art.js";
import { buildPage } from "../pult/build.js";
import { ensureChrome } from "../pult/chrome.js";
import { throwIfStopped } from "../operation.js";
import { score } from "../../shared/whatif-ensemble.ts";
import { impacts } from "../../shared/whatif-cinema.ts";
import { estimates, validateEnsemble } from "./whatif-ensemble.js";
import { inspectScreen } from "./whatif-screen.js";
import { whatIfGuide } from "../whatif-guide.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { readBoardJSON } from "./artwork-repair.js";
import { recordCheck } from "../runlog.js";
import { rehearsalPlates } from "../../src/whatif/ensemble/camera.ts";

export function moments(tracks) {
  // Budget six rows per film. Prefer the opening, ending, callbacks,
  // new movement and changed ownership, with one event per passage.
  const pool = new Map();
  const objects = new Set(
    tracks.events.filter((e) => e.scene.design?.object).map((e) => e.id),
  );
  const detail = tracks.views.find(
    (v) => v.angle === "prop" && objects.has(v.event),
  );
  const contact = new Set([
    "give",
    "pass",
    "offer",
    "floorFive",
    "steady",
    "hook",
  ]);
  function rank(e) {
    if (e.payoff) return 10;
    if (e.remember || e.id === detail?.event) return 9;
    if (e.gesture) return 8;
    if (contact.has(e.action)) return 7;
    if (impacts.has(e.action)) return 6;
    if (e.linger) return 5;
    return objects.has(e.id) ? 4 : 1;
  }
  for (const e of tracks.events) {
    const priority = rank(e);
    const row = pool.get(e.passage);
    if (!row || priority > row.priority) pool.set(e.passage, { e, priority });
  }
  const list = [...pool.values()];
  if (!list.length) return [];
  list[0].priority += 20;
  list.at(-1).priority += 20;
  const selected = list
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6)
    .sort((a, b) => a.e.passage - b.e.passage);
  return selected.map(({ e }) => ({
    n: e.passage + 1,
    id: e.id,
    action: e.action,
    frames: [
      e.start +
        Math.floor((e.frame - e.start) * (e.action === "jump" ? 0.62 : 0.16)),
      e.frame,
      Math.max(e.frame, e.end - 2),
    ].map((frame) => Math.max(0, Math.min(tracks.length - 1, frame))),
  }));
}

// Build the normal Studio player from validated data. No user scene code,
// speech, uploads or additional generated artwork are needed for this pass.
export async function contactSheet(shots, segments, tracks, rows, dir, task) {
  const location = path.join(dir, "stage");
  const scene = path.join(dir, "Scene.tsx");
  const frames = rows.flatMap((r) => r.frames);
  const plates = rehearsalPlates(
    tracks,
    frames.map((start) => ({ start, end: start + 1 })),
  );
  const plan = whatIfAssets(shots, plates);
  const { whatIfCode } = await import("./whatif.js");
  fs.writeFileSync(scene, whatIfCode(shots));
  const width = 416,
    height = 234;
  await buildPage(
    location,
    {
      width,
      height,
      segments,
      fps: tracks.fps,
      durationInSeconds: segments.at(-1).end,
      theme: "whatif",
      whatIf: { assets: plan.assets, tracks },
    },
    scene,
  );
  stageWhatIf(plan, path.join(location, "public"));
  const browser = await puppeteer.launch({
    executablePath: await ensureChrome(),
    headless: true,
    args: ["--mute-audio"],
    protocolTimeout: 30000,
  });
  try {
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.setViewport({ width, height });
    await page.goto(pathToFileURL(path.join(location, "index.html")).href);
    const images = [];
    for (const frame of frames) {
      throwIfStopped(task);
      await page.evaluate((n) => window.__pult.seek(n), frame);
      images.push(
        await page.screenshot({
          type: "jpeg",
          quality: 89,
          encoding: "base64",
        }),
      );
    }
    const file = path.join(dir, "poses.jpg");
    const jpeg = await page.evaluate(
      async ({ images, width, height }) => {
        const c = document.createElement("canvas");
        c.width = width * 3;
        c.height = (height * images.length) / 3;
        const ctx = c.getContext("2d");
        for (const [i, data] of images.entries()) {
          const im = new Image();
          im.src = "data:image/jpeg;base64," + data;
          await im.decode();
          ctx.drawImage(im, (i % 3) * width, Math.floor(i / 3) * height);
        }
        return c.toDataURL("image/jpeg", 0.93).split(",")[1];
      },
      { images, width, height },
    );
    fs.writeFileSync(file, Buffer.from(jpeg, "base64"));
    return file;
  } finally {
    await browser.close();
  }
}
// For a held composition the most recent authored view may belong to an
// earlier event in this paragraph. Never guess another paragraph's camera.
function reviewedView(row, id) {
  const at = row.events.findIndex((e) => e.id === id);
  if (at < 0) throw Error("Missing reviewed event.");
  return row.views.findLast(
    (v) => row.events.findIndex((e) => e.id === v.event) <= at,
  );
}
export function repairPicture(board, lines, rows, fix) {
  if (
    !Number.isInteger(fix?.n) ||
    !rows.some((r) => r.n === fix.n) ||
    typeof fix.why !== "string" ||
    !fix.why.trim()
  )
    throw Error("Missing passage or visual evidence.");
  const next = structuredClone(board);
  const row = next[fix.n - 1],
    view = reviewedView(row, rows.find((r) => r.n === fix.n).id);
  if (fix.angle !== undefined) {
    if (
      !["wide", "low", "two", "listener", "face", "hands", "feet"].includes(
        fix.angle,
      )
    )
      throw Error("Unsupported angle.");
    view.angle = fix.angle;
    if (view.move === "slide" && view.angle !== "wide") delete view.move;
  }
  if (fix.move !== undefined) view.move = fix.move;
  if (fix.air !== undefined) row.design = { ...row.design, air: fix.air };
  if (JSON.stringify(row) === JSON.stringify(board[fix.n - 1]))
    throw Error("No visual change.");
  validateEnsemble(next, lines);
  const tracks = score(next, estimates(next, lines), 24);
  const result = inspectScreen(tracks);
  if (result.issues.length) throw Error(result.issues[0].reason);
  return next;
}
export async function visualReview(
  board,
  lines,
  task,
  onStage,
  ask,
  sheet = contactSheet,
) {
  let shots = board;
  const segments = estimates(shots, lines),
    tracks = score(shots, segments, 24);
  const rows = moments(tracks);
  const notes = [],
    edits = [];
  let reviewed = false;
  const reference = path.join(ROOT, "ui", "examples", "whatif.jpg");
  const prompt =
    whatIfGuide("SKILL", "review") +
    "\nRehearsal rows in order: " +
    JSON.stringify(
      rows.map(({ n, id, action }) => ({
        n,
        id,
        action,
        view: reviewedView(shots[n - 1], id),
        line: lines[n - 1],
      })),
    );
  const cache = artworkCheckpoint("whatif-pictures-v2", [prompt, board, rows]);
  let folder;
  try {
    let fixes = cache.read()?.fixes;
    if (!Array.isArray(fixes)) {
      onStage("What If · reviewing " + rows.length + " actions in pictures");
      folder = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-poses-"));
      let image;
      try {
        image = await sheet(shots, segments, tracks, rows, folder, task);
      } catch (error) {
        throwIfStopped(task);
        if (
          !/Target closed|Session closed|detached|closed the connection/i.test(
            error.message,
          )
        )
          throw error;
        task.log?.push("What If · restarting picture review browser");
        image = await sheet(shots, segments, tracks, rows, folder, task);
      }
      throwIfStopped(task);
      const answer = readBoardJSON(await ask(prompt, [image, reference]));
      throwIfStopped(task);
      if (!Array.isArray(answer?.fixes))
        throw Error("Unreadable picture review.");
      fixes = answer.fixes.slice(0, 4);
      cache.save({ fixes });
    }
    reviewed = true;
    for (const fix of fixes) {
      try {
        shots = repairPicture(shots, lines, rows, fix);
        edits.push({ n: fix.n, why: fix.why.slice(0, 240) });
      } catch (error) {
        notes.push({
          n: fix?.n,
          why: "Kept the original staging. " + error.message,
        });
      }
    }
    recordCheck(task, "storyboard", edits.length ? "retry" : "pass", {
      cause: "picture review",
      reviewed: rows.length,
      edits,
    });
  } catch (error) {
    throwIfStopped(task);
    notes.push({
      why: "Picture review unavailable. " + error.message.slice(0, 200),
    });
  } finally {
    if (folder) fs.rmSync(folder, { force: true, recursive: true });
  }
  for (const note of notes) {
    task.log?.push("What If · " + note.why);
    recordCheck(task, "storyboard", "flag", {
      cause: "picture review",
      reason: note.why,
    });
  }
  return {
    shots,
    notes,
    edits,
    passages: reviewed ? rows.map((r) => r.n) : [],
  };
}
