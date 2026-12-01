// Стиль «Стоки»: подбор видео и фото для кадров (кит src/stock во время рендера), раздача скачанного, поиск для проверки.
import express from "express";
import fs from "fs";
import path from "path";
import { cors, allowCors } from "../util.js";
import { STOCK_FILES, resolveStock, searchStock, stockKeys, saveStockKeys, addSources, commonsPortrait, seriesAvoid, seriesSave } from "../stock.js";
import { buildPortrait, buildPortraitFile } from "../assets.js";
import { findCutout, CUTOUTS } from "../cutout.js";
import { listPeople, PEOPLE_CACHE } from "../config.js";
import { jobs, log } from "../job.js";
import { RENDERS } from "../config.js";
import { stem } from "../util.js";
import { metrics } from "../metrics.js";

const router = express.Router();
export default router;

// подбор на весь ролик: тело — JSON текстом (text/plain — браузер рендера шлёт без предзапроса CORS)
router.post("/api/stock/resolve", cors, express.text({ type: () => true, limit: "2mb" }), async (req, res) => {
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body;
    const items = (body.items ?? []).slice(0, 600).map((i) => ({ q: String(i.q ?? "").slice(0, 120), kind: ["video", "photo", "archive"].includes(i.kind) ? i.kind : "video",
      dur: Number(i.dur) || 0, text: String(i.text ?? "").slice(0, 300), ...(i.bg ? { bg: true } : {}) }));
    // ход подбора — в журнал задачи студии (номер задачи кит берёт из props), без задачи — в консоль
    const job = body.job ? jobs.get(String(body.job)) : null;
    const say = (m) => (job ? log(job, m) : console.log(m));
    // check — кадры смотрит фоновый Claude (по умолчанию да; без входа в Claude — подбор по порядку поиска)
    // часть «Ролика целиком» — без кадров, уже взятых другими частями того же ролика
    const series = job?.params?.stockSeries;
    // «Мистика» (ниша из задачи или от кита): кадры героя из своих файлов повторяются, как в жанре
    const niche = job?.params?.niche ?? body.niche;
    const repeatOwn = niche === "mystic";
    // «Юмор-шортс»: план 1–3 с — к видео примешиваются фото (наезд по фото — как картинки образца), прошлый план тянется не дольше 4 с;
    // «Разбор» — так же: видео с известными местами и людьми в стоках мало, фото много (Пиза: видео не одобрено — встали небоскрёбы)
    const short = niche === "fun" || niche === "razbor";
    const subject = short ? String(body.subject ?? "").replace(/[^\w\s-]/g, "").trim().slice(0, 40) : "";
    // место ролика (StockStage place): кадры города, реки, моря — оттуда, а не похожие из другой страны
    const place = String(body.place ?? "").replace(/[^\p{L}\p{N}\s,.'-]/gu, "").trim().slice(0, 120);
    const list = await metrics.measure(job, "stock", () => resolveStock(items, { check: body.check !== false, vertical: !!body.vertical, avoid: seriesAvoid(series), repeatOwn, short, subject, place, log: say }), { parent: "frames", parallel: true });
    seriesSave(series, list);
    // источники кадров рядом с роликом (для описания на YouTube; CC BY — указывать автора обязательно); браузеры рендера
    // присылают один и тот же подбор — добавляем один раз
    if (job && !job.planSourced) {
      job.planSourced = true;
      if (addSources(job, list, RENDERS)) say(`📄 Источники кадров: ${job.outName}.sources.txt (рядом с роликом) — вставьте в описание на YouTube`);
    }
    res.json(list);
  } catch (e) {
    console.log("⚠ стоки: " + e.message);
    res.status(500).json({ error: e.message });
  }
});

// «Юмор-шортс»: вырезка предмета для коллажа — /api/stock/cutout?q=panda&n=0&job=… → { url, w, h } (кит ждёт ответа под delayRender)
router.get("/api/stock/cutout", cors, async (req, res) => {
  try {
    const job = req.query.job ? jobs.get(String(req.query.job)) : null;
    const say = (s) => (job ? log(job, s) : console.log(s));
    const q = String(req.query.q || ""), n = Math.max(0, Math.min(5, Math.floor(Number(req.query.n) || 0)));
    const m = await findCutout(q, n, { log: say });
    if (!m) {
      // вырезки нет (люди — по пояс или погрудно, стоки «cook» — еда): фото-карточка — обычное фото по запросу через
      // подбор стоков с проверкой Claude, кит рисует его в белой рамке поверх кадра (2026-11-05, выбор пользователя)
      const picks = await resolveStock(Array.from({ length: n + 1 }, () => ({ q, kind: "photo", dur: 3, text: q })),
        { check: true, short: true, log: (s) => say("🃏 " + s.replace(/^🎞\s*/, "")) }).catch(() => []);
      const f = picks?.[n] ?? picks?.filter(Boolean).pop();
      if (!f?.file || f.checked === false) return res.status(404).json({ error: "нет вырезки " + q });
      say(`🃏 «${q}»: вырезки нет — фото-карточка`);
      if (job) addSources(job, [f], RENDERS);
      return res.json({ url: `/stock/file/${f.file}`, w: f.w, h: f.h, card: true });
    }
    if (job) addSources(job, [m], RENDERS);
    res.json({ url: `/stock/cutout/${m.file}`, w: m.w, h: m.h, again: !!m.again, half: !!m.half });
  } catch (e) {
    console.log("⚠ вырезка: " + e.message);
    res.status(500).json({ error: e.message });
  }
});
router.get("/stock/cutout/:name", (req, res) => {
  const f = path.join(CUTOUTS, path.basename(req.params.name));
  if (!fs.existsSync(f)) return res.status(404).send("нет файла");
  allowCors(res).set("Cache-Control", "max-age=31536000").sendFile(f);
});

// скачанные файлы (видео — с перемоткой: sendFile отдаёт куски по Range)
router.get("/stock/file/:name", (req, res) => {
  const f = path.join(STOCK_FILES, path.basename(req.params.name));
  if (!fs.existsSync(f)) return res.status(404).send("нет файла");
  allowCors(res).set("Cache-Control", "max-age=31536000").sendFile(f);
});

// проверка: что найдётся по запросу (и есть ли ключи)
router.get("/api/stock/search", cors, async (req, res) => {
  try {
    const k = stockKeys();
    res.json({ keys: { pexels: !!k.pexels, pixabay: !!k.pixabay }, results: (await searchStock(String(req.query.q || ""), String(req.query.kind || "video"))).slice(0, 12) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ключи стоков из окна («Мои материалы», вкладка «Ключ Pixabay»): сохраняются в stock-keys.json папки студии
router.post("/api/stock/keys", async (req, res) => {
  try {
    const b = req.body || {};
    const one = (v) => (typeof v === "string" ? v.trim().slice(0, 100) : undefined);
    const k = { pixabay: one(b.pixabay), pexels: one(b.pexels) };
    if (k.pixabay && !/^[\w-]{10,}$/.test(k.pixabay)) return res.status(400).json({ error: "Ключ Pixabay похож на неправильный" });
    saveStockKeys(k);
    const s = stockKeys();
    res.json({ pixabay: !!s.pixabay, pexels: !!s.pexels });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// портрет человека по имени: сначала «Мои материалы» (папка people/, имя файла = имя человека), потом Wikimedia Commons;
// обрезка вокруг лица (scripts/portrait.py). Ответ — { url } готового портрета или { url: null } (кит покажет плашку без фото)
const normPerson = (s) => String(s).toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
router.get("/api/stock/portrait", cors, async (req, res) => {
  try {
    const name = String(req.query.name || "").slice(0, 80);
    const q = { w: req.query.w || 600, h: req.query.h || 750, tone: req.query.tone || "bw" };
    const own = listPeople().find((f) => normPerson(stem(f)) === normPerson(name));
    let out = null, credit = null;
    if (own) out = await buildPortrait(own, q);
    else {
      const c = await commonsPortrait(name);
      if (c) { out = await buildPortraitFile(c.file, q); credit = c; }
    }
    const job = req.query.job ? jobs.get(String(req.query.job)) : null;
    if (job && credit && !(job.portraitsSourced ??= new Set()).has(name)) {
      job.portraitsSourced.add(name);
      addSources(job, [credit], RENDERS);
      log(job, `🧑 Портрет «${name}»: ${credit.src}, ${credit.license}`);
    }
    res.json({ url: out ? `/stock/portrait/${encodeURIComponent(path.basename(out))}` : null, own: !!own });
  } catch (e) {
    console.log("⚠ портрет: " + e.message);
    res.json({ url: null, error: e.message });
  }
});
router.get("/stock/portrait/:name", (req, res) => {
  const f = path.join(PEOPLE_CACHE, path.basename(req.params.name));
  if (!fs.existsSync(f)) return res.status(404).send("нет портрета");
  allowCors(res).set("Cache-Control", "max-age=31536000").sendFile(f);
});
