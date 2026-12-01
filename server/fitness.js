// Личная ниша «Фитнес» (поверх «Хроники», карточка — только при studio-private.json): анатомический манекен в Blender.
// ИИ пишет не Scene.tsx, а описание ролика в JSON (prompts/styles/fitness.md): движения, подсветка мышц, выноски, ракурсы.
// Время — секунды от начала ролика или слово-метка из текста озвучки («core», «squeeze#2» — второе вхождение).
// Конвейер: проверка описания до озвучки (params.js) → голос → props → fitnessStage: метки → секунды, Blender
// (server/fitness/render_shot.py) рендерит кадры в public задачи, точки мышц → anchors.json → Scene.tsx-обёртка
// с src/fitness (кадры Blender фоном, заголовки, субтитры, выноски) → обычный рендер пульта, звук, проверки.
// Персонаж, мышцы, движения и ракурсы — fitness/library.json; файлы ниши в выкладку коллегам не входят (PRIVATE).
import fs from "fs";
import path from "path";
import { lintWorkout } from "./fitness/workout.js";
import { ROOT } from "./config.js";
import { run } from "./proc.js";
import { log, setStage } from "./job.js";

export const LIBRARY = path.join(ROOT, "fitness", "library.json");
const SCRIPT = path.join(ROOT, "server", "fitness", "render_shot.py");
const STEAM_BLENDER = "C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe";

// Blender по порядку: BLENDER → Steam (Windows) → свой из установщика Linux (.runtime/blender) → blender из PATH
const OWN_BLENDER = path.join(ROOT, ".runtime", "blender", "blender");
const WORKOUT_BLENDER = path.join(ROOT, ".runtime", "gainscan-blender", process.platform === "win32" ? "blender.exe" : "blender");
export function blenderPath({ workout = false } = {}) {
  return process.env.BLENDER || [STEAM_BLENDER, OWN_BLENDER, ...(workout ? [WORKOUT_BLENDER] : [])].find(file => fs.existsSync(file)) || "blender";
}

/** Библиотека ниши; character.blend можно указать относительно папки библиотеки (так кладёт установщик для Linux). */
export function loadLibrary(file = LIBRARY) {
  try {
    const lib = JSON.parse(fs.readFileSync(file, "utf8"));
    if (lib?.character?.blend && !path.isAbsolute(lib.character.blend) && !/^[a-z]:[\\/]/i.test(lib.character.blend))
      lib.character.blend = path.resolve(path.dirname(file), lib.character.blend);
    return lib;
  } catch { return null; }
}

/** Текст из поля «Код сцены» → объект описания (лишние ``` и пояснения вокруг { … } отрезаются). */
export function parseShot(code) {
  const s = String(code || "").trim().replace(/^```[a-z]*\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("Описание «Фитнеса» — нужен JSON-объект { … } (без пояснений). Попросите ИИ прислать только его.");
  let obj;
  try { obj = JSON.parse(s.slice(a, b + 1)); }
  catch (e) { throw new Error("Описание «Фитнеса» — не JSON: " + e.message + ". Попросите ИИ прислать JSON целиком, без комментариев."); }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("Описание «Фитнеса» должно быть объектом { … }");
  return obj;
}

// ───────────── слова-метки ─────────────
const norm = (s) => String(s).toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tokens = (s) => norm(s).split(" ").filter(Boolean);
const splitCue = (cue) => { const m = /^(.*?)#(\d+)$/.exec(String(cue).trim()); return m ? [m[1], +m[2]] : [String(cue).trim(), 1]; };

/** Есть ли фраза-метка в тексте (n-е вхождение). */
export function cueInText(cue, text) {
  const [phrase, nth] = splitCue(cue);
  const want = tokens(phrase), all = tokens(text);
  if (!want.length) return false;
  let seen = 0;
  for (let i = 0; i + want.length <= all.length; i++) if (want.every((w, k) => all[i + k] === w) && ++seen === nth) return true;
  return false;
}

/** Время начала фразы-метки в озвучке; words — [{w, start, end}] с абсолютным временем (от начала ролика). */
export function cueTime(cue, words) {
  const [phrase, nth] = splitCue(cue);
  const want = tokens(phrase);
  const flat = [];
  for (const w of words) for (const t of tokens(w.w)) flat.push({ t, start: w.start });
  let seen = 0;
  for (let i = 0; i + want.length <= flat.length; i++)
    if (want.length && want.every((w, k) => flat[i + k].t === w) && ++seen === nth) return flat[i].start;
  return null;
}

// ───────────── проверка описания (до озвучки) ─────────────
const KEYS = ["moves", "glow", "labels", "titles", "camera", "drift", "draft", "pops", "punch", "dof", "blur"];
const isTime = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0) || (typeof v === "string" && v.trim() !== "");

/** Все ошибки описания разом; text — текст озвучки (метки должны в нём быть). */
export function lintFitness(shot, text, lib) {
  if (Object.hasOwn(shot, "workout")) return lintWorkout(shot, text);
  if (!lib) return ["Нет библиотеки «Фитнеса» (fitness/library.json) — ниша на этом компьютере не настроена"];
  const errs = [];
  const time = (v, where) => {
    if (!isTime(v)) errs.push(`${where}: время — число секунд или слово из текста`);
    else if (typeof v === "string" && !cueInText(v, text)) errs.push(`${where}: слова-метки «${v}» нет в тексте озвучки`);
  };
  for (const k of Object.keys(shot)) if (!KEYS.includes(k)) errs.push(`лишнее поле «${k}» (есть: ${KEYS.join(", ")})`);
  const moves = shot.moves;
  if (!Array.isArray(moves) || !moves.length) errs.push("moves — нужен список движений");
  let pose = lib.startPose || "stand";
  (Array.isArray(moves) ? moves : []).forEach((m, i) => {
    const spec = lib.moves[m?.move];
    if (!spec) return errs.push(`moves[${i}]: движения «${m?.move}» нет; есть ${Object.keys(lib.moves).join(", ")}`);
    if (spec.kind === "transition") {
      if (spec.from !== pose) errs.push(`moves[${i}] «${m.move}» начинается из позы «${spec.from}», а персонаж в «${pose}»`);
      if (m.hold != null || m.until != null || m.timer) errs.push(`moves[${i}] «${m.move}» — переход своей длины, hold/until/timer не нужны`);
      pose = spec.to;
    } else {
      if (spec.pose !== pose) errs.push(`moves[${i}] «${m.move}» — удержание в позе «${spec.pose}», а персонаж в «${pose}»`);
      if (m.hold != null && !(typeof m.hold === "number" && m.hold > 0)) errs.push(`moves[${i}].hold — число секунд больше 0`);
      if (m.until != null) time(m.until, `moves[${i}].until`);
    }
  });
  const muscle = (m, where) => { if (!lib.muscles[m]) errs.push(`${where}: мышцы «${m}» нет; есть ${Object.keys(lib.muscles).join(", ")}`); };
  for (const [key, list] of [["glow", shot.glow], ["labels", shot.labels]]) {
    if (list == null) continue;
    if (!Array.isArray(list)) { errs.push(`${key} — список`); continue; }
    list.forEach((g, i) => {
      muscle(g?.muscle, `${key}[${i}]`);
      time(g?.from, `${key}[${i}].from`);
      if (g?.to != null) time(g.to, `${key}[${i}].to`);
      if (typeof g?.from === "number" && typeof g?.to === "number" && g.to <= g.from) errs.push(`${key}[${i}]: to раньше from`);
      if (key === "labels" && g?.text != null && (typeof g.text !== "string" || g.text.length > 18)) errs.push(`labels[${i}].text — до 18 символов`);
    });
  }
  if (shot.titles != null) {
    if (!Array.isArray(shot.titles)) errs.push("titles — список");
    else shot.titles.forEach((t, i) => {
      time(t?.at, `titles[${i}].at`);
      if (typeof t?.text !== "string" || !t.text.trim() || t.text.length > 22) errs.push(`titles[${i}].text — заголовок до 22 символов`);
    });
  }
  const views = new Set(Object.values(lib.views || {}).flat());
  if (shot.camera != null) {
    if (!Array.isArray(shot.camera) || !shot.camera.length) errs.push("camera — список ракурсов");
    else shot.camera.forEach((c, i) => {
      if (c?.view == null && c?.focus != null) muscle(c.focus, `camera[${i}].focus`);
      else if (!views.has(c?.view)) errs.push(`camera[${i}]: ракурса «${c?.view}» нет; есть ${[...views].join(", ")} (или focus: мышца)`);
      if (i === 0 && c?.at !== 0 && c?.at != null) errs.push("camera[0].at — первый ракурс с 0");
      else if (i > 0) time(c?.at, `camera[${i}].at`);
    });
  }
  if (shot.drift != null && !(typeof shot.drift === "number" && shot.drift >= 0 && shot.drift <= 0.3)) errs.push("drift — число от 0 до 0.3");
  if (shot.pops != null) {
    if (!Array.isArray(shot.pops)) errs.push("pops — список");
    else shot.pops.forEach((p, i) => {
      time(p?.at, `pops[${i}].at`);
      if (typeof p?.text !== "string" || !p.text.trim() || p.text.length > 14) errs.push(`pops[${i}].text — до 14 символов («+40% CORE», «30 SEC»)`);
    });
  }
  if (shot.punch != null) {
    if (!Array.isArray(shot.punch)) errs.push("punch — список времён");
    else shot.punch.forEach((p, i) => time(p, `punch[${i}]`));
  }
  return errs;
}

// ───────────── метки → секунды (после озвучки) ─────────────
/** Описание ИИ + слова озвучки → описание для Blender (только числа) и данные для надписей. */
export function resolveShot(shot, words, duration, lib, size) {
  const missing = [];
  const t = (v, where) => {
    if (typeof v === "number") return v;
    const s = cueTime(v, words);
    if (s == null) { missing.push(`${where}: «${v}»`); return 0; }
    return +Math.max(0, s - 0.05).toFixed(3); // чуть раньше слова — подсветка успевает загореться
  };
  const glow = (shot.glow || []).map((g, i) => ({ muscle: g.muscle, from: t(g.from, `glow[${i}]`), ...(g.to != null ? { to: t(g.to, `glow[${i}]`) } : {}),
    ...(g.fade != null ? { fade: g.fade } : {}), ...(g.pulse === false ? { pulse: false } : {}) }));
  const labels = (shot.labels || []).map((g, i) => {
    const from = t(g.from, `labels[${i}]`);
    return { muscle: g.muscle, from, to: g.to != null ? t(g.to, `labels[${i}]`) : duration, text: (g.text || lib.muscles[g.muscle]?.label || g.muscle).toUpperCase(), color: lib.muscles[g.muscle]?.color || "#ffffff" };
  });
  const titles = (shot.titles || []).map((x, i) => ({ at: t(x.at, `titles[${i}]`), text: String(x.text).toUpperCase() }))
    .sort((a, b) => a.at - b.at)
    .map((x, i, a) => ({ from: x.at, to: i + 1 < a.length ? a[i + 1].at : duration, text: x.text }));
  const pops = (shot.pops || []).map((p, i) => ({ at: t(p.at, `pops[${i}]`), text: String(p.text).toUpperCase() }));
  const punches = (shot.punch || []).map((p, i) => t(p, `punch[${i}]`));
  const timers = (shot.moves || []).flatMap((m, i) => (m.timer ? [i] : [])); // номера удержаний с таймером — время даст Blender
  const blender = {
    duration, resolution: [size.width, size.height], draft: !!shot.draft, drift: shot.drift ?? 0.05,
    ...(shot.dof ? { dof: true } : {}), ...(shot.blur ? { blur: true } : {}),
    moves: shot.moves.map((m, i) => ({ move: m.move, ...(m.hold != null ? { hold: m.hold } : {}), ...(m.until != null ? { until: t(m.until, `moves[${i}].until`) } : {}) })),
    glow,
    labels: [...new Set(labels.map((l) => l.muscle))],
    camera: (shot.camera || [{ at: 0, view: (lib.views[lib.startPose || "stand"] || [])[0] }]).map((c, i) => ({ ...c, at: i === 0 ? 0 : t(c.at, `camera[${i}]`) })),
  };
  if (missing.length) throw new Error("Описание «Фитнеса»: слова-метки не нашлись в озвучке — " + missing.join(", "));
  return { blender, overlay: { titles, labels, pops, punches, timers } };
}

/** Путь выноски: одна сторона мышцы на всю выноску (лучше видна в среднем — не прыгает с левой на правую),
 *  положение сглажено по 5 кадрам, но не через склейку (скачок больше 6 % кадра). sides — {L|R|C: [[x, y, смотрит], …]},
 *  f0..f1 — кадры выноски (с 0). → { track: [[x, y], …], facing } или null. */
export function labelTrack(sides, f0, f1) {
  let best = null, bestF = -Infinity;
  for (const arr of Object.values(sides || {})) {
    const seg = arr.slice(f0, Math.max(f0 + 1, f1));
    if (!seg.length) continue;
    const m = seg.reduce((a, p) => a + p[2], 0) / seg.length;
    if (m > bestF) { best = seg; bestF = m; }
  }
  if (!best) return null;
  const runs = [0];
  for (let i = 1; i < best.length; i++) if (Math.hypot(best[i][0] - best[i - 1][0], best[i][1] - best[i - 1][1]) > 0.06) runs.push(i);
  runs.push(best.length);
  const track = [];
  for (let r = 0; r + 1 < runs.length; r++) for (let i = runs[r]; i < runs[r + 1]; i++) {
    let sx = 0, sy = 0, n = 0;
    for (let k = Math.max(runs[r], i - 2); k <= Math.min(runs[r + 1] - 1, i + 2); k++) { sx += best[k][0]; sy += best[k][1]; n++; }
    track.push([+(sx / n).toFixed(4), +(sy / n).toFixed(4)]);
  }
  return { track, facing: +bestF.toFixed(2) };
}

/** Код обёртки сцены: кадры Blender фоном + надписи (src/fitness). */
export function sceneCode(data) {
  return `// Сцена «Фитнеса» собрана студией из описания ИИ (server/fitness.js). Править — описание, не этот файл.
import { FitnessScene } from "../src/fitness";
import type { BaseProps } from "../src/types";

const DATA = ${JSON.stringify(data)};

export const Scene = (p: BaseProps) => <FitnessScene {...p} data={DATA} />;
`;
}

// ───────────── этап сборки ─────────────
/** ctx после props → кадры Blender в public задачи, Scene.tsx задачи. */
export async function fitnessStage(ctx) {
  const { job, P, dir, publicDir, duration, width, height } = ctx;
  const lib = loadLibrary();
  if (!lib) throw new Error("Нет fitness/library.json — ниша «Фитнес» на этом компьютере не настроена");
  if (!fs.existsSync(lib.character.blend)) throw new Error("Нет файла персонажа Blender: " + lib.character.blend);
  const shot = parseShot(P.code);
  const words = (job.segments || []).flatMap((s) => s.words || []);
  const { blender, overlay } = resolveShot(shot, words, duration, lib, { width, height });
  const shotFile = path.join(dir, "fitness-shot.json");
  fs.writeFileSync(shotFile, JSON.stringify(blender, null, 1), "utf8");
  const out = path.join(publicDir, "fitness");
  fs.mkdirSync(out, { recursive: true });
  setStage(job, "Blender: проверка описания и камера", 3);
  log(job, `Blender: ${blender.draft ? "черновик 25 %" : "полное качество"}, ${duration.toFixed(1)} с`);
  const errors = [];
  try {
    await run(job, blenderPath(), ["-b", lib.character.blend, "--python-exit-code", "3", "--python", SCRIPT, "--", shotFile, LIBRARY, out], (line) => {
      const err = /\[SHOT-ERROR\]\s*(.*)/.exec(line);
      if (err) return errors.push(err[1]);
      const fr = /\[SHOT\] кадр (\d+)\/(\d+)/.exec(line);
      if (fr) {
        const [n, total] = [+fr[1], +fr[2]];
        setStage(job, `Blender: кадр ${n} из ${total}`, 3 + Math.round((30 * n) / total));
        if (n === 1 || n % 100 === 0) log(job, `Blender: кадр ${n} из ${total}`);
      } else if (/\[SHOT\]/.test(line)) log(job, "Blender: " + line.replace(/.*\[SHOT\]\s*/, ""));
    }, 0);
  } catch (e) {
    if (errors.length) throw new Error("Описание «Фитнеса» с ошибками:\n- " + errors.join("\n- "));
    throw e;
  }
  const anchors = JSON.parse(fs.readFileSync(path.join(out, "anchors.json"), "utf8"));
  const timeline = JSON.parse(fs.readFileSync(path.join(out, "timeline.json"), "utf8"));
  log(job, "Blender: движения — " + timeline.moves.map((m) => `${m.move} ${m.from}–${m.to} с`).join(", "));
  // движения дольше озвучки (персонаж встаёт после последнего слова) — ролик удлиняется до конца движения
  if (anchors.frames > Math.round(duration * 30) + 1) {
    ctx.duration = (anchors.frames - 1) / 30;
    job.duration = +ctx.duration.toFixed(2);
    const props = JSON.parse(fs.readFileSync(ctx.propsPath, "utf8"));
    props.durationInSeconds = ctx.duration;
    fs.writeFileSync(ctx.propsPath, JSON.stringify(props), "utf8");
    log(job, `Ролик удлинён до ${ctx.duration.toFixed(1)} с — движения заканчиваются позже голоса`);
  }
  const tillEnd = (x) => (x.to >= duration - 0.001 ? { ...x, to: ctx.duration } : x); // «до конца» — и после удлинения
  const labels = overlay.labels.map(tillEnd).flatMap((l) => {
    const f0 = Math.max(0, Math.round(l.from * 30)), f1 = Math.min(anchors.frames, Math.round(l.to * 30) + 1);
    const tr = labelTrack(anchors.muscles[l.muscle], f0, f1);
    return tr ? [{ ...l, start: f0, track: tr.track, dim: tr.facing < -0.25 }] : [];
  });
  const data = {
    frames: anchors.frames,
    titles: overlay.titles.map(tillEnd),
    labels,
    pops: overlay.pops,
    punches: overlay.punches,
    timers: overlay.timers.map((i) => timeline.moves[i]).filter(Boolean).map((m) => ({ from: m.from, to: m.to })),
    cuts: timeline.cuts || [],
  };
  ctx.sceneFile = path.join(dir, "Scene.tsx");
  fs.writeFileSync(ctx.sceneFile, sceneCode(data), { flag: "wx" });
}
