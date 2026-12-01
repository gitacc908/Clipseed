// Озвучка ElevenLabs из окна студии (шаг «Звук»): ключ API, свои голоса аккаунта, каталог голосов и «Взять» голос из каталога.
import express from "express";
import { elevenKey, saveElevenKey, elevenVoices, elevenLibrary, addElevenVoice } from "../elevenlabs.js";

const router = express.Router();
export default router;

// есть ли ключ и какие голоса в аккаунте (ошибки — понятным текстом: нет прав у ключа, неверный ключ)
router.get("/api/eleven/voices", async (req, res) => {
  if (!elevenKey()) return res.json({ key: false, voices: [] });
  try { res.json({ key: true, voices: await elevenVoices() }); }
  catch (e) { res.json({ key: true, voices: [], error: e.message }); }
});

router.post("/api/eleven/key", (req, res) => {
  const key = String(req.body?.key || "").trim();
  if (!/^[\w-]{20,200}$/.test(key)) return res.status(400).json({ error: "Ключ ElevenLabs похож на неправильный" });
  saveElevenKey(key);
  res.json({ ok: true });
});

// каталог (поиск, язык, пол) и «Взять» — голос из каталога добавляется в свои голоса аккаунта
router.get("/api/eleven/library", async (req, res) => {
  try { res.json(await elevenLibrary({ search: req.query.q, lang: req.query.lang ?? "ru", gender: req.query.gender, page: Number(req.query.page) || 0 })); }
  catch (e) { res.json({ voices: [], error: e.message }); }
});
router.post("/api/eleven/add", async (req, res) => {
  try {
    const id = String(req.body?.voice || "").replace(/[^\w-]/g, ""), owner = String(req.body?.owner || "").replace(/[^\w-]/g, "");
    if (!id || !owner) throw new Error("не выбран голос");
    res.json(await addElevenVoice(owner, id, req.body?.name));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
