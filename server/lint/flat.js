// Стиль «Плоский» (src/flat): проверка кода сцены от ИИ регулярками — набор, камера по словам, надписи для телефона.
import fs from "node:fs";
import { stripComments } from "../util.js";

// цвета палитры FLAT — прямо из src/flat/core.tsx (один источник); белый и чёрный — тоже свои
const FLAT_HEX = (() => {
  try {
    const src = fs.readFileSync(new URL("../../src/flat/core.tsx", import.meta.url), "utf8");
    const block = src.slice(src.indexOf("export const FLAT = {"), src.indexOf("};", src.indexOf("export const FLAT = {")));
    return new Set([...block.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0].toUpperCase()).concat(["#FFFFFF", "#000000"]));
  } catch { return new Set(["#FFFFFF", "#000000"]); }
})();

// компоненты набора, которые двигают картинку сами (кроме камеры)
const MOVERS = ["Orbit", "Trail", "Rocket", "Comet", "Asteroid", "Satellite", "Impact", "LightBeam", "Ring", "Burst", "SpeedLines", "Counter", "TempGauge", "Timeline", "Axis", "Halo",
  "Shape", "Volcano", "Wave", "Sea", "Flood", "Iceberg", "Glacier", "Splash", "IceSheet", "Rain", "Snow", "Astronaut", "Cloud"];

/** Замечания к сцене «Плоского» стиля (paragraphs — число абзацев озвучки). */
export function lintFlat(code, paragraphs) {
  const warn = [];
  const body = stripComments(code);
  if (!/РАСКАДРОВКА/i.test(code)) warn.push("Нет комментария-раскадровки в начале кода (абзац → куда смотрит камера → что происходит на каком слове).");
  if (!/from\s+["']\.\.\/src\/flat["']/.test(body)) warn.push('Импортируй набор стиля: import { … } from "../src/flat" — у «Плоского» свой набор, не src/kit.');
  if (/<(Stage|Shot)\b/.test(body)) warn.push("<Stage> и <Shot> — из «Бумаги»: в «Плоском» один непрерывный мир — <FlatStage cam={…}> и внутри <Space>.");
  if (!/<FlatStage\b/.test(body)) warn.push("Нет <FlatStage cam={…}> — сцена «Плоского» стиля целиком внутри него.");
  if (!/<(Space|Land)\b/.test(body)) warn.push("Нет <Space> (космос) или <Land> (поверхность Земли) — тела, предметы и эффекты ставятся внутрь них (мир под камерой).");
  if (/<Space\b/.test(body) && /<Land\b/.test(body) && !/<Flash\b/.test(body))
    warn.push("Есть и космос, и поверхность, но нет <Flash> — переключение миров видно скачком: камера ныряет в Землю, в этот момент Space opacity → 0, Land → 1 и <Flash at={…}> прячет переход.");
  if (!/\bcue\(/.test(body)) warn.push('Нет ни одного cue(s, "слово") — события и камера стоят «на глаз», а не на словах диктора.');
  // камера: на каждый абзац — свой план (look / fit или ключ { t, x, y })
  const keys = (body.match(/\b(look|fit)\(/g) || []).length + (body.match(/\{\s*t\s*:[^{}]*\bx\s*:/g) || []).length;
  if (paragraphs && keys < paragraphs)
    warn.push(`Камера меняет план ${keys} раз на ${paragraphs} абзацев — на каждый абзац нужен свой план (look / fit на слове этого абзаца), иначе ролик — одна картинка.`);
  // надписи для телефона
  // фразы Pop — не мельче 56, подписи (Pill, Tag, Counter) — не мельче 44
  const tiny = [...body.matchAll(/<(Pop|Pill|Tag|Counter)\b[^>]*?\bsize=\{(\d+(?:\.\d+)?)\}/g)].filter((m) => Number(m[2]) < (m[1] === "Pop" ? 56 : 44)).map((m) => `${m[1]} size=${m[2]}`);
  if (tiny.length) warn.push(`Мелкие надписи: ${[...new Set(tiny)].join(", ")} — ролики смотрят с телефона: фразы Pop не мельче 56 (лучше 60–90), подписи не мельче 44, главные слова и цифры 110–150.`);
  const labels = (body.match(/<(Pop|Pill|Tag|Counter|TempGauge|Timeline)\b/g) || []).length;
  if (paragraphs && labels < Math.ceil(paragraphs / 2))
    warn.push(`Надписей ${labels} на ${paragraphs} абзацев — субтитров в этом стиле нет, ключевые слова и цифры показывай Pop / Pill / Tag / Counter (хотя бы в каждом втором абзаце).`);
  const movers = MOVERS.filter((m) => new RegExp(`<${m}\\b`).test(body));
  if (paragraphs >= 4 && movers.length < 2)
    warn.push("Кроме камеры почти ничего не движется — дай событиям тело: орбита, путь, удар, луч света, счётчик, ось, оболочка (" + MOVERS.slice(0, 10).join(", ") + ").");
  if (/\buseClock\(/.test(body)) warn.push("useClock — из «Бумаги»; время в «Плоском» — useStage().t.");
  // дисциплина палитры: свои цвета мимо FLAT — кадр пестрит
  const own = [...new Set([...body.matchAll(/["'`](#[0-9A-Fa-f]{6})\b/g)].map((m) => m[1].toUpperCase()))].filter((c) => !FLAT_HEX.has(c));
  if (own.length > 3) warn.push(`Своих цветов мимо палитры ${own.length} (${own.slice(0, 5).join(", ")}) — кадр пестрит. Бери FLAT.*: 3–4 цвета в кадре, акцент (FLAT.sun, опасность — FLAT.hot) — только у главного слова или тела.`);
  return warn;
}

// планы 3D-блока «Улица» — прямо из src/flat/three/street3d.tsx (ключи SHOTS)
const STREET_SHOTS = (() => {
  try {
    const src = fs.readFileSync(new URL("../../src/flat/three/street3d.tsx", import.meta.url), "utf8");
    const block = src.slice(src.indexOf("const SHOTS"), src.indexOf("\n};", src.indexOf("const SHOTS")));
    return new Set([...block.matchAll(/^ {2}(\w+): \{ a:/gm)].map((m) => m[1]));
  } catch { return new Set(); }
})();

// общий 3D-блок <Place3D>: места (PLACES в places.ts), действия и планы камеры (ACTIONS, CAMS в place3d.tsx)
const keysIn = (file, start) => {
  try {
    const src = fs.readFileSync(new URL(`../../src/flat/three/${file}`, import.meta.url), "utf8");
    const block = src.slice(src.indexOf(start), src.indexOf("\n};", src.indexOf(start)));
    return new Set([...block.matchAll(/^ {2}(\w+): \{ note:/gm)].map((m) => m[1]));
  } catch { return new Set(); }
};
const P3D = { place: keysIn("places.ts", "export const PLACES"), action: keysIn("place3d.tsx", "const ACTIONS"), cam: keysIn("place3d.tsx", "const CAMS") };
const NAME3D = { place: "места", action: "действия", cam: "плана камеры" };

// открывающие теги <Name …> целиком: «>» внутри {…} (стрелки, сравнения) тег не закрывает
function jsxTags(body, name) {
  const tags = [];
  for (const m of body.matchAll(new RegExp(`<${name}\\b`, "g"))) {
    let depth = 0, i = m.index + m[0].length;
    for (; i < body.length; i++) {
      const c = body[i];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    tags.push(body.slice(m.index, i + 1));
  }
  return tags;
}

/** Замечания к сцене ниши hero «Плоского» (сцены-куски Cut, герой, 2D-наборы, 3D-вставки, надписи). */
export function lintFlatHero(code, paragraphs) {
  const warn = [];
  const body = stripComments(code);
  if (!/РАСКАДРОВКА/i.test(code)) warn.push("Нет комментария-раскадровки в начале кода (абзац → кусок → фон → что делает герой на каком слове).");
  if (!/from\s+["']\.\.\/src\/flat["']/.test(body)) warn.push('Импортируй набор: import { … } from "../src/flat" — у ниши «Герой» свой набор, не src/kit.');
  if (/<(Stage|Shot)\b/.test(body)) warn.push("<Stage> и <Shot> — из «Бумаги»: в нише «Герой» сцены — куски <Cut from to> подряд.");
  if (/\buseClock\(/.test(body)) warn.push("useClock — из «Бумаги»: время в нише «Герой» — секунды от начала видео (cue, s.start), его не нужно читать.");
  const cuts = (body.match(/<Cut\b/g) || []).length;
  if (!cuts) warn.push("Нет ни одного <Cut from to> — ролик собирается из кусков подряд, у каждого свой фон и действие героя.");
  else if (paragraphs && cuts < paragraphs)
    warn.push(`Кусков ${cuts} на ${paragraphs} абзацев — новый кусок нужен каждые 3–6 с (1–3 на абзац), иначе картинка застывает.`);
  if (!/\bcue\(/.test(body)) warn.push('Нет ни одного cue(s, "слово") — события стоят «на глаз», а не на словах диктора.');
  // герой в кадре: Hero / Bust / Street3D — в большинстве кусков
  const heroes = (body.match(/<(Hero|Bust|Street3D|Place3D)\b/g) || []).length;
  if (cuts >= 3 && heroes < Math.ceil(cuts * 0.6))
    warn.push(`Герой есть примерно в ${heroes} из ${cuts} кусков — он «ты» из названия и должен быть в большинстве сцен (комната, улица, рядом с фактом, крупно по пояс).`);
  // эмоции меняются на словах
  if (/<(Hero|Bust)\b/.test(body) && !/\bmoves=\{/.test(body))
    warn.push("Герой нигде не меняет позу и эмоцию (moves) — на сильном слове он смеётся, пугается, пожимает плечами, показывает.");
  // мелкие надписи
  const tiny = [...body.matchAll(/<(Chip|BigTitle|BottomLine|Checklist|Stamp)\b[^>]*?\bsize=\{(\d+(?:\.\d+)?)\}/g)]
    .filter((m) => Number(m[2]) < (m[1] === "BigTitle" || m[1] === "Stamp" ? 70 : 44)).map((m) => `${m[1]} size=${m[2]}`);
  if (tiny.length) warn.push(`Мелкие надписи: ${[...new Set(tiny)].join(", ")} — ролики смотрят с телефона: плашки и строки не мельче 44, заголовки и штампы 70–110.`);
  // 3D-блок: известные планы
  for (const m of body.matchAll(/shot:\s*["'](\w+)["']/g))
    if (STREET_SHOTS.size && !STREET_SHOTS.has(m[1])) warn.push(`В <Street3D> нет плана "${m[1]}" — есть: ${[...STREET_SHOTS].join(", ")}.`);
  if ((body.match(/<Street3D\b/g) || []).length > 2) warn.push("3D-вставок больше двух — 3D только для крюка в начале и 1 раз за ролик, остальное — 2D-сцены.");
  // общий 3D-блок: известные места, действия, планы камеры
  if (/<Place3D\b/.test(body))
    for (const k of ["place", "action", "cam"]) {
      const bad = [...new Set([...body.matchAll(new RegExp(`\\b${k}[=:]\\s*\\{?["'](\\w+)["']`, "g"))].map((m) => m[1]))].filter((v) => P3D[k].size && !P3D[k].has(v));
      if (bad.length) warn.push(`В <Place3D> нет ${NAME3D[k]} ${bad.map((v) => `"${v}"`).join(", ")} — есть: ${[...P3D[k]].join(", ")}.`);
    }
  // 2D-герой стоит на месте: идёт, бежит, входит и уходит он только в 3D (у других людей — с color= — можно)
  const walkers = jsxTags(body, "Hero").filter((t) => !/\bcolor=/.test(t)).flatMap((t) => [...t.matchAll(/\b(walk|enter|exit)=/g)].map((m) => m[1]));
  if (walkers.length)
    warn.push(`У 2D-героя ${[...new Set(walkers)].map((w) => `${w}=`).join(", ")} — в 2D он ходит деревянно. Движение героя — кусок <Place3D> (action walk / run с dir, сцена входа — walk toward), а 2D-герой стоит: жесты, позы, эмоции.`);
  if (/shot:\s*["']rush["']/.test(body) && !/shot:\s*["']crash["']/.test(body)) warn.push("В <Street3D> есть rush, но нет crash — удар скрываем карточкой: notice → rush → crash → down.");
  // у героя нет своего цвета: бирюзовое худи; оранжевое — как у чужого канала
  const orange = [...body.matchAll(/<(?:Hero|Bust)\b[^>]*?\bcolor=\{?["'](#[0-9A-Fa-f]{6})/g)].some((m) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    return r > 200 && g > 110 && g < 200 && b < 90;
  });
  if (orange) warn.push("Оранжевое худи — как у чужого канала: у героя цвет не задаётся (бирюзовое худи), у других людей — не оранжевый.");
  // плотность кадра: главная картинка + 2–4 детали вокруг в каждом куске
  const details = (body.match(/<(Thing|Scatter|Chip|Checklist|Clock|Bars|Growth|MapCard|YearBadge|Stamp|WallWindow|Door|Bed|Monitor|Chalkboard|Desk|Bench|Stove|Photo)\b/g) || []).length;
  const details3d = (body.match(/<(Street3D|Place3D)\b/g) || []).length * 2; // 3D-место полно само
  if (cuts >= 3 && details + details3d < cuts * 1.5)
    warn.push(`Деталей ${details} на ${cuts} кусков — кадры пустые. В каждом куске: главная картинка (герой / Thing крупно) + 2–4 детали вокруг на словах: Chip с выноской to, Thing / Scatter, предметы комнаты, Checklist.`);
  if (!/<(EndCard|Quote|CommentBox)\b/.test(body) && paragraphs >= 6)
    warn.push("Нет вопроса зрителю: в последней части — <EndCard question=…> (WOULD YOU …?), посреди ролика — <CommentBox>.");
  return warn;
}
