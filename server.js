// Motion Studio: локальная студия моушн-роликов. Здесь — только сборка приложения; всё остальное в server/:
//   config, util, proc — настройки, помощники, запуск процессов;
//   routes/ — маршруты (материалы, сборки, склейка); queue + job — очередь задач;
//   pipeline/ — сборка ролика по этапам (голос → props → кадры → звук → проверки);
//   assets, maps, lint, notes, params, sfx, renders, montage — материалы, карты, проверки, звуки, ролики, склейка;
//   update — версия и обновление программы из папки Google Диска; routes/terrain — рельеф карт стиля «Тактика».
import express from "express";
import motionLabRoutes from "./server/routes/motion-lab.js";
import toonTalesRoutes from "./server/routes/toontales.js";
import whatIfRoutes from "./server/routes/whatif.js";
import { PORT, HOST, RENDERS, SHOTS, PREVIEW, UI } from "./server/config.js";
import assetRoutes from "./server/routes/assets.js";
import jobRoutes from "./server/routes/jobs.js";
import montageRoutes from "./server/routes/montage.js";
import { longFormRoutes } from "./server/routes/long-form.js";
import claudeRoutes from "./server/routes/claude.js";
import batchEditRoutes from "./server/routes/batch-edit.js";
import materialRoutes from "./server/routes/materials.js";
import updateRoutes from "./server/routes/update.js";
import { ensureData, updateGuard } from "./server/update.js";
import terrainRoutes from "./server/routes/terrain.js";
import stockRoutes from "./server/routes/stock.js";
import lumeanRoutes from "./server/routes/lumean.js";
import elevenRoutes from "./server/routes/elevenlabs.js";
import feedbackRoutes from "./server/routes/feedback.js";
import { preflight, trimBundleCache, installSafetyNet } from "./server/startup.js";
import { DEMO, demoGuard } from "./server/demo.js";
import { materialGuard } from "./server/material-archive.js";
import metricsRoutes from "./server/routes/metrics.js";
import languageRoutes from "./server/routes/languages.js";
import developerNotesRoutes from "./server/routes/developer-notes.js";
import styleAssetRoutes from "./server/routes/style-assets.js";

// непойманная ошибка где-то в коде не роняет сервер (и идущую сборку) — пишется в .cache/errors.log
installSafetyNet();

// ───────────────────────── HTTP ─────────────────────────
const app = express();
app.use(express.json({ limit: "10mb" }));
// режим демо (STUDIO_DEMO=1): служебные маршруты закрыты, сборка — только через модель (server/demo.js)
app.use(demoGuard);
app.use(updateGuard);
app.use(materialGuard);
app.use("/renders", express.static(RENDERS, { dotfiles: "ignore" }));
app.use("/screenshots", express.static(SHOTS));
app.use("/preview", express.static(PREVIEW));
app.get("/api/health", (_req, res) => res.json({ app: "Clipseed", instance: process.env.STUDIO_UPDATE_TOKEN || "" }));
app.get("/", (_req, res) => res.sendFile(DEMO ? "index.html" : "clipseed/index.html", { root: UI }));
app.get(["/studio", "/studio/"], (_req, res) => res.sendFile("index.html", { root: UI }));
if (!DEMO) {
  app.get("/long-form", (_req, res) => res.sendFile("long-form/index.html", { root: UI }));
  app.use("/api/long-form", longFormRoutes());
}
app.use(express.static(UI));

app.use(motionLabRoutes);
app.use(toonTalesRoutes);
app.use(whatIfRoutes);
app.use(assetRoutes);
app.use(jobRoutes);
app.use(montageRoutes);
app.use(claudeRoutes);
app.use(languageRoutes);
app.use(batchEditRoutes);
app.use(materialRoutes);
app.use(styleAssetRoutes); // the Assets window by style: preview, remove and restore, add
app.use(updateRoutes);
app.use(metricsRoutes);
app.use(terrainRoutes);
app.use(stockRoutes);
app.use(lumeanRoutes);
app.use(elevenRoutes);
app.use(developerNotesRoutes); // DEVELOPER_NOTES.md at /developer-notes; the regular UI does not link to it
app.use(feedbackRoutes); // отзывы гостей демо-версии → feedback/

// ───────────────────────── ЗАПУСК ─────────────────────────
app.listen(PORT, HOST, () => {
  console.log("🟢 Clipseed Studio запущен");
  console.log(`🔗 Откройте: http://localhost:${PORT}`);
  if (DEMO) console.log("🎬 Режим демо: модель Gemini, ролик до минуты, водяной знак, служебное закрыто");
  console.log("Проверка окружения:");
  preflight();
  trimBundleCache();
  ensureData(); // нет данных карт (студия обновлена кнопкой) — докачать из папки обновлений
});
// окно открывает http://localhost — Windows сначала пробует IPv6 (::1) и, если там никто не слушает, ждёт ~0.3 с на каждое
// соединение; слушаем и ::1 (нет IPv6 или адрес занят — не страшно, остаётся 127.0.0.1)
if (HOST === "127.0.0.1") app.listen(PORT, "::1").on("error", () => {});
