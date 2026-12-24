// Склейка частей в один ролик (окно «Склейка»).
// Длинный ролик собирается частями по ~2 минуты; лучшие части кладут в окно «Склейка» и склеивают одной кнопкой.
// Паузы на стыках: у каждой части 0.3 с до голоса и 0.7 с после — вместе секунда тишины; «убрать паузы» оставляет ~0.5 с.
import fs from "fs";
import path from "path";
import { ROOT, RENDERS, X264_PRESET } from "./config.js";
import { run, killAll } from "./proc.js";
import { RENDER_PREFIX, readRenderMeta } from "./renders.js";
import { reserveRender, probeRender, publishRender, discardRender } from "./render-output.js";
import { montageSources } from "./stock.js";
import { metrics } from "./metrics.js";

export const MONTAGE_UP = path.join(ROOT, ".cache", "montage_uploads");
export const montages = new Map();
/** ref — имя ролика из renders/ или «up:файл» (перетащенный файл из другой папки). */
export function montageFile(ref) {
  const r = String(ref ?? "");
  if (r.startsWith("up:")) { const f = path.join(MONTAGE_UP, path.basename(r.slice(3))); return fs.existsSync(f) ? f : null; }
  const f = path.join(RENDERS, path.basename(r));
  return /\.(mp4|mov|mkv|webm)$/i.test(f) && fs.existsSync(f) ? f : null;
}
export const probeVideo = probeRender;
export async function runMontage(m) {
  m.status = "running";
  metrics.begin(m, "montage", { parts: m.refs?.length, trim: !!m.trim }); metrics.start(m);
  try {
    if (m.cancelled) throw new Error("Отменено");
    await renderMontage(m);
    if (m.cancelled) throw new Error("Отменено");
    m.status = "done";
  } catch (e) {
    m.status = m.cancelled ? "cancelled" : "error";
    m.error = e.message + (e.tail ? "\n" + e.tail.slice(-6).join("\n") : "");
    throw new Error(m.error, { cause: e }); // пакет сохраняет и подробности ffmpeg для продолжения
  } finally {
    try { discardRender(m.output); }
    finally { metrics.context(m, { output: m.outName, videoSeconds: m.total }); await metrics.finish(m); }
  }
}

/** Статус остаётся running до завершения процесса: /api/busy не освобождается раньше времени. */
export function cancelMontage(m) {
  if (m?.status !== "running") return;
  m.cancelled = true;
  killAll(m);
}

// Explicit cuts use source seconds. A repeated ref can supply both a shot and its replay.
export function montageCuts(cuts, infos) {
  if (!Array.isArray(cuts) || cuts.length !== infos.length) throw new Error("Choose one cut per clip.");
  return infos.map(({ duration }, i) => {
    const { start, end, speed = 1 } = cuts[i] ?? {};
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 ||
        Math.round((end - start) * 1000) < 100 || !Number.isFinite(duration) || end > duration || ![0.5, 1].includes(speed))
      throw new Error(`Check the start, end and playback speed of clip ${i + 1}.`);
    return { a: start, b: end, speed };
  });
}

async function renderMontage(m) {
  const files = m.refs.map(montageFile);
  if (!files.length || files.some((f) => !f)) throw new Error("Не найдены исходные части для склейки");
  // Последовательно: отмена/ошибка не оставляет другие ffprobe работающими после завершения склейки.
  const infos = [];
  await metrics.measure(m, "probe", async () => { for (const file of files) infos.push(await probeVideo(file, m)); });
  if (m.cancelled) throw new Error("Отменено");
  const W = infos[0].width, H = infos[0].height, F = Math.round(infos[0].fps) || 30;
  metrics.context(m, { width: W, height: H, fps: F });
  // отрезки частей: на стыках паузы короче (по сведениям о сборке; у чужих файлов — целиком)
  const segs = m.cuts !== undefined ? montageCuts(m.cuts, infos) : files.map((f, i) => {
    const meta = m.refs[i].startsWith("up:") ? null : readRenderMeta(f);
    let a = 0, b = infos[i].duration;
    if (m.trim && meta) {
      if (i > 0 && !meta.intro) a = Math.max(0, meta.lead - 0.15);
      if (i < files.length - 1 && meta.voiceEnd > 0) b = Math.min(b, meta.voiceEnd + 0.35);
    }
    return { a, b: Math.max(a + 0.1, b), meta };
  });
  const seconds = (sg) => (sg.b - sg.a) / (sg.speed ?? 1);
  const total = segs.reduce((x, sg) => x + seconds(sg), 0);
  const args = ["-y"];
  files.forEach((f, i) => {
    // Seek in long recordings before decoding. The filter then starts at zero.
    const sg = segs[i];
    if (sg.speed) args.push("-ss", sg.a.toFixed(3), "-t", (sg.b - sg.a).toFixed(3));
    args.push("-i", f);
  });
  let extra = files.length, filter = "";
  const labels = [];
  segs.forEach((sg, i) => {
    const range = sg.speed ? "" : `start=${sg.a.toFixed(3)}:end=${sg.b.toFixed(3)}`;
    const length = seconds(sg).toFixed(3);
    const video = sg.speed ? `setpts=(PTS-STARTPTS)/${sg.speed}` : `trim=${range},setpts=PTS-STARTPTS`;
    // Fractional source timestamps can add or drop one frame at each cut.
    const align = sg.speed ? `,tpad=stop_mode=clone:stop=2,trim=duration=${length}` : "";
    filter += `[${i}:v]${video},scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${F}${align}[v${i}];`;
    if (infos[i].audio) {
      const tempo = sg.speed === 0.5 ? ",atempo=0.5" : "";
      const audio = sg.speed
        ? `asetpts=PTS-STARTPTS${tempo},apad,atrim=duration=${length}`
        : `atrim=${range},asetpts=PTS-STARTPTS`;
      filter += `[${i}:a]${audio},aformat=sample_rates=48000:channel_layouts=stereo[a${i}];`;
    }
    else { args.push("-f", "lavfi", "-t", length, "-i", "anullsrc=r=48000:cl=stereo"); filter += `[${extra++}:a]anull[a${i}];`; }
    labels.push(`[v${i}][a${i}]`);
  });
  filter += `${labels.join("")}concat=n=${files.length}:v=1:a=1[v][a]`;
  const pre = (RENDER_PREFIX[segs[0].meta?.theme] ?? "video") + "_full";
  const output = reserveRender(pre); m.output = output; m.outName = output.name;
  const out = output.file;
  const fpath = path.join(output.dir, "mix.txt");
  fs.writeFileSync(fpath, filter, "utf8");
  // Keep file-based filter graphs compatible with Ubuntu 24.04's FFmpeg 6.1.
  args.push("-filter_complex_script", fpath, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", X264_PRESET, "-crf", "18", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out);
  m.total = total;
  try {
    await metrics.measure(m, "montage", () => run(m, "ffmpeg", args, (line) => {
      const t = line.match(/time=(\d+):(\d+):([\d.]+)/);
      if (t) m.progress = Math.min(99, Math.round(((+t[1] * 3600 + +t[2] * 60 + +t[3]) / total) * 100));
    }, 0));
  } finally {
    fs.rmSync(fpath, { force: true });
  }
  if (m.cancelled) throw new Error("Отменено");
  // «Хроника»: общий файл источников кадров из файлов частей
  const sources = montageSources(m.refs, m.outName, RENDERS, output);
  m.url = await metrics.measure(m, "publish", () => publishRender(output, m, total));
  m.sources = sources; m.progress = 100;
}
