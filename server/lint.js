// Проверки кода сцены от ИИ (до рендера): шаблонность, темп, неизвестные персонажи, клипарты и фоны.
// Замечания рендер не блокируют — пользователь отправляет их ИИ вместе с контактным листом.
// Меняешь компоненты кита — обнови списки имён в server/lint/* и инструкции AGENT*.md.
//   lint/paper.js    — lintScene: бумага (и вход для остальных стилей)
//   lint/niche.js    — lintNiche: ниши финансы / технологии
//   lint/stickman.js — lintStickman, introBackground, shotsForGeneration
//   lint/flat.js     — lintFlat: «Плоский» (набор src/flat, камера по словам, надписи)
//   lint/tactical.js — lintTactical: «Тактика» (рельефные карты, флаги, камера map.fit / map.focus)
export { lintScene } from "./lint/paper.js";
export { shotsForGeneration, mergeShots, introBackground } from "./lint/stickman.js";
