// Отзывы гостей (режим демо, форма под готовым видео — ui/js/demo.js). Пишутся в папку студии feedback/:
// feedback.csv — для Excel (UTF-8 с BOM, разделитель «;»), feedback.jsonl — то же построчно для программ.
// Читать отзывы через окно нельзя (там контакты гостей) — только файлы на этом компьютере.
import express from "express";
import fs from "fs";
import path from "path";
import { ROOT } from "../config.js";
import { fail } from "../util.js";

export const FEEDBACK_DIR = process.env.STUDIO_FEEDBACK || path.join(ROOT, "feedback");
const COLS = ["Время", "Оценка", "Понравилось", "Улучшить", "Контакт", "Стиль", "Ниша", "Ролик", "Модель"];
const cut = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const csvCell = (v) => /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;

/** Проверить и сохранить отзыв; возвращает сохранённую запись. */
export function saveFeedback(b = {}) {
  const rating = Math.round(Number(b.rating));
  if (!(rating >= 1 && rating <= 5)) throw new Error("Поставьте оценку от 1 до 5");
  const r = {
    at: new Date().toISOString(), rating,
    liked: cut(b.liked, 2000), improve: cut(b.improve, 2000), contact: cut(b.contact, 200),
    theme: cut(b.theme, 20), niche: cut(b.niche, 20), video: cut(path.basename(String(b.video || "")), 120), model: cut(b.model, 60),
  };
  fs.mkdirSync(FEEDBACK_DIR, { recursive: true });
  fs.appendFileSync(path.join(FEEDBACK_DIR, "feedback.jsonl"), JSON.stringify(r) + "\n");
  const csv = path.join(FEEDBACK_DIR, "feedback.csv");
  if (!fs.existsSync(csv)) fs.writeFileSync(csv, "﻿" + COLS.join(";") + "\r\n");
  const at = new Date(r.at).toLocaleString("ru-RU");
  fs.appendFileSync(csv, [at, r.rating, r.liked, r.improve, r.contact, r.theme, r.niche, r.video, r.model].map((v) => csvCell(String(v))).join(";") + "\r\n");
  return r;
}

const router = express.Router();
export default router;
router.post("/api/feedback", (req, res) => {
  try { saveFeedback(req.body); res.json({ ok: true }); } catch (e) { fail(res, e); }
});
