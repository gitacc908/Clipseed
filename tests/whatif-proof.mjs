// Controlled technical comparison only. Never writes to the pilot job or publishes a Studio reel.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { buildPage } from "../server/pult/build.js";
import { ensureChrome } from "../server/pult/chrome.js";
import { normalize } from "../server/params.js";
import { whatIfCode } from "../server/board/whatif.js";
import { stageWhatIf } from "../server/whatif-art.js";
import { ending } from "./fixtures/whatif-ending.mjs";
import { compileTracks, sample } from "../shared/whatif.ts";
import { layout } from "../src/whatif/world.ts";
const pilot = path.resolve(".jobs/my2twh7xb274");
const props = JSON.parse(fs.readFileSync(path.join(pilot, "props.json")));
const segment = props.segments.at(-1);
const shots = [structuredClone(ending)];
const name = process.argv.includes("--track")
  ? "track"
  : process.argv.includes("--fixed")
    ? "fixed"
    : "ending";
if (name !== "ending") {
  shots[0].events = shots[0].events.slice(0, 2);
  shots[0].views = [{ event: "rise", angle: "track" }];
}
const dir = path.resolve(".cache/whatif", name);
const code = whatIfCode(shots);
const { whatIf } = normalize({ theme: "whatif", text: segment.text, code, voiceMode: "silent" });
const production = { assets: whatIf.assets, tracks: compileTracks(shots, [segment], 24) };
if (name === "fixed") production.assets.cameras.track.frames.length = 1;
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, "Scene.tsx");
fs.writeFileSync(file, code);
const pageDir = path.join(dir, "page");
await buildPage(
  pageDir,
  { ...props, jobId: "comparison", segments: [segment], whatIf: production, voiceFile: "", musicFile: "" },
  file,
);
stageWhatIf(whatIf, path.join(pageDir, "public"));
const executablePath = await ensureChrome();
async function open() {
  const browser = await puppeteer.launch({ executablePath, headless: "shell" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(pathToFileURL(path.join(pageDir, "index.html")).href);
  async function seek(frame) {
    await page.evaluate((f) => window.__pult.seek(f), frame);
    return Buffer.from(await page.screenshot());
  }
  return { browser, page, seek };
}
const { browser, page, seek } = await open();
const output = path.join(dir, "frames");
fs.mkdirSync(output, { recursive: true });
try {
  const testFrame = Number(process.env.PROOF_FRAME) || (name === "ending" ? 576 : 533);
  const direct = await seek(testFrame);
  await seek(testFrame - 1);
  const next = await seek(testFrame);
  fs.writeFileSync(dir + "/direct.png", direct);
  fs.writeFileSync(dir + "/next.png", next);
  assert.ok(direct.equals(next), "seek differs after cut");
  const other = await open();
  try {
    assert.ok(direct.equals(await other.seek(testFrame)), "other browser differs");
  } finally {
    await other.browser.close();
  }
  let drift = 0;
  const quick = process.argv.includes("--quick");
  for (let f = 513; f <= (name === "ending" ? 669 : 549); f++) {
    if (
      quick &&
      ![513, 522, 534, 549, 550, 562, 575, 576, 585, 586, 591, 596, 607, 608, 618, 636, 669].includes(f)
    )
      continue;
    const bytes = await seek(f);
    if (f === testFrame) assert.ok(direct.equals(bytes));
    fs.writeFileSync(path.join(output, f + ".png"), bytes);
    const state = sample(production.tracks, f);
    const pose = layout(production.assets, state);
    const actual = await page.evaluate(() =>
      [...document.querySelectorAll("[data-foot],[data-hand]")].map((el) => {
        const m = el.getScreenCTM();
        const p = new DOMPoint(0, el.hasAttribute("data-foot") ? 5 : 0).matrixTransform(m);
        return [p.x, p.y];
      }),
    );
    const expected = [...pose.feet, ...(state.grab === 1 ? pose.hands.map((h) => h.grip) : [])];
    expected.forEach(([x, y], i) => {
      drift = Math.max(drift, Math.hypot(actual[i][0] - x, actual[i][1] - y));
    });
  }
  console.log("Seek matches sequential and second browser. Max anchor error (px)", drift);
  assert.ok(drift <= 2);
  if (!quick) {
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      "-framerate",
      "24",
      "-start_number",
      "513",
      "-i",
      output + "/%d.png",
      "-ss",
      String(513 / 24),
      "-i",
      pilot + "/audio.m4a",
      "-t",
      String((name === "ending" ? 157 : 37) / 24),
      "-c:v",
      "libx264",
      "-crf",
      "16",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      dir + "/" + name + ".mp4",
    ]);
  }
} finally {
  await browser.close();
}
