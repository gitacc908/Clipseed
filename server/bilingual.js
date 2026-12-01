// Двуязычная озвучка (стиль «Урок»): объяснение — голосом родного языка, вставки {ar: …} / {zh: …} / {en: …} — голосом
// носителя изучаемого языка. Два заказа вместо десятков мелких:
//   1) все вставки одним текстом через паузы → звук носителя режется по паузам на куски;
//   2) объяснение, где на месте каждой вставки короткая пауза {{pause=0.6}} → звук диктора режется в этих паузах,
//      вставки вклеиваются внутрь (дальше речь со сдвигом) — голоса не накладываются, как бы сервис ни сократил паузу.
// Паузы ищет ffmpeg silencedetect — не зависит от языка и от того, как сервис делит иероглифы и вязь на слова; примерное
// место паузы — по таймингам слов сервиса. Синтез передаётся снаружи: synth(text, which) → { file, timing } (which —
// "native" | "target"; timing — путь к json таймингов или ""), текст — с разметкой пауз Lumean {{pause=X}}.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { readTimingWords } from "./voicefile.js";
import { throwIfStopped } from "./operation.js";

/** Метка вставки: {ar: كِتَابٌ}, {zh: 我有一本书}, {en: I have a book}, {pt-BR: …}. */
export const LANG_MARK = /\{([a-z]{2,3}(?:-[A-Za-z]{2,4})?):\s*([^{}]+?)\s*\}/g;
/** Текст без разметки: вставка остаётся своими словами (для поиска абзацев в таймингах). */
export const stripMarks = (t) => String(t).replace(LANG_MARK, "$2");
/** Есть ли в тексте вставки на другом языке. */
export const hasMarks = (t) => new RegExp(LANG_MARK.source).test(String(t));
/** Абзац → куски по порядку: { lang: "" | "ar", text }. */
export function langParts(text) {
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(new RegExp(LANG_MARK.source, "g"))) {
    if (m.index > last) out.push({ lang: "", text: text.slice(last, m.index) });
    out.push({ lang: m[1], text: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ lang: "", text: text.slice(last) });
  return out.filter((p) => p.text.trim());
}

// пауза между вставками в заказе носителя (по ней звук носителя режется на куски)
export const TARGET_GAP = 0.9;

const ff = (args, job = {}) => new Promise((resolve, reject) => {
  throwIfStopped(job);
  const p = spawn("ffmpeg", ["-hide_banner", "-nostats", ...args], { windowsHide: true });
  (job.children ??= new Set()).add(p);
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  p.on("error", reject);
  p.on("close", (c) => {
    job.children.delete(p);
    try { throwIfStopped(job); } catch (e) { return reject(e); }
    c === 0 ? resolve(err) : reject(new Error("ffmpeg: " + err.slice(-400)));
  });
});
const duration = async (f, job) => {
  const err = await ff(["-i", f, "-f", "null", "-"], job);
  const m = [...err.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop();
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
};
/** Тишины длиннее min секунд: [{ start, end }]. */
async function silences(f, min = 0.35, job) {
  const err = await ff(["-i", f, "-af", `silencedetect=noise=-38dB:d=${min}`, "-f", "null", "-"], job);
  const out = [];
  let s = null;
  for (const line of err.split(/\r?\n/)) {
    const a = /silence_start: ([\d.]+)/.exec(line), b = /silence_end: ([\d.]+)/.exec(line);
    if (a) s = Number(a[1]);
    if (b && s != null) { out.push({ start: s, end: Number(b[1]) }); s = null; }
  }
  return out;
}

/** Слова вставки с временем: по пробелам (иероглифы без пробелов — одним «словом»), время — по длине слов. */
function spread(text, t0, t1, lang) {
  const ws = String(text).trim().split(/\s+/).filter(Boolean);
  const total = ws.reduce((a, w) => a + w.length + 1, 0) || 1;
  let t = t0;
  return ws.map((w) => {
    const d = ((w.length + 1) / total) * (t1 - t0);
    const r = { word: w, start: +t.toFixed(3), end: +(t + d * 0.92).toFixed(3), lang };
    t += d;
    return r;
  });
}

/**
 * Озвучить абзацы урока двумя голосами → { audio, timing } в папке out (имена файлов).
 * chunks — абзацы с метками {xx: …}; synth — см. шапку; log — строка в журнал. Кэш — по тексту и ключу голосов (voicesKey).
 */
// версия склейки в ключе кэша: поменял способ склейки — подними (иначе возьмётся старый файл)
export async function bilingualVoice(chunks, { synth, out, voicesKey = "", log = () => {}, job = {} }) {
  throwIfStopped(job);
  const k = crypto.createHash("sha1").update("splice2|" + voicesKey + "|" + chunks.join("\n\n")).digest("hex").slice(0, 16);
  const audio = `lesson_${k}.mp3`, timing = `lesson_${k}.json`;
  if (fs.existsSync(path.join(out, audio)) && fs.existsSync(path.join(out, timing))) {
    log("🔁 Двуязычная озвучка из прошлого раза (тот же текст и голоса)");
    return { audio, timing };
  }
  const tmp = fs.mkdtempSync(path.join(out, "lesson-"));
  try {
    const parts = chunks.map(langParts);
    const frags = parts.flat().filter((p) => p.lang);
    // 1) носитель: все вставки одним заказом через паузы → куски по самым длинным тишинам
    const cuts = [];
    // длинный урок («Ролик целиком», 50–80 вставок) — заказы по TARGET_BATCH: чем меньше кусков в заказе, тем надёжнее
    // разрезка по тишинам; пробный урок до 15 вставок — один заказ, как раньше (тот же текст — из кэша Lumean)
    const TARGET_BATCH = 15, orders = Math.ceil(frags.length / TARGET_BATCH);
    if (frags.length) log(`🎙 Вставки на изучаемом языке: ${frags.length} шт. — ${orders === 1 ? "один заказ" : `${orders} заказа(ов)`} голосом носителя`);
    for (let b0 = 0; b0 < frags.length; b0 += TARGET_BATCH) {
      const fr = frags.slice(b0, b0 + TARGET_BATCH);
      const t = await synth(fr.map((f) => f.text).join(` {{pause=${TARGET_GAP}}} `), "target");
      const total = await duration(t.file, job);
      const sil = (await silences(t.file, 0.45, job)).filter((s) => s.start > 0.05 && s.end < total - 0.05);
      if (sil.length < fr.length - 1)
        throw new Error(`Двуязычная озвучка: в звуке носителя ${sil.length + 1} кусков вместо ${fr.length} (вставки ${b0 + 1}–${b0 + fr.length}: «${fr[0].text}» … «${fr[fr.length - 1].text}») — проверьте вставки`);
      // границы — N−1 самых длинных тишин (по порядку времени)
      const gaps = [...sil].sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, fr.length - 1).sort((a, b) => a.start - b.start);
      let from = 0;
      for (let i = 0; i < fr.length; i++) {
        const to = i < gaps.length ? gaps[i].start : total;
        const a = Math.max(0, from - 0.04), b = Math.min(total, to + 0.08);
        const f = path.join(tmp, `frag${b0 + i}.wav`);
        await ff(["-y", "-ss", a.toFixed(3), "-to", b.toFixed(3), "-i", t.file, "-af", "afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse", "-ar", "44100", "-ac", "1", f], job);
        cuts.push({ file: f, dur: await duration(f, job), text: fr[i].text, lang: fr[i].lang });
        if (i < gaps.length) from = gaps[i].end;
      }
    }
    // 2) объяснение: вставки подряд (между ними нет слов объяснения — только знаки и переносы абзацев) — одна группа:
    //    одна пауза-метка, внутри группы вставки идут друг за другом
    const INNER = 0.45; // тишина между вставками одной группы
    const groups = [];
    let fi = 0, open = null;
    const paraBits = parts.map((ps) => {
      const bits = [];
      for (const p of ps) {
        if (p.lang) {
          const c = cuts[fi++];
          if (open) { open.cuts.push(c); continue; }
          open = { cuts: [c], chars: 0 };
          groups.push(open);
          bits.push(open);
        } else if (/[\p{L}\p{N}]/u.test(p.text)) { open = null; bits.push(p.text.trim()); }
        else if (!open) bits.push(p.text.trim()); // знак без слов внутри группы не озвучивается
      }
      return bits;
    });
    for (const g of groups) g.dur = g.cuts.reduce((a, c) => a + c.dur, 0) + INNER * (g.cuts.length - 1);
    // На месте группы — короткая пауза-метка; звук диктора РЕЖЕТСЯ в этой паузе, вставка вклеивается внутрь, дальше — со
    // сдвигом. Наложения невозможны, как бы сервис ни сократил паузу и как бы ни сдвинул тайминги (проба 2026-10-26: при
    // наложении поверх готовой дорожки диктор заговаривал поверх носителя). Перед вставкой LEAD, после — TAIL.
    const MARK_PAUSE = 0.6, LEAD = 0.1, TAIL = 0.3;
    const nativeParas = paraBits.map((bits) => bits.map((b) => (typeof b === "string" ? b : `{{pause=${MARK_PAUSE}}}`)).join(" "));
    const merged = [];
    for (const p of nativeParas) {
      if (!p.replace(/\{\{pause=[\d.]+\}\}/g, "").trim() && merged.length) merged[merged.length - 1] += " " + p;
      else merged.push(p);
    }
    if (merged.length > 1 && !merged[0].replace(/\{\{pause=[\d.]+\}\}/g, "").trim()) merged[1] = merged.shift() + " " + merged[1];
    log("🎙 Объяснение — один заказ голосом родного языка, на месте вставок короткие паузы");
    const n = await synth(merged.join("\n\n"), "native");
    const nTotal = await duration(n.file, job);
    // примерное место группы: по таймингам слов (между N-м словом объяснения и следующим) или по доле текста перед ней
    const isWord = (w) => /[\p{L}\p{N}]/u.test(w);
    const nWordsAll = n.timing ? readTimingWords(n.timing).filter((w) => isWord(w.w)) : [];
    const textWords = paraBits.flat().filter((b) => typeof b === "string").join(" ").split(/\s+/).filter(isWord);
    const byTiming = nWordsAll.length > 0 && nWordsAll.length === textWords.length;
    if (!byTiming && nWordsAll.length) log(`⚠ Слов объяснения в таймингах ${nWordsAll.length}, в тексте ${textWords.length} — места вставок — по доле текста и паузам`);
    const chars = paraBits.flat().filter((b) => typeof b === "string").reduce((x, b) => x + b.length, 0) || 1;
    const speech = Math.max(1, nTotal - groups.length * MARK_PAUSE);
    let ch = 0, wi = 0, gk = 0;
    for (const b of paraBits.flat()) {
      if (typeof b === "string") { ch += b.length; wi += b.split(/\s+/).filter(isWord).length; continue; }
      b.est = byTiming ? ((wi > 0 ? nWordsAll[wi - 1].end : 0) + (wi < nWordsAll.length ? nWordsAll[wi].start : nTotal)) / 2
        : (ch / chars) * speech + gk * MARK_PAUSE + MARK_PAUSE / 2;
      gk++;
    }
    // точное место разреза — настоящая тишина в звуке рядом с примерным местом (по порядку; от 0.35 с, иначе любая ближайшая)
    const sil = await silences(n.file, 0.25, job);
    let used = -1, missed = 0;
    for (const g of groups) {
      const near = sil.map((x, i) => ({ x, i })).filter(({ x, i }) => i > used && Math.abs((x.start + x.end) / 2 - g.est) < 2.5);
      const good = near.filter(({ x }) => x.end - x.start >= 0.35);
      const dist = (o) => Math.abs((o.x.start + o.x.end) / 2 - g.est);
      const pick = (good.length ? good : near).reduce((m, o) => (!m || dist(o) < dist(m) ? o : m), null);
      if (pick) { used = pick.i; g.cutA = Math.min(pick.x.end, pick.x.start + 0.05); g.cutB = Math.max(g.cutA, pick.x.end - 0.05); }
      else { missed++; g.cutA = g.cutB = Math.max(0, Math.min(nTotal, g.est)); }
    }
    if (missed) log(`⚠ Двуязычная озвучка: у ${missed} вставок рядом нет паузы в речи диктора — разрез по таймингам`);
    // склейка: речь диктора до разреза → LEAD → вставки группы (между ними INNER) → TAIL → речь диктора после паузы
    const parts2 = [], placed = [];
    let pos = 0, outT = 0;
    for (const g of groups) {
      if (g.cutA > pos + 0.01) { parts2.push({ n: [pos, g.cutA] }); outT += g.cutA - pos; }
      parts2.push({ s: LEAD }); outT += LEAD;
      g.cuts.forEach((c, j) => {
        if (j) { parts2.push({ s: INNER }); outT += INNER; }
        placed.push({ ...c, at: outT });
        parts2.push({ f: c.file }); outT += c.dur;
      });
      parts2.push({ s: TAIL }); outT += TAIL;
      g.delta = outT - g.cutB; // время диктора после разреза сдвигается на delta
      pos = g.cutB;
    }
    if (nTotal > pos + 0.01) parts2.push({ n: [pos, nTotal] });
    const A = path.join(out, audio);
    const files = [n.file, ...placed.map((p) => p.file)];
    let fIdx = 0;
    const chains = parts2.map((q, k) => {
      if (q.n) return `[0:a]atrim=start=${q.n[0].toFixed(3)}:end=${q.n[1].toFixed(3)},asetpts=PTS-STARTPTS,aresample=44100,aformat=channel_layouts=mono[p${k}]`;
      if (q.s) return `anullsrc=r=44100:cl=mono,atrim=duration=${q.s.toFixed(3)}[p${k}]`;
      return `[${++fIdx}:a]aresample=44100,aformat=channel_layouts=mono[p${k}]`;
    });
    const graph = chains.join(";") + ";" + parts2.map((_, k) => `[p${k}]`).join("") + `concat=n=${parts2.length}:v=0:a=1[m]`;
    await ff(["-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex", graph, "-map", "[m]", "-c:a", "libmp3lame", "-b:a", "192k", A + ".part.mp3"], job);
    throwIfStopped(job);
    fs.renameSync(A + ".part.mp3", A);
    // тайминги: слова диктора — со сдвигом за вставками (слова внутри вырезанной паузы — к её концу), слова вставок — на их месте
    const shift = (t) => {
      let d = 0;
      for (const g of groups) {
        if (t >= g.cutB) d = g.delta;
        else if (t > g.cutA) return g.cutB + g.delta;
        else break;
      }
      return t + d;
    };
    // конец слова перед разрезом не заходит за разрез (иначе он «переезжает» за вставку)
    const endOf = (s0, e0) => { const g = groups.find((x) => x.cutA >= s0); return g && e0 > g.cutA ? g.cutA : e0; };
    const nWords = n.timing ? readTimingWords(n.timing).map((w) => ({ word: w.w, start: +shift(w.start).toFixed(3), end: +shift(endOf(w.start, w.end)).toFixed(3) })) : [];
    const words = [...nWords, ...placed.flatMap((p) => spread(p.text, p.at + 0.04, p.at + p.dur - 0.06, p.lang))].sort((x, y) => x.start - y.start);
    fs.writeFileSync(path.join(out, timing), JSON.stringify({ words }), "utf8");
    log(`🎙 Двуязычная озвучка готова: ${(outT + nTotal - pos).toFixed(1)} с, вставок ${placed.length}${byTiming ? "" : " (места — по паузам)"}${n.timing ? "" : ", тайминги объяснения распознает студия"}`);
    return { audio, timing: n.timing ? timing : "" };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
