// Звуковые эффекты: метки из лога рендера → входы и фильтры ffmpeg для сведения звука.
// Компоненты кадра пишут в лог рендера «[SFX] время|имя|громкость» (короткий звук) и «[AMB] время|имя|громкость»
// (фоновая петля, 4 раза в секунду, пока источник в кадре). Имя «marker:0.80» — звук, обрезанный до 0.8 с.
import fs from "fs";
import path from "path";
import { SFX_USER, SFX_BUILTIN } from "./config.js";
import { log } from "./job.js";
import { acoustics } from "./whatif-sound.js";

const SFX_GAIN = 0.34; // эффекты относительно голоса
const AMB_GAIN = 0.165; // фон (костёр, дождь, ветер) — тише
const AMB_NAMES = { amb_fire: "костёр", amb_rain: "дождь", amb_wind: "ветер" };
// звуки ниш: кит шлёт обычные имена, а у канала свои (scripts/build_sfx.py --niche); нет файла — играет обычный
// наименьший промежуток между одинаковыми звуками, с (остальные — 0.06 с)
const MIN_GAP = { paper: 0.45, click: 0.12, marker: 1.2, tape: 0.4, pop: 0.12, pop2: 0.12, flip: 0.25 };
// звук под другим именем: «strike» — штрих креста тем же маркером, но без слияния (два штриха через 0.2 с)
const ALIAS = { strike: "marker" };
export const NICHE_SFX = {
  finance: { tick: "flap", done: "cash", slam: "stamp" }, // табло щёлкает флажками, счётчик — касса, штамп — резиновый
  tech: { tick: "blip", done: "beep_ok", thump: "impact_digital", click: "key", marker: "pencil" }, // цифровые тики, клавиши, карандаш
  crime: { tick: "typekey", click: "typekey", done: "typebell", slam: "stamp", thump: "boom_low", plop: "pin" }, // машинка, звонок каретки, кнопка в пробку, низкий удар
};
export function noteSfx(job, line) {
  const clean = line.replace(/\[[0-9;]*m/g, "");
  for (const m of clean.matchAll(/\[(SFX|AMB)\] ([\d.]+)\|([\w:.]+)\|([\d.]+)(?:\|(-?[\d.]+))?/g)) {
    const rec = { t: Number(m[2]), name: m[3], vol: Number(m[4]) };
    if (m[5] && Number.isFinite(+m[5])) rec.pan = Math.max(-1,Math.min(1,+m[5]));
    const map = m[1] === "SFX" ? (job.sfx ??= new Map()) : (job.amb ??= new Map());
    map.set(`${rec.name}@${rec.t.toFixed(2)}`, rec);
  }
}
function sfxFile(name) {
  for (const dir of [SFX_USER, SFX_BUILTIN])
    for (const ext of [".ogg", ".mp3", ".wav", ".m4a", ".flac"]) {
      const f = path.join(dir, name + ext);
      if (fs.existsSync(f)) return f;
    }
  return null;
}
/** Входы и фильтры ffmpeg для эффектов. first — номер первого свободного входа; niche — подмена звуков канала. */
export function sfxPlan(job, total, userVol, first, niche = "", performance = false) {
  const swap = NICHE_SFX[niche] ?? {};
  const inputs = [], filters = [], labels = [];
  const missing = new Set();
  // короткие звуки: не больше 3 в одном месте (50 мс) и не больше 400 на ролик
  const evs = [...(job.sfx?.values() ?? [])].filter((e) => e.t < total - 0.05).sort((a, b) => a.t - b.t);
  const kept = [];
  const lastAt = new Map();
  for (const e of evs) {
    if (kept.filter((k) => Math.abs(k.t - e.t) < 0.05).length >= 3) continue;
    const [base, trim] = e.name.split(":");
    // одинаковые звуки вплотную сливаются в один: шорох листов, клавиши, маркер не строчат очередью
    const gap = MIN_GAP[base] ?? 0.06;
    if (e.t - (lastAt.get(base) ?? -1e9) < gap) continue;
    lastAt.set(base, e.t);
    const src = ALIAS[base] && !sfxFile(base) ? ALIAS[base] : base;
    const file = (swap[src] && sfxFile(swap[src])) || sfxFile(src);
    if (!file) { missing.add(base); continue; }
    kept.push({ ...e, file, trim: trim ? Number(trim) : 0 });
    if (kept.length >= (performance ? Math.max(400, Math.ceil(total * 1.4)) : 400)) break;
  }
  const byFile = new Map();
  for (const e of kept) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
  let idx = first, n = 0;
  for (const [file, list] of byFile) {
    inputs.push("-i", file);
    const outs = list.map((_, k) => `[sx${idx}_${k}]`);
    filters.push(list.length > 1 ? `[${idx}:a]asplit=${list.length}${outs.join("")}` : `[${idx}:a]anull${outs[0]}`);
    list.forEach((e, k) => {
      const trim = e.trim > 0 ? `atrim=0:${e.trim.toFixed(2)},afade=t=out:st=${Math.max(0, e.trim - 0.12).toFixed(2)}:d=0.12,` : "";
      const stage = performance && path.dirname(file) === SFX_BUILTIN ? acoustics(e) : { filters: "", gain: 1 };
      const pan = performance && e.pan ? `pan=stereo|c0=${Math.sqrt(1-e.pan).toFixed(3)}*c0|c1=${Math.sqrt(1+e.pan).toFixed(3)}*c1,` : "";
      filters.push(`${outs[k]}${trim}${stage.filters}aformat=channel_layouts=stereo,${pan}adelay=${Math.round(e.t * 1000)}:all=1,volume=${(e.vol * SFX_GAIN * userVol * stage.gain).toFixed(3)}[se${n}]`);
      labels.push(`[se${n++}]`);
    });
    idx++;
  }
  // фоновые петли: метки подряд (разрыв ≤ 0.5 с) → отрезок; короче 0.6 с не звучит
  const ambSec = {};
  const byName = new Map();
  for (const a of job.amb?.values() ?? []) byName.set(a.name, [...(byName.get(a.name) ?? []), a]);
  for (const [name, list] of byName) {
    const file = sfxFile(name);
    if (!file) { missing.add(name); continue; }
    list.sort((a, b) => a.t - b.t);
    const runs = [];
    for (const a of list) {
      const last = runs[runs.length - 1];
      if (last && a.t - last.b <= 0.5) {
        if (performance && last.levels.at(-1).vol !== a.vol) last.levels.push(a);
        last.b = a.t;
        last.vol = Math.max(last.vol, a.vol);
      }
      else runs.push({ a: a.t, b: a.t, vol: a.vol, levels: [a] });
    }
    for (const r of runs) {
      const len = Math.min(total, r.b + 0.25) - r.a;
      if (len < 0.6) continue;
      inputs.push("-stream_loop", "-1", "-t", (len + 0.1).toFixed(2), "-i", file);
      const fade = Math.min(0.5, len / 3);
      // Fade changes of intensity inside a continuous bed without restarting
      // the loop every time the camera cuts. Each envelope uses local time.
      const gain = (vol) => (vol * AMB_GAIN * userVol).toFixed(5);
      let mix = "";
      if (r.levels.length > 1) {
        const adjustments = r.levels.slice(1).map((a, i) =>
          `(${gain(a.vol - r.levels[i].vol)})*clip((t-${(a.t-r.a).toFixed(2)})/0.21,0,1)`);
        mix = `volume='${gain(r.levels[0].vol)}+${adjustments.join("+")}':eval=frame,`;
      }
      const baseGain = mix ? 1 : (r.vol * AMB_GAIN * userVol).toFixed(3);
      if (performance && path.dirname(file) === SFX_BUILTIN && (name === "amb_wind" || name === "amb_rain"))
        mix += "highpass=f=55,lowpass=f=" + (name === "amb_wind" ? 1560 : 4080) + ",";
      filters.push(`[${idx}:a]aformat=channel_layouts=stereo,${mix}afade=t=in:st=0:d=${fade.toFixed(2)},afade=t=out:st=${(len - fade).toFixed(2)}:d=${fade.toFixed(2)},adelay=${Math.round(r.a * 1000)}:all=1,volume=${baseGain}[am${n}]`);
      labels.push(`[am${n++}]`);
      idx++;
      ambSec[name] = (ambSec[name] ?? 0) + len;
    }
  }
  if (missing.size) log(job, `⚠ Нет звуков: ${[...missing].join(", ")} (папки sfx/ и assets/sfx)`);
  const amb = Object.entries(ambSec).map(([k, v]) => `${AMB_NAMES[k] ?? k} ${Math.round(v)} с`).join(", ");
  const summary = kept.length || amb ? `Звуки: ${kept.length} эффектов${amb ? `, фон: ${amb}` : ""}` : "";
  return { inputs, filters, labels, summary };
}
