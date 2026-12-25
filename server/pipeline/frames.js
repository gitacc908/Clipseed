// Этап «кадры»: страница ролика собирается один раз, кадры рендерятся кусками в нескольких браузерах параллельно.
// Рендер — свой пульт (server/pult/: esbuild + Chrome + ffmpeg) или Remotion (RENDERER=remotion, запасной).
// Из лога рендера разбираются прогресс и метки кадров: [SFX]/[AMB] (звуки), [TEXTFIT] (текст ужат), [NOCLIP] (нет клипарта),
// [SHOT] (начала сцен — для контактного листа), [MAPHIDE] (подпись карты не видна), [CLUTTER] (выноска легла на подпись или войска), [SPARSE] (на карте меньше двух живых элементов), [CUTSHORT] / [LATE] (кусок «Героя» короче 3 с, деталь под конец куска). Строки меток у пульта и Remotion одинаковые.
import fs from "fs";
import path from "path";
import { clamp } from "../util.js";
import { ROOT, CLI_JS, RENDER_PARTS, PART_CONCURRENCY, X264_PRESET, RENDERER } from "../config.js";
import { run, killAll } from "../proc.js";
import { log, setStage } from "../job.js";
import { RENDER_PREFIX } from "../renders.js";
import { reserveRender } from "../render-output.js";
import { noteSfx } from "../sfx.js";
import { noteClutter, noteSparse, noteCut } from "../notes.js";
import { buildPage } from "../pult/build.js";
import { ensureChrome } from "../pult/chrome.js";
import { remotionConfig } from "../workspace.js";
import { frameCheckpoint, runCheckpointed } from "./whatif-resume.js";
import { metrics } from "../metrics.js";

const PULT_PART = path.join(ROOT, "server/pult/render-part.mjs");

/** ctx после этапа «props» → + out (готовый ролик), totalFrames, pieces (куски кадров), bundleDir. */
export async function framesStage(ctx) {
  const { job, P, dir, duration, width, height, propsPath, sceneFile, publicDir } = ctx;
  if (!sceneFile || !publicDir) throw new Error("Нет исходников или материалов задачи для рендера");
  // 6. Рендер: проект собирается один раз, кадры рендерятся кусками в нескольких браузерах
  //    параллельно (один Chrome рисует кадры по очереди — несколько дают ~2× быстрее),
  //    звук собирается ffmpeg-ом, куски склеиваются без пересжатия.
  const pult = RENDERER === "pult";
  if (!pult && !fs.existsSync(CLI_JS))
    throw new Error("Не найден Remotion CLI. Выполните: npm install");
  const comp = "AiScene";
  // имя ролика: префикс стиля + номер по порядку (stickman_007.mp4) — легко найти в папке
  const output = reserveRender(P.niche === "fitness" ? "fitness" : RENDER_PREFIX[P.theme] ?? "video");
  Object.assign(ctx, { output, out: output.file });
  job.output = output; job.outName = output.name;
  const out = output.file;
  const totalFrames = Math.round(duration * P.fps);
  // кусок не короче 4 с: запуск браузера ~3–5 с, короче — запуск съедает выигрыш
  const parts = clamp(Math.ceil(totalFrames / 120), 1, RENDER_PARTS);
  metrics.context(job, { renderer: RENDERER, frames: totalFrames, parts, width, height, fps: P.fps, videoSeconds: duration });
  log(
    job,
    `Рендер (${pult ? "пульт" : "Remotion"}): ${width}x${height}, ${P.fps} fps, ${duration.toFixed(1)} с (${totalFrames} кадров), параллельно: ${parts}`,
  );

  // «Хроника» ждёт подбор стоков до 25 мин (delayRender в src/stock) — первый кадр не обрываем раньше
  const timeoutMs = P.theme === "stock" ? 1800000 : 600000;
  let bundleDir, chrome;
  if (pult) {
    // Chrome пульта качается один раз (~100 МБ), потом берётся из .cache/chrome
    chrome = await metrics.measure(job, "browser", () => ensureChrome((k) => setStage(job, `Загрузка Chrome для рендера: ${Math.round(k * 100)}%`, 4)), { parent: "visual" });
    setStage(job, "Сборка проекта", 5);
    bundleDir = path.join(dir, "page"); // там же кэш кадров видео стоков (vframes) — удаляется вместе со страницей
    await metrics.measure(job, "build", () => buildPage(bundleDir, JSON.parse(fs.readFileSync(propsPath, "utf8")), sceneFile), { parent: "visual" });
  } else {
    setStage(job, "Сборка проекта", 4);
    bundleDir = path.join(dir, "bundle");
    fs.rmSync(bundleDir, { recursive: true, force: true });
    const configFile = remotionConfig(dir, sceneFile);
    await metrics.measure(job, "build", () => run(job, process.execPath, [CLI_JS, "bundle", "src/index.ts", `--out-dir=${bundleDir}`, `--config=${configFile}`, `--public-dir=${publicDir}`], (line) => {
      const b = line.match(/(\d+)%/);
      if (b) setStage(job, "Сборка проекта", 4 + Number(b[1]) * 0.02);
    }), { parent: "visual" });
  }

  // куски кадров
  const checkpoint = pult && P.whatIf?.board ? frameCheckpoint(ctx, bundleDir) : null;
  if (checkpoint) ctx.frameCheckpoint = checkpoint;
  const per = checkpoint ? Math.min(192, Math.ceil(totalFrames / parts)) : Math.ceil(totalFrames / parts);
  const count = Math.ceil(totalFrames / per);
  const done = new Array(count).fill(0);
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const a = i * per, b = Math.min(totalFrames - 1, a + per - 1);
    if (a > b) break;
    pieces.push({ i, a, b, file: path.join(dir, `part_${i}.mp4`) });
  }
  setStage(job, "Рендер кадров", 6);
  job.framesStartedAt = Date.now();
  job.totalFrames = totalFrames;
  await metrics.measure(job, "frames", async () => {
    const onLine = (pc, line) => {
      const preview = pult && line.match(/^\[PREVIEW\] (\d+)$/);
      if (preview) {
        job.previewFile = pc.file + ".jpg";
        job.previewFrame = Number(preview[1]);
        return;
      }
      if (line.includes("[SFX]") || line.includes("[AMB]")) return noteSfx(job, line);
      if (line.includes("[SHOT]")) {
        const m = line.match(/\[SHOT\] ([\d.]+)/);
        if (m) (job.shotStarts ??= new Set()).add(Number(m[1]));
        return;
      }
      if (line.includes("[TEXTFIT]")) {
        const m = line.replace(/\[[0-9;]*m/g, "").match(/\[TEXTFIT\] ([\d.]+)\|(\d+)\|(.*?)\s*$/);
        if (m) (job.textfit ??= new Map()).set(m[3] + "@" + m[1], { t: Number(m[1]), k: Number(m[2]), text: m[3] });
        return;
      }
      if (line.includes("[OVERLAP]")) {
        const m = line.replace(/\[[0-9;]*m/g, "").match(/\[OVERLAP\] ([\d.]+)\|(.*?)\|(.*?)\s*$/);
        // одна пара надписей приходит из нескольких кусков рендера — оставляем самый ранний момент
        if (m) {
          const map = (job.overlap ??= new Map()), key = [m[2], m[3]].sort().join("|"), t = Number(m[1]);
          if (!map.has(key) || map.get(key).t > t) map.set(key, { t, a: m[2], b: m[3] });
        }
        return;
      }
      if (line.includes("[OFFFRAME]")) {
        const m = line.replace(/\[[0-9;]*m/g, "").match(/\[OFFFRAME\] ([\d.]+)\|(.*?)\s*$/);
        if (m) {
          const map = (job.offframe ??= new Map()), t = Number(m[1]);
          if (!map.has(m[2]) || map.get(m[2]).t > t) map.set(m[2], { t, text: m[2] });
        }
        return;
      }
      if (line.includes("[CLUTTER]")) return noteClutter(job, line);
      if (line.includes("[SPARSE]")) return noteSparse(job, line);
      if (line.includes("[CUTSHORT]") || line.includes("[LATE]")) return noteCut(job, line);
      if (line.includes("[MAPHIDE]")) {
        // подпись карты погашена у края кадра или над субтитрами сразу после появления (src/kit/tactical/base.tsx)
        const m = line.replace(/\[[0-9;]*m/g, "").match(/\[MAPHIDE\] ([\d.]+)\|(.*?)\s*$/);
        if (m && !(job.maphide ??= new Map()).has(m[2])) job.maphide.set(m[2], { t: Number(m[1]), text: m[2] });
        return;
      }
      if (line.includes("[NOCLIP]")) {
        const m = line.replace(/\[[0-9;]*m/g, "").match(/\[NOCLIP\] (.+?)\s*$/);
        if (m) (job.noclip ??= new Set()).add(m[1]);
        return;
      }
      const n = pc.b - pc.a + 1;
      let isProgress = false;
      for (const m of line.matchAll(/(\d+)\s*\/\s*(\d+)/g)) {
        if (Number(m[2]) !== n) continue;
        isProgress = true;
        if (/encod/i.test(line)) continue;
        done[pc.i] = Math.max(done[pc.i], Number(m[1]));
        job.rendered = done.reduce((x, y) => x + y, 0);
        setStage(job, "Рендер кадров", 6 + (86 * job.rendered) / totalFrames);
      }
      if (!isProgress && pc.i === 0 && !/bundl|composition|codec|output|concurrency|getting/i.test(line))
        log(job, line.slice(0, 300));
    };
    const render = (pc, receive) =>
      run(
        job,
        process.execPath,
        pult
          ? [PULT_PART, bundleDir, pc.file, String(pc.a), String(pc.b)]
          : [
            CLI_JS, "render", bundleDir, comp, pc.file,
            `--props=${propsPath}`, "--codec=h264", `--x264-preset=${X264_PRESET}`, "--gl=angle",
            `--concurrency=${PART_CONCURRENCY}`, `--frames=${pc.a}-${pc.b}`, "--muted", `--timeout=${timeoutMs}`,
          ],
        receive,
        undefined,
        pult ? { PULT_PREVIEW_FILE: pc.file + ".jpg", PULT_CHROME_PATH: chrome, PULT_TIMEOUT: String(timeoutMs), PULT_PUBLIC_DIR: publicDir, PULT_SCENE_PATH: sceneFile, X264_PRESET } : undefined,
      );
    const renders = checkpoint
      ? runCheckpointed(job, pieces, parts, checkpoint, render, onLine)
      : pieces.map(pc => render(pc, line => onLine(pc, line)));
    try {
      await Promise.all(renders);
    } catch (e) {
      killAll(job); // упал один кусок — останавливаем остальные
      await Promise.allSettled(renders);
      throw e;
    }
  }, { parent: "visual" });

  Object.assign(ctx, { out, totalFrames, pieces, bundleDir });
}
