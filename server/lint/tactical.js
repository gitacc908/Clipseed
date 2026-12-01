// Проверки кода сцены стиля «Тактика» (рельефные карты, src/kit/tactical/) — типичные ошибки ИИ из прошлых рендеров.
// Вход — lintScene в server/lint/paper.js (по theme === "tactical").
import fs from "fs";
import { stripComments } from "../util.js";

// коды флагов и синонимы — из самого кита (src/kit/tactical/flags.tsx), без копии списка
const FLAGS_SRC = (() => { try { return fs.readFileSync(new URL("../../src/kit/tactical/flags.tsx", import.meta.url), "utf8"); } catch { return ""; } })();
const FLAG_CODES = new Set([
  ...[...(FLAGS_SRC.match(/export type FlagCode =([^;]*);/)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]),
  ...[...(FLAGS_SRC.match(/FLAG_ALIASES[^=]*=\s*\{([^}]*)\}/)?.[1] ?? "").matchAll(/(\w+):/g)].map((m) => m[1]),
]);

// элементы бумаги — в «Тактике» чужие (вместо них Territory, StatPlaque, QuoteNote, карточки)
export const PAPER_ONLY = ["MapView", "Scrap", "Words", "Pic", "CutOut", "Dymo", "Sticky", "HandNote", "Newspaper", "MarkerCircle", "FlipCounter"];

// войска и знамёна до пороха (дубли ANCIENT_TYPES / ANCIENT_FLAGS из src/kit/tactical — сверяет tests/static.test.mjs)
export const ANCIENT_TYPES = ["spearmen", "swordsmen", "archers", "cavalry", "elephants", "galley"];
export const ANCIENT_FLAGS = ["rome", "carthage", "sparta", "athens", "macedon", "persia", "gaul"];
// техника XX века — в древней битве чужая
const MODERN_TYPES = ["armor", "mech", "motorized", "recon", "airborne", "air", "naval", "artillery", "engineer", "hq"];

export function lintTactical(code, paragraphs) {
  const warn = [];
  const body = stripComments(code);
  const paper = PAPER_ONLY.filter((c) => new RegExp(`<${c}\\b`).test(body));
  if (!/<TerrainMap\b/.test(body))
    warn.push(`⚠ Выбран стиль «Тактика», но в сцене нет ни одной рельефной карты (TerrainMap)${paper.length ? " — вместо неё бумажные элементы: " + paper.join(", ") : ""}. ИИ написал сцену не в том стиле: скопируй инструкцию заново (кнопка сама вписывает выбранный стиль) и попроси переписать ролик в стиле tactical.`);
  else if (paper.length)
    warn.push(`В стиле «Тактика» встречаются бумажные элементы: ${paper.join(", ")} — замени на элементы tactical (Territory, StatPlaque, QuoteNote, карточки).`);
  if (!/РАСКАДРОВКА/i.test(code)) warn.push("Нет комментария-раскадровки в начале кода (сцена → что на карте → на каком слове).");
  if (!/\bcue\(/.test(body)) warn.push("Нет ни одного cue(seg, \"слово\") — события на карте стоят «на глаз», а не на словах диктора.");
  if (!/<Captions\b/.test(body)) warn.push("Нет <Captions> — субтитры обязательны.");
  const shots = body.split(/<Shot\b/).slice(1);
  // одна карта может идти через несколько абзацев (непрерывная камера) — сцен бывает меньше, чем абзацев, но не больше
  if (paragraphs && shots.length > paragraphs)
    warn.push(`Сцен (<Shot>) ${shots.length}, а абзацев ${paragraphs} — в «Тактике» сцен не больше, чем абзацев: одна карта идёт на несколько абзацев, камера перелетает сама.`);
  if (/<(Person|Multiply)\b/.test(body))
    warn.push("В стиле «Тактика» человечки и Multiply выглядят чужеродно — массу войск показывай <Swarm> (фишки), строй — <Front>.");
  if (/<svg\b/.test(body))
    warn.push("Самодельный <svg> поверх карты — для войск есть Unit / Front / Swarm, для манёвров BattleArrow, для фронта FrontLine.");
  if (/<layout\b|\blayout\(\s*"/.test(body))
    warn.push("Раскладки кадра layout(…) — для бумаги; в «Тактике» место задаёт карта (map.pt, map.fit, map.focus).");
  const manualCam = [...body.matchAll(/<CamPath\b[\s\S]*?keys=\{\[([\s\S]*?)\]\}/g)].some((m) => /\bzoom\s*:/.test(m[1]));
  if (manualCam)
    warn.push("Камера над картой задана вручную (x / y / zoom) — используй { t, ...map.fit(...) } и { t, ...map.focus(место, км) }: карта всегда заполняет кадр, цель над субтитрами, наезды чёткие.");
  const loud = shots.map((sh, i) => (/<TerrainMap\b/.test(sh) && i > 0 && !/transition="(none|fade)"/.test(sh) ? i + 1 : 0)).filter(Boolean);
  if (loud.length)
    warn.push(`Сцены с картой ${loud.join(", ")} начинаются эффектным переходом — у документальных карт переходов нет: продолжай ту же карту в одном Shot на несколько абзацев (камера перелетит сама) или ставь transition="none".`);
  const unitTags = [...body.matchAll(/<(Unit|Front|Swarm)\b[^>]*>/g)].map((m) => m[0]);
  const noFlag = unitTags.filter((tag) => !/\bflag=/.test(tag)).length;
  if (unitTags.length && noFlag)
    warn.push(`У ${noFlag} из ${unitTags.length} фишек/строёв нет флага — в сражении зрителю непонятно, кто с кем воюет. Добавь flag="…" каждой стороне (Unit, Front, Swarm).`);
  const unknownFlags = FLAG_CODES.size ? [...new Set([...body.matchAll(/\bflag="([^"]+)"/g)].map((m) => m[1]))].filter((f) => !f.startsWith("#") && !FLAG_CODES.has(f.toLowerCase())) : [];
  if (unknownFlags.length)
    warn.push(`Флаги ${unknownFlags.map((f) => `«${f}»`).join(", ")} в наборе нет — будет пустой нейтральный флажок. Возьми код из списка (us uk de su jp it fr pl cn tw kr kp nl be gr in ru ua un vn svn fi hu ro tr il eg iq ir ca au) или цвет стороны "#…".`);
  // даты: бирки в углу сменяют друг друга (без until прошлая остаётся под новой — две даты одна на другой),
  // у портрета своя бирка с датой — вместе с DateTag дата в кадре дважды
  const dateTags = [...body.matchAll(/<DateTag\b[^>]*>/g)].map((m) => m[0]);
  const openDates = dateTags.slice(0, -1).filter((tag) => !/\buntil=/.test(tag)).length;
  if (openDates)
    warn.push(`У ${openDates} из ${dateTags.length} бирок DateTag (кроме последней) нет until — следующая дата ляжет поверх прошлой, в углу будут две даты. Ставь until на слово, где начинается следующая бирка.`);
  const portraitDates = [...body.matchAll(/<PortraitFrame\b[^>]*\bdate=/g)].length;
  if (dateTags.length && portraitDates)
    warn.push(`У ${portraitDates} портретов PortraitFrame есть date, а в углу уже висит DateTag — дата в кадре дважды. Убери date у PortraitFrame (дата сцены — в DateTag) или вместо date допиши год в title.`);
  // зона без map — штриховка ложится и на море (ролик MacArthur, 10:15); тег до «/>» (в points бывает «=>»)
  const seaZones = [...body.matchAll(/<Zone\b[\s\S]*?\/>/g)].filter((m) => !/\bmap=/.test(m[0])).length;
  if (seaZones)
    warn.push(`У ${seaZones} зон (Zone) нет map={map} — штриховка заходит в море. Передай map={map}: зона ляжет только на сушу.`);
  // единый вид (ролик MacArthur 2026-10-31: три разные подложки, Корея то красная, то фиолетовая)
  warn.push(...lookWarnings(tacticalLook(code)));
  // эпохи не смешиваются: древние войска и знамёна — без танков, джипов, самолётов и флагов современных стран
  const types = [...body.matchAll(/\btypes?=\{?\[?([^}>]*)/g)].flatMap((m) => [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]));
  const flags = [...body.matchAll(/\bflag="([\w#-]+)"/g)].map((m) => m[1]);
  const ancient = types.some((t) => ANCIENT_TYPES.includes(t)) || flags.some((f) => ANCIENT_FLAGS.includes(f));
  if (ancient) {
    const modT = [...new Set(types.filter((t) => MODERN_TYPES.includes(t)))];
    const modF = [...new Set(flags.filter((f) => !ANCIENT_FLAGS.includes(f) && !f.startsWith("#")))];
    if (modT.length || modF.length)
      warn.push(`Древняя битва, но в кадре ${[modT.length ? "техника XX века (type " + modT.join(", ") + ")" : "", modF.length ? "флаги современных стран (" + modF.join(", ") + ")" : ""].filter(Boolean).join(" и ")} — замени на древние войска (spearmen, swordsmen, archers, cavalry, elephants, galley) и знамёна (${ANCIENT_FLAGS.join(", ")} или цвет "#…").`);
  }
  return warn;
}

// ───────── единый вид ролика: подложка и цвета сторон ─────────
const AREA_TAGS = ["Territory", "Zone", "BattleArrow", "FrontLine"];
const FIT_PALETTES = [["operational", "snow"]]; // пары, которые можно чередовать: операция и бой крупным планом зимой

/** Что в коде определяет вид: подложки TerrainMap по порядку, стороны флагов (flag → side), Atlas, цвета вручную. */
export function tacticalLook(code) {
  const body = stripComments(String(code || ""));
  const palettes = [...body.matchAll(/<TerrainMap\b[^>]*>/g)].map((m) => (m[0].match(/\bpalette="(\w+)"/) || [])[1] || "auto");
  const sides = new Map();
  for (const m of body.matchAll(/<(Unit|Front|Swarm)\b[^>]*>/g)) {
    const side = (m[0].match(/\bside="([^"]+)"/) || [])[1], flag = (m[0].match(/\bflag="([^"]+)"/) || [])[1];
    if (side && flag) (sides.get(flag) ?? sides.set(flag, new Set()).get(flag)).add(side);
  }
  // тег до «/>»: в points бывает «=>»
  const manual = [...body.matchAll(new RegExp(`<(${AREA_TAGS.join("|")})\\b[\\s\\S]*?\\/>`, "g"))]
    .filter((m) => /\bcolor=/.test(m[0]) && !/\bside=/.test(m[0])).map((m) => m[1]);
  return { palettes, sides, atlas: (body.match(/<Atlas\b/g) || []).length, manual };
}

/** Замечания к виду одной сцены (части). */
export function lookWarnings({ palettes, sides, atlas, manual }) {
  const warn = [];
  const main = palettes.filter((p) => p !== "satellite");
  const kinds = [...new Set(main)];
  // разнобой: вернулись к прошлому виду после другого (A → B → A) или больше двух видов
  const back = main.some((p, i) => i > 1 && p !== main[i - 1] && main.slice(0, i - 1).includes(p) &&
    !FIT_PALETTES.some((pair) => pair.includes(p) && pair.includes(main[i - 1])));
  if (kinds.length > 2 || back)
    warn.push(`Подложки карт скачут: ${palettes.join(" → ")} — ролик выглядит собранным из разных. Держи один вид карты (palette) на весь ролик или главу: operational (или desert / snow по местности); зимой можно чередовать operational и snow.`);
  if (palettes.slice(1).includes("satellite"))
    warn.push(`Спутник (palette="satellite") не в первой карте — тёмный снимок посреди ролика выбивается из вида. Спутник — только открывающий общий план, дальше — основной вид (${kinds[0] ?? "operational"}).`);
  if (atlas > 1)
    warn.push(`Политическая карта Atlas — ${atlas} раза: пёстрые страны каждый раз заново путают зрителя. Atlas — один раз в начале, дальше стороны — Territory с side.`);
  const mixed = [...sides].filter(([, s]) => s.size > 1).map(([f, s]) => `${f} — ${[...s].join(" и ")}`);
  if (mixed.length)
    warn.push(`Одна армия в разных цветах: ${mixed.join("; ")}. Цвет стороны (side) у армии один на весь ролик — у фишек, областей, зон и стрелок.`);
  if (manual.length)
    warn.push(`Цвет задан вручную (color) у ${[...new Set(manual)].join(", ")} — цвета расходятся с фишками и между сценами. Ставь side той армии, как у её фишек (side="red" / "blue" / "gray" / "orange"…), color не пиши.`);
  return warn;
}
