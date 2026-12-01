// Своя озвучка без файла таймингов: тайминги слов распознаются на этом компьютере (faster-whisper, scripts/align_voice.py).
// Подсказка распознаванию — словарь из текста сценария (имена, числа, латиница), язык — по тексту. Результат лежит рядом с озвучкой
// в VOICE_UPLOADS (<озвучка>.whisper2-<модель>.json) и дальше читается как обычный файл таймингов.
import fs from "fs";
import path from "path";
import { randomUUID } from "node:crypto";
import { PYTHON, VOICE_UPLOADS } from "./config.js";
import { run } from "./proc.js";
import { throwIfStopped } from "./operation.js";
import { readTimingWords, alignParagraphs } from "./voicefile.js";

export const WHISPER_MODEL = process.env.WHISPER_MODEL || "base";

/** Язык по тексту: кириллица — ru, испанские буквы — es, иначе определит распознавание. */
const langOf = (text) => (/[а-яё]/i.test(text) ? "ru" : /[ñ¿¡]/i.test(text) ? "es" : "");

/**
 * Подсказка распознаванию (initial_prompt): имена (с заглавной не в начале фразы), числа и латиница из текста — через запятую.
 * Сам текст подсказкой давать нельзя: whisper считает его уже сказанным и пропускает начало озвучки
 * (шортс на 43 с с текстом-подсказкой распознан только с 22-й секунды — «начало текста этой части не найдено»).
 * Числа в подсказке — как в тексте (цифрами или словами), так распознавание пишет их так же.
 */
export function promptOf(text) {
  const src = String(text || ""), cyr = /[а-яё]/i.test(src);
  const seen = new Set(), out = [];
  for (const sent of src.split(/(?<=[.!?…:;—])\s+|\n+/)) {
    sent.split(/\s+/).forEach((raw, i) => {
      const w = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (!w) return;
      const keep = (i > 0 && /^\p{Lu}/u.test(w)) || /\p{N}/u.test(w) || (cyr && /[a-z]/i.test(w));
      const k = w.toLowerCase();
      if (keep && !seen.has(k)) { seen.add(k); out.push(w); }
    });
  }
  let s = "";
  for (const w of out) { if (s.length + w.length + 2 > 300) break; s += (s ? ", " : "") + w; }
  return s;
}

/** Тайминги сопоставляются с текстом (все абзацы находятся)? */
const aligns = (file, text) => {
  const paras = String(text || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) return true;
  try { alignParagraphs(paras, readTimingWords(file)); return true; } catch { return false; }
};

/**
 * Имя файла таймингов для загруженной озвучки (voiceAudio — имя в VOICE_UPLOADS). Если готового нет — распознаёт.
 * text — текст озвучки (подсказка), job — задача для журнала и отмены (или пустой объект), onLine — строки прогресса.
 */
export async function ensureTiming(voiceAudio, text, job = {}, onLine = null) {
  throwIfStopped(job);
  const audio = path.join(VOICE_UPLOADS, path.basename(voiceAudio));
  if (!fs.existsSync(audio)) throw new Error("Файл озвучки не найден — загрузите его в шаге «Звук» ещё раз");
  // whisper2: до 2026-11-03 подсказкой был сам текст — такие тайминги бывают без начала озвучки, их не берём
  const name = `${path.basename(voiceAudio).replace(/\.[^.]+$/, "")}.whisper2-${WHISPER_MODEL}.json`;
  const out = path.join(VOICE_UPLOADS, name);
  if (fs.existsSync(out)) return name;
  const lang = langOf(String(text || ""));
  const recognize = async (dst, hint) => {
    const partial = dst + "." + randomUUID() + ".part.json";
    const prompt = partial + ".prompt.txt";
    fs.writeFileSync(prompt, hint, "utf8");
    try {
      await run(job, PYTHON, ["scripts/align_voice.py", audio, partial, "--model", WHISPER_MODEL, "--prompt-file", prompt, ...(lang ? ["--lang", lang] : [])], onLine, 0);
      throwIfStopped(job);
      fs.renameSync(partial, dst);
    } catch (e) {
      throwIfStopped(job);
      const tail = (e.tail ?? []).slice(-3).join(" ");
      throw new Error(/faster-whisper не установлен/.test(tail)
        ? "Для озвучки без файла таймингов нужен пакет faster-whisper: pip install faster-whisper (или загрузите файл таймингов)"
        : "Не удалось распознать тайминги озвучки: " + (tail || e.message).slice(0, 400));
    } finally {
      fs.rmSync(prompt, { force: true });
      fs.rmSync(partial, { force: true });
    }
  };
  const hint = promptOf(text);
  await recognize(out, hint);
  // подсказка всё же сбила распознавание (пропущен кусок, повторы) — ещё раз без неё; берём, если так текст находится
  if (hint && !aligns(out, text)) {
    onLine?.("Распознанное не совпало с текстом — распознаю ещё раз без подсказки");
    const alt = out + ".plain.json";
    try {
      await recognize(alt, "");
      if (aligns(alt, text)) fs.renameSync(alt, out);
    } finally {
      fs.rmSync(alt, { force: true });
    }
  }
  return name;
}
