// Проверка кода сцены стиля «Бумага»: раскадровка, глаголы, переходы, повторы иконок. Стикманы и ниши — свои модули.
import { stripComments } from "../util.js";
import { lintStickman } from "./stickman.js";
import { lintFlat, lintFlatHero } from "./flat.js";
import { lintNiche } from "./niche.js";
import { lintStock } from "./stock.js";
import { lintLesson } from "./lesson.js";
import { lintTactical } from "./tactical.js";
import { boardOfCode, checkBoard } from "../board/paper.js";
import * as tacticalBoard from "../board/tactical.js";
import { isGainScan } from "../gainscan-looks.js";

// Анализ шаблонности кода от ИИ. Возвращает список замечаний (рендер не блокирует) —
// пользователь отправляет их ИИ вместе с контактным листом.
const VERBS = ["Move", "CamPath", "Multiply", "Bar", "Swap", "Morph", "TearApart", "Route", "Punch", "Spotlight", "Say", "MapView", "PaperChart", "NetGraph", "MoneyFlow", "NeuralNet", "Circuit"];
// раскладки кадра из src/kit/layout.tsx (LAYOUTS)
export const LAYOUTS = ["hero", "thirds", "diagonal", "pile", "bleed", "deck", "frame", "strip", "split", "void", "orbit"];
export const ICONS = ["Plane", "Building", "Skyline", "Island", "Ship", "Car", "House", "Tree", "Person", "Pin", "Globe", "Rocket", "Factory", "Money", "Book", "Phone", "Coin", "Burst"];
/** text — текст озвучки (по нему — язык надписей в нишах); target — изучаемый язык «Урока». */
export function lintScene(code, paragraphs, theme, niche = "", text = "", target = "") {
  if (theme === "lesson") return lintLesson(code, paragraphs, text, target);
  if (theme === "stickman") return lintStickman(code, paragraphs);
  if (theme === "flat") return niche === "hero" ? lintFlatHero(code, paragraphs) : lintFlat(code, paragraphs);
  if (theme === "gymmotion") return /<GymMotion\b/.test(code) ? [] : ["Use GymMotion to render the Gym Motion storyboard."];
  if (theme === "stickstory") return /<StickStory\b/.test(code) ? [] : ["Use StickStory to render the Stick Story storyboard."];
  if (isGainScan(theme)) return /<GainScanReel\b/.test(code) ? [] : ["Use GainScanReel to render the GainScan storyboard."];
  if (theme === "flatscience") return /<FlatScience\b/.test(code) ? [] : ["Use FlatScience for this storyboard."];
  if (theme === "atlastoons") return /<AtlasToons\b/.test(code) ? [] : ["Use AtlasToons to render this storyboard."];
  if (theme === "whatif") return /<WhatIf\b/.test(code) ? [] : ["Use WhatIf to render this storyboard."];
  if (theme === "ifyou") return /<IfYou\b/.test(code) ? [] : ["Use IfYou to render this storyboard."];
  if (theme === "inkstage") return /<InkStage\b/.test(code) ? [] : ["Use InkStage to render this storyboard."];
  if (theme === "toontales" || theme === "lifearc") return /<ToonTales\b/.test(code) ? [] : ["Use ToonTales to render this storyboard."];
  if (theme === "tinycinema") return /<TinyCinema\b/.test(code) ? [] : ["Use TinyCinema to render this storyboard."];
  if (theme === "kutzergast") return /<Kutzergast\b/.test(code) ? [] : ["Use Kutzergast to render this storyboard."];
  if (theme === "chronicle") return /<Chronicle\b/.test(code) ? [] : ["Use Chronicle to render the Chronicle storyboard."];
  if (theme === "gymcomic") return /<GymComic\b/.test(code) ? [] : ["Use GymComic to render the Gym Comic storyboard."];
  if (theme === "tactical") {
    // сцена по раскадровке «Тактики»: карту, камеру и флаги даёт src/kit/board-tactical.tsx — проверяем саму раскадровку
    if (/<TacticalBoardScene\b/.test(code)) {
      const b = tacticalBoard.boardOfCode(code);
      if (!b) return ["Раскадровка BOARD в Scene.tsx не читается — соберите сцену заново."];
      return tacticalBoard.checkBoard(b, String(text || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)).warnings;
    }
    return lintTactical(code, paragraphs);
  }
  if (theme === "stock") return lintStock(code, paragraphs, text, niche);
  // сцена по раскадровке (локальная модель): анимацию даёт src/kit/board.tsx — проверяем саму раскадровку
  if (/<BoardScene\b/.test(code)) {
    const b = boardOfCode(code);
    if (!b) return ["Раскадровка BOARD в Scene.tsx не читается — соберите сцену заново."];
    return checkBoard(b, String(text || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)).warnings;
  }
  const warn = [];
  const body = stripComments(code);
  if (/<TerrainMap\b/.test(body))
    warn.push(`В сцене рельефная карта TerrainMap (стиль «Тактика»), а в студии выбран стиль «${theme || "paper"}». Выбери «Тактику» или попроси ИИ бумажную карту MapView.`);
  if (!/РАСКАДРОВКА/i.test(code)) warn.push("Нет комментария-раскадровки в начале кода (сцена → глагол → на каком слове).");
  if (!/\bcue\(/.test(body)) warn.push("Нет ни одного cue(seg, \"слово\") — акценты стоят «на глаз», а не на словах диктора.");
  const shots = body.split(/<Shot\b/).slice(1);
  if (paragraphs && shots.length && shots.length !== paragraphs)
    warn.push(`Сцен (<Shot>) ${shots.length}, а абзацев в тексте ${paragraphs} — должно совпадать.`);
  const info = shots.map((s, i) => {
    const verbs = VERBS.filter((v) => new RegExp(`<${v}\\b`).test(s));
    const moveKeys = [...s.matchAll(/<Move\b[\s\S]*?keys=\{\[([\s\S]*?)\]\}/g)].some((m) => (m[1].match(/\bt\s*:/g) || []).length >= 2);
    const dynamic = moveKeys || verbs.some((v) => v !== "Move" && v !== "Say");
    const tr = (s.match(/transition="(\w+)"/) || [])[1] || (i === 0 ? "none" : "tear");
    const lr = /from="left"/.test(s) && /from="right"/.test(s);
    const icons = ICONS.filter((ic) => new RegExp(`<${ic}\\b`).test(s));
    return { verbs, dynamic, tr, lr, icons };
  });
  // передний план на карте: размытые цветные клочки у краёв выглядят пятнами брака и закрывают подписи (ролик Ever Given, 2026-11-01)
  const fgMaps = shots.map((s, i) => (/<MapView\b/.test(s) && /<Foreground\b/.test(s) ? i + 1 : 0)).filter(Boolean);
  if (fgMaps.length)
    warn.push(`Передний план <Foreground> на карте (сцены ${fgMaps.join(", ")}) — размытые клочки у края выглядят пятнами и закрывают подписи и маршруты. Убери Foreground из сцен с MapView; глубину карте дают наезд камеры и булавки.`);
  info.forEach((s, i) => {
    if (!s.dynamic) warn.push(`Сцена ${i + 1} статична: элементы только появляются. Нужен глагол — Move с 2+ ключами, CamPath, Multiply, Bar, Swap, TearApart, Route, Punch…`);
    if (i > 0 && s.tr === info[i - 1].tr && s.tr !== "none") warn.push(`Сцены ${i} и ${i + 1}: одинаковый переход "${s.tr}".`);
    if (i > 0 && s.verbs.length && s.verbs.join() === info[i - 1].verbs.join()) warn.push(`Сцены ${i} и ${i + 1} построены одинаково (${s.verbs.join(", ")}).`);
  });
  // яркие переходы приедаются: glitch и stamp — не больше 2 раз за ролик
  for (const tr of ["glitch", "stamp"]) {
    const n = info.filter((s) => s.tr === tr).length;
    if (n > 2) warn.push(`Переход "${tr}" стоит ${n} раз — больше 2 раз за ролик он приедается, оставь самые сильные моменты.`);
  }
  const lr = info.map((s, i) => (s.lr ? i + 1 : 0)).filter(Boolean);
  if (lr.length > 1) warn.push(`Схема «слева/справа» в сценах ${lr.join(", ")} — допустимо 1 раз за ролик; сравнение покажи ростом, поглощением или Multiply.`);
  // повторы иконок: старый список фигур + всё, что импортировано из наборов иконок (icons) и фигур (shapes)
  const imported = new Set(ICONS);
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'][^"']*kit\/(icons|shapes)[^"']*["']/g))
    for (const name of m[1].split(",").map((x) => x.trim().split(/\s+as\s+/).pop()).filter((x) => /^[A-Z]/.test(x))) imported.add(name);
  const repeats = [];
  for (const ic of imported) {
    const uses = shots.reduce((a, sh) => a + (sh.match(new RegExp(`<${ic}\\b`, "g")) || []).length, 0);
    const scenes = shots.filter((sh) => new RegExp(`<${ic}\\b`).test(sh)).length;
    if (scenes > 2 || uses > 4) repeats.push(`${ic} (${uses} раз в ${scenes} сценах)`);
  }
  if (repeats.length)
    warn.push(`Повторяются одни и те же иконки: ${repeats.join(", ")}. Зритель видит один и тот же рисунок снова и снова — замени часть на другие предметы, фото (Pic), газету, карту или крупный план детали.`);
  const dyn = info.filter((s) => s.dynamic).length;
  if (shots.length >= 3 && dyn < Math.ceil(shots.length * 0.7)) warn.push(`Движение есть только в ${dyn} из ${shots.length} сцен.`);
  warn.push(...lintLayouts(body, shots));
  if (niche) warn.push(...lintNiche(body, shots, niche, text));
  return warn;
}

// Раскладки кадра: const L1 = layout("thirds", u) в начале, L1.hero внутри сцены — у каждой сцены своя, соседние разные.
function lintLayouts(body, shots) {
  const warn = [];
  const vars = new Map();
  for (const m of body.matchAll(/(?:const|let)\s+(\w+)\s*=\s*layout\(\s*["'](\w+)["']/g)) vars.set(m[1], m[2]);
  // производные места раскладки: const h0 = slot(L0, "hero", …) / const box = L0.hero — в сцене стоит h0, а не L0.
  for (let pass = 0; pass < 2; pass++)
    for (const m of body.matchAll(/(?:const|let)\s+(\w+)(?:\s*:[^=\n]+)?\s*=\s*([^;\n]+)/g)) {
      if (vars.has(m[1])) continue;
      const src = [...vars].find(([v]) => new RegExp(`\\b${v}\\b`).test(m[2]));
      if (src) vars.set(m[1], src[1]);
    }
  const unknown = [...new Set([...body.matchAll(/\blayout\(\s*["'](\w+)["']/g)].map((m) => m[1]).filter((n) => !LAYOUTS.includes(n)))];
  if (unknown.length) warn.push(`Нет таких раскладок: ${unknown.join(", ")}. Есть: ${LAYOUTS.join(" ")}.`);
  const per = shots.map((s) => {
    const inline = [...s.matchAll(/\blayout\(\s*["'](\w+)["']/g)].map((m) => m[1]);
    // сцена может задеть место соседней раскладки (общая переменная) — берём раскладку, на которую ссылок больше
    const hits = new Map();
    for (const [v, n] of vars) { const k = (s.match(new RegExp(`\\b${v}\\b`, "g")) || []).length; if (k) hits.set(n, (hits.get(n) || 0) + k); }
    const viaVar = [...hits].sort((a, b) => b[1] - a[1]).map(([n]) => n);
    return [...inline, ...viaVar][0] || "";
  });
  const withL = per.filter(Boolean).length;
  if (shots.length >= 3 && withL < Math.ceil(shots.length / 2))
    warn.push(`Раскладка кадра (layout) есть только в ${withL} из ${shots.length} сцен — без неё всё встаёт в центр и ролик однообразен. Дай сценам свои раскладки: ${LAYOUTS.join(" ")}.`);
  per.forEach((n, i) => {
    if (i > 0 && n && n === per[i - 1]) warn.push(`Сцены ${i} и ${i + 1}: одна и та же раскладка "${n}" подряд — возьми другую.`);
  });
  const distinct = new Set(per.filter(Boolean)).size;
  if (shots.length >= 5 && withL >= Math.ceil(shots.length / 2) && distinct < 4)
    warn.push(`Всего ${distinct} разные раскладки на ${shots.length} сцен — возьми хотя бы 4 разные.`);
  return warn;
}
