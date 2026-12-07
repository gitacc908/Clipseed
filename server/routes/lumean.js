// Озвучка Lumean из окна студии (шаг «Звук»): ключ API и список голосов (шаблонов озвучки из кабинета Lumean).
import express from "express";
import { lumeanKey, saveLumeanKey, lumeanTemplates, lumeanVoices, createLumeanTemplate } from "../lumean.js";
import { styleTemplates, STYLE_VOICES } from "../style-voices.js";

const router = express.Router();
export default router;

// есть ли ключ и какие голоса доступны (ошибки — понятным текстом: нет прав у ключа, неверный ключ)
router.get("/api/lumean/templates", async (req, res) => {
  if (!lumeanKey()) return res.json({ key: false, templates: [] });
  try {
    let templates = await lumeanTemplates();
    // the voice picked for each style (server/style-voices.js), created in the key's account on first use
    const byStyle = await styleTemplates(templates);
    if (Object.values(byStyle).some((id) => !templates.some((t) => t.id === id))) templates = await lumeanTemplates();
    res.json({ key: true, templates, byStyle, voices: STYLE_VOICES });
  }
  catch (e) { res.json({ key: true, templates: [], error: e.message }); }
});

router.post("/api/lumean/key", (req, res) => {
  const key = String(req.body?.key || "").trim();
  if (!/^[\w-]{20,200}$/.test(key)) return res.status(400).json({ error: "Ключ Lumean похож на неправильный" });
  saveLumeanKey(key);
  res.json({ ok: true });
});

// каталог голосов (поиск, язык, пол) и создание шаблона с выбранным голосом — без захода в кабинет Lumean
router.get("/api/lumean/voices", async (req, res) => {
  try { res.json(await lumeanVoices({ search: req.query.q, lang: req.query.lang ?? "ru", gender: req.query.gender, page: Number(req.query.page) || 0 })); }
  catch (e) { res.json({ voices: [], error: e.message }); }
});
router.post("/api/lumean/template", async (req, res) => {
  try {
    const id = String(req.body?.voice || "").replace(/[^\w-]/g, "");
    if (!id) throw new Error("не выбран голос");
    res.json(await createLumeanTemplate(id, req.body?.name));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
