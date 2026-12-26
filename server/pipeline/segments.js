// Текст озвучки → абзацы (сцены) и тайминги сцен и слов.
import fs from "fs";
import { GAP } from "../config.js";

// Текст → сцены. В режиме кода: 1 абзац (пустая строка между ними) = 1 сцена — и когда абзац всего один (часть «Ролика целиком»):
// ИИ пишет код по абзацам, сцены по предложениям разошлись бы с его s0, s1…
// Иначе: по предложениям, короткие склеиваем, длинные режем по запятым.
export function splitText(text, byParagraph) {
  if (byParagraph) {
    const paras = text
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (paras.length) return paras;
  }
  const MAXLEN = 200;
  const MINLEN = 35;
  const clean = text.replace(/\s+/g, " ").trim();
  const chunks = [];
  for (const part of clean.split(/(?<=[.!?…])\s+/).filter(Boolean)) {
    if (part.length <= MAXLEN) {
      chunks.push(part);
      continue;
    }
    let cur = "";
    for (const piece of part.split(/(?<=[,;:—–])\s+/)) {
      if (cur && (cur + " " + piece).length > MAXLEN) {
        chunks.push(cur);
        cur = piece;
      } else {
        cur = cur ? cur + " " + piece : piece;
      }
    }
    if (cur) chunks.push(cur);
  }
  const merged = [];
  for (const c of chunks) {
    const last = merged[merged.length - 1];
    if (last && last.length < MINLEN)
      merged[merged.length - 1] = last + " " + c;
    else merged.push(c);
  }
  if (merged.length > 1 && merged[merged.length - 1].length < MINLEN) {
    const l = merged.pop();
    merged[merged.length - 1] += " " + l;
  }
  return merged;
}

/** Scenes of one recording: they meet halfway through the pause between paragraphs; words keep the recording's own times. */
export function recordedSegments(chunks, fileSegs, lead, intro, duration) {
  const bound = (k) => lead + (fileSegs[k - 1].end + fileSegs[k].start) / 2;
  return fileSegs.map((p, i) => {
    const start = i === 0 ? intro : bound(i);
    const end = i === fileSegs.length - 1 ? duration : bound(i + 1);
    return {
      text: chunks[i], start: +start.toFixed(2), end: +Math.max(start, end).toFixed(2),
      ...(p.voices ? {voices:p.voices.map(t=>({...t,start:t.start+lead,end:t.end+lead}))} : {}),
      words: p.words.map((w) => ({ w: w.w, start: +(lead + w.start).toFixed(3), end: +(lead + w.end).toFixed(3) })),
    };
  });
}

// Точные тайминги: каждая фраза озвучена отдельно, длительности известны.
// words[i] — тайминги слов фразы i от edge-tts (сек от начала фразы) или null.
// first — где начинается 1-я сцена (0, а с заставкой — конец заставки).
export function makeSegments(chunks, durs, lead, voiceDur, duration, words = [], first = 0) {
  const raw = durs.reduce((a, b) => a + b, 0) + GAP * (chunks.length - 1);
  const k = raw > 0 && voiceDur > 0 ? voiceDur / raw : 1; // поправка на дрейф mp3
  let cursor = lead;
  return chunks.map((text, i) => {
    const voiceStart = cursor;
    const start = i === 0 ? first : cursor;
    cursor += (durs[i] + (i < chunks.length - 1 ? GAP : 0)) * k;
    const end = i === chunks.length - 1 ? duration : cursor;
    const seg = { text, start: +start.toFixed(2), end: +end.toFixed(2) };
    if (Array.isArray(words[i]) && words[i].length) {
      seg.words = words[i].map((w) => ({
        w: w.w,
        start: +(voiceStart + w.s * k).toFixed(3),
        end: +(voiceStart + w.e * k).toFixed(3),
      }));
    }
    return seg;
  });
}

export function readWords(file) {
  try {
    return JSON.parse(fs.readFileSync(file + ".words.json", "utf8"));
  } catch {
    return null;
  }
}
