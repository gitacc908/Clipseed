// Материалы для кадров и окна студии: контуры стран, портреты, клипарты, фоны, персонажи, своя озвучка, папки.
import express from "express";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { readTimingWords, subtitleWords } from "../voicefile.js";
import { clamp, stem, findByStem, cors, allowCors, fail } from "../util.js";
import { FOOTAGE, PEOPLE, listPeople, CHARACTERS, listCharacters, CLIPART, listClipart, BACKGROUNDS, listBackgrounds, VOICE_UPLOADS, MUSIC, RENDERS, SFX_USER, MEMES, listMemes } from "../config.js";
import { audioDuration } from "../proc.js";
import { buildPortrait, buildCharacter, buildClip, buildThumb, buildMeme } from "../assets.js";
import { countryShape, countryDataReady } from "../maps.js";
import { ensureData } from "../update.js";
import { stockKeys, listFootage } from "../stock.js";
import { MATERIAL_KINDS } from "../material-kinds.js";

const router = express.Router();
export default router;
router.get("/country-shape", cors, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const name = String(req.query.name || "").trim();
    if (!name) return res.status(400).json({ error: "Не указана страна" });
    if (!countryDataReady()) await ensureData(); // общий запуск докачки; первый кадр дожидается подготовки
    if (!countryDataReady()) return res.status(503).json({ error: "Данные контуров карт ещё не готовы" });
    const tol = clamp(Number(req.query.tol) || 0.02, 0.002, 2);
    const shape = countryShape(name, +tol.toFixed(4));
    shape ? res.set("Cache-Control", "public, max-age=0, must-revalidate").json(shape) : res.status(404).json({ error: "нет страны " + req.query.name });
  } catch (e) { res.status(503).json({ error: "Данные контуров карт недоступны: " + e.message }); }
});

// ───────────────────────── ФОТО ЛЮДЕЙ ─────────────────────────
// /people — список файлов; /people/<файл>?w&h&tone — портрет, обрезанный вокруг лица (scripts/portrait.py), из кэша
router.get("/people", cors, (req, res) => res.json(listPeople()));
router.get("/people/:file", async (req, res) => {
  try {
    const out = await buildPortrait(req.params.file, req.query);
    allowCors(res).set("Cache-Control", "max-age=31536000").sendFile(out);
  } catch (e) {
    console.log("⚠ " + e.message);
    res.status(404).send(e.message);
  }
});
// /meme — список мемов «Юмор-шортса»; /meme/<имя>?cut=1 — картинка целиком или фигура без фона (scripts/meme.py), из кэша
router.get("/meme", cors, (req, res) => res.json(listMemes()));
router.get("/meme/:name", async (req, res) => {
  try {
    const out = await buildMeme(req.params.name, req.query);
    allowCors(res).set("Cache-Control", "max-age=31536000").sendFile(out);
  } catch (e) {
    console.log("⚠ " + e.message);
    res.status(404).send(e.message);
  }
});
// /clipart/<имя> — свой клипарт без фона (scripts/clipart.py), из кэша
router.get("/clipart", cors, (req, res) => res.json(listClipart()));
router.get("/clipart/:name", async (req, res) => {
  try {
    const out = await buildClip(req.params.name);
    allowCors(res).set("Cache-Control", "no-cache").sendFile(out);
  } catch (e) {
    console.log("⚠ " + e.message);
    res.status(404).send(e.message);
  }
});
// /backgrounds/<имя> — свой фон сцены как есть (по имени без расширения)
router.get("/backgrounds/:name", (req, res) => {
  const file = findByStem(listBackgrounds(), req.params.name);
  if (!file) return res.status(404).send("нет фона " + req.params.name);
  allowCors(res).sendFile(path.join(BACKGROUNDS, file));
});
router.get("/characters", cors, (req, res) => res.json(listCharacters()));
// /character/<имя>/rig.json | head.webp | costume.webp — нарезка персонажа (scripts/character.py), из кэша
router.get("/character/:name/:part", async (req, res) => {
  const part = String(req.params.part);
  // source — исходная картинка персонажа (для миниатюры в окне студии)
  if (part === "source") {
    const file = findByStem(listCharacters(), req.params.name);
    return file ? res.sendFile(path.join(CHARACTERS, file)) : res.status(404).send("нет персонажа");
  }
  if (!["rig.json", "head.webp", "costume.webp"].includes(part)) return res.status(404).send("нет такой части");
  try {
    const dir = await buildCharacter(req.params.name);
    const f = path.join(dir, part);
    if (!fs.existsSync(f)) return res.status(404).send("нет " + part);
    allowCors(res).set("Cache-Control", "no-cache").sendFile(f);
  } catch (e) {
    console.log("⚠ " + e.message);
    res.status(404).send(e.message);
  }
});

// своя озвучка: загрузка mp3 и таймингов (тело запроса — сам файл). Хранится по хэшу — повторная загрузка того же файла мгновенна.
router.post("/api/upload-voice", express.raw({ type: () => true, limit: "600mb" }), async (req, res) => {
  try {
    const name = path.basename(String(req.query.name || "file"));
    const ext = path.extname(name).toLowerCase();
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || !buf.length) throw new Error("пустой файл");
    // субтитры (.srt / .vtt) сразу переводятся в обычный файл таймингов (json со словами) — дальше студия работает с ним
    const sub = ext === ".srt" || ext === ".vtt";
    const id = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16) + (sub ? ".json" : ext);
    const out = path.join(VOICE_UPLOADS, id);
    if (sub && !fs.existsSync(out)) {
      const words = subtitleWords(buf.toString("utf8").replace(/^﻿/, ""));
      if (!words.length) throw new Error("в субтитрах нет фраз со временем");
      fs.writeFileSync(out, JSON.stringify({ words: words.map((x) => ({ word: x.w, start: +x.start.toFixed(3), end: +x.end.toFixed(3) })) }));
    }
    if (!fs.existsSync(out)) fs.writeFileSync(out, buf);
    if (ext === ".json" || sub) {
      let w;
      try { w = readTimingWords(out); } catch (e) { fs.rmSync(out, { force: true }); throw new Error("не похоже на файл таймингов: " + e.message); }
      if (!w.length) throw new Error("в таймингах нет слов");
      return res.json({ id, name, kind: "timing", words: w.length, seconds: +w[w.length - 1].end.toFixed(1) });
    }
    if (![".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"].includes(ext)) { fs.rmSync(out, { force: true }); throw new Error("нужен звуковой файл: mp3, wav, m4a"); }
    const seconds = await audioDuration(out);
    res.json({ id, name, kind: "audio", seconds: +seconds.toFixed(1) });
  } catch (e) {
    fail(res, e);
  }
});

// материалы стилей для окна студии: персонажи, клипарты, фоны, фото людей
router.get("/api/assets", (req, res) => {
  const k = stockKeys(); // «Хроника»: есть ли ключи стоков (сами ключи окну не отдаём)
  res.json({ characters: listCharacters().map(stem), clipart: listClipart().map(stem), backgrounds: listBackgrounds().map(stem), people: listPeople(),
    stockKeys: { pixabay: !!k.pixabay, pexels: !!k.pexels }, footage: listFootage().length, memes: listMemes().length, materialKinds: MATERIAL_KINDS });
});
// миниатюра фона; не вышло сделать — отдаём сам фон
router.get("/thumb/backgrounds/:name", async (req, res) => {
  const file = findByStem(listBackgrounds(), req.params.name);
  if (!file) return res.status(404).send("нет фона");
  const out = await buildThumb(file);
  if (!out) return res.sendFile(path.join(BACKGROUNDS, file));
  res.set("Cache-Control", "max-age=86400").sendFile(out);
});

// папки материалов: открыть в проводнике
router.post("/api/open-dir", (req, res) => {
  const dirs = { characters: CHARACTERS, clipart: CLIPART, backgrounds: BACKGROUNDS, people: PEOPLE, music: MUSIC, renders: RENDERS, sfx: SFX_USER, footage: FOOTAGE, memes: MEMES };
  const dir = dirs[(req.body || {}).name];
  if (!dir) return res.status(400).json({ error: "нет такой папки" });
  const cmd = process.platform === "win32" ? "explorer" : process.platform === "darwin" ? "open" : "xdg-open";
  spawn(cmd, [dir], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  res.json({ ok: true });
});
