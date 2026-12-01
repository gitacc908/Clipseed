// Стиль «Стикманы»: проверка кода, фон заставки и шоты для генерации картинок во Flow.
import { stem, stripComments } from "../util.js";
import { listCharacters, listClipart, listBackgrounds, builtinClips, SCENE_KINDS } from "../config.js";

// ───────── ШОТЫ ДЛЯ ГЕНЕРАЦИИ: какие картинки ждут Flow и промпты к ним ─────────
// Имена берутся из кода (Backdrop name / Clip name с fallback), которых нет в папках backgrounds/ и clipart/.
// Промпт — из комментария ИИ «/* ШОТЫ ДЛЯ ГЕНЕРАЦИИ … */» в коде («имя |» и строка ниже); если ИИ его не дал — составляется по имени.
export function shotsForGeneration(code) {
  const it = shotItems(code);
  return it && shotsText(it);
}

/** Общий список на весь ролик (пакет стикманов): каждое имя один раз (первое описание), все фоны вместе, все предметы вместе. */
export function mergeShots(codes) {
  const bg = new Map(), clip = new Map();
  for (const c of codes) {
    const it = c ? shotItems(c) : null;
    if (!it) continue;
    for (const x of it.bg) if (!bg.has(x.name.toLowerCase())) bg.set(x.name.toLowerCase(), x);
    for (const x of it.clip) if (!clip.has(x.name.toLowerCase())) clip.set(x.name.toLowerCase(), x);
  }
  return bg.size || clip.size ? shotsText({ bg: [...bg.values()], clip: [...clip.values()] }) : null;
}

function shotsText({ bg, clip }) {
  const line = "----------------------------------------------------------------------";
  let out = "";
  if (bg.length) out += `ФОНЫ (без персонажа) — ${bg.length} шотов — референс НЕ прикреплять → папка backgrounds\n${line}\n\n` + bg.map((x) => `${x.name} |\n${x.prompt}\n`).join("\n") + "\n";
  if (clip.length) out += `ПРЕДМЕТЫ И ЖИВОТНЫЕ (без персонажа) — ${clip.length} шотов — референс НЕ прикреплять, формат 1:1 → папка clipart\n${line}\n\n` + clip.map((x) => `${x.name} |\n${x.prompt}\n`).join("\n");
  return { text: out.trim() + "\n", names: [...bg, ...clip].map((x) => x.name), auto: [...bg, ...clip].filter((x) => x.auto).map((x) => x.name),
    bgNames: bg.map((x) => x.name), clipNames: clip.map((x) => x.name) };
}

/** Картинки, которых нет в папках: фоны и предметы с промптами (из комментария ИИ или по имени). */
function shotItems(code) {
  const body = stripComments(code);
  const bgs = new Set(listBackgrounds().map((f) => stem(f).toLowerCase()));
  const clips = new Set([...builtinClips(), ...listClipart().map(stem)].map((c) => c.toLowerCase()));
  const needBg = [...new Set([...body.matchAll(/<Backdrop\b[^>]*?name="([^"]+)"/g)].map((m) => m[1]))].filter((n) => !bgs.has(n.toLowerCase()));
  const needClip = [...new Set([...body.matchAll(/<Clip\b[^>]*?>/g)].map((m) => m[0]).filter((t) => /fallback="/.test(t)).map((t) => (t.match(/name="([^"]+)"/) || [])[1]).filter(Boolean))].filter((n) => !clips.has(n.toLowerCase()));
  if (!needBg.length && !needClip.length) return null;
  const given = new Map();
  for (const m of code.matchAll(/\/\*\s*ШОТЫ ДЛЯ ГЕНЕРАЦИИ([\s\S]*?)\*\//g))
    for (const x of m[1].matchAll(/^\s*([a-z0-9_]+)\s*\|[^\n]*\n\s*([^\n]+)/gim)) given.set(x[1].toLowerCase(), x[2].trim());
  const words = (n) => n.replace(/_(day|night|sunset|dusk|dawn)$/, " at $1").replace(/_/g, " ");
  const bgPrompt = (n) => given.get(n.toLowerCase()) ?? `wide shot of ${words(n)}, props and details at the left and right edges, empty flat ground in the lower part of the frame, no people, cartoony.`;
  const clipPrompt = (n) => given.get(n.toLowerCase()) ?? `single ${words(n)}, side view, on a plain white background, no shadow, cartoony.`;
  const auto = (n) => !given.has(n.toLowerCase());
  return { bg: needBg.map((n) => ({ name: n, prompt: bgPrompt(n), auto: auto(n) })), clip: needClip.map((n) => ({ name: n, prompt: clipPrompt(n), auto: auto(n) })) };
}

// Стиль «стикманы»: свои правила — частые смены кадра, живые персонажи, только свои элементы
/**
 * Фон заставки стикманов: фон из ролика, которого НЕТ в первых двух кадрах (иначе одна картинка три раза подряд:
 * заставка → кадр 1 → кадр 2). Свои фоны (Backdrop) важнее сцен кодом; белый лист не берём.
 */
export function introBackground(code) {
  const body = stripComments(code);
  const have = new Set(listBackgrounds().map((f) => stem(f).toLowerCase()));
  const bgs = (txt) => [...txt.matchAll(/<(Backdrop|InkScene)\b[^>]*?(?:name|kind)="([^"]+)"/g)]
    .filter((m) => (m[1] === "Backdrop" ? have.has(m[2].toLowerCase()) : m[2] !== "white"))
    .map((m) => ({ name: m[2], own: m[1] === "Backdrop" }));
  const shots = body.split(/<Shot\b/).slice(1);
  const early = new Set(shots.slice(0, 2).flatMap((sh) => bgs(sh).map((b) => b.name.toLowerCase())));
  const all = bgs(body);
  const fresh = all.filter((b) => !early.has(b.name.toLowerCase()));
  return (fresh.find((b) => b.own) ?? fresh[0] ?? all.find((b) => b.own) ?? all[0])?.name;
}

// элементы других стилей, кодовые декорации, животные, фоны «нарисованные картинкой» — справочники правил ниже
const FOREIGN = ["TerrainMap", "MapView", "Scrap", "Words", "Pic", "CutOut", "Dymo", "Sticky", "HandNote", "Newspaper", "MarkerCircle", "FlipCounter", "Territory", "Unit"];
const ACTION_POSE = /pose="(eat|drink|dig|pick|clap|laugh|nod|wave|cheer|scared|cold|fan|firestarter|stab|carryHeavy|fall|hide)"/;
const ANIMALS = ["bison", "antelope", "deer", "mammoth", "wolf", "bear", "lion", "rabbit", "bird"];
const PAINTED = new Set(["savanna", "night", "sunset", "desert", "cave", "snow", "forest", "beach", "room"]);
const SCHEMES = /<(Stickman|HandText|Counter|Chain|Split|IconGrid|Thermo|Timeline|LineChart|BarChart|InkMap|TitleCard|BlockCard|WhatIf|Subscribe|Callout)\b/;
const isWhite = (sh) => /<InkScene\b[^>]*?kind="white"/.test(sh);
const nums = (list) => list.map((ok, i) => (ok ? i + 1 : 0)).filter(Boolean); // номера сцен, где правило сработало

/** Общий разбор сцены для правил: код без комментариев, кадры, что есть в папках студии, каких клипартов и фонов нет. */
function sceneFacts(code, paragraphs) {
  const body = stripComments(code);
  const clips = new Set([...builtinClips(), ...listClipart().map(stem)].map((c) => c.toLowerCase()));
  const used = [...new Set([...body.matchAll(/<Clip\b[^>]*?name="([^"]+)"/g), ...body.matchAll(/hold[RL]="([^"]+)"/g), ...body.matchAll(/clip:\s*"([^"]+)"/g)].map((m) => m[1]))];
  // у <Clip> с fallback пока стоит замена — это не ошибка, а картинка «ждёт генерации»
  const withFb = new Set([...body.matchAll(/<Clip\b[^>]*?>/g)].map((m) => m[0]).filter((tag) => /fallback="/.test(tag)).map((tag) => (tag.match(/name="([^"]+)"/) || [])[1]).filter(Boolean));
  const missing = used.filter((n) => !clips.has(n.toLowerCase()));
  const bgs = new Set(listBackgrounds().map((f) => stem(f).toLowerCase()));
  const badBg = [...new Set([...body.matchAll(/<Backdrop\b[^>]*?>/g)].map((m) => (m[0].match(/name="([^"]+)"/) || [])[1]).filter((n) => n && !bgs.has(n.toLowerCase())))];
  return {
    code, body, paragraphs, shots: body.split(/<Shot\b/).slice(1),
    chars: new Set(listCharacters().map((f) => stem(f).toLowerCase())),
    hardClips: missing.filter((n) => !withFb.has(n)),
    toMake: [...new Set([...missing.filter((n) => withFb.has(n)), ...badBg])],
    ownBackgrounds: listBackgrounds().length > 0,
  };
}

/** Правила стиля «стикманы»: частые смены кадра, живые персонажи, только свои элементы. Порядок правил — порядок замечаний. */
const RULES = [
  (c) => !/РАСКАДРОВКА/i.test(c.code) && "Нет комментария-раскадровки в начале кода (сцена → что делают персонажи → на каком слове).",
  (c) => !/\bcue\(/.test(c.body) && "Нет ни одного cue(seg, \"слово\") — действия стоят «на глаз», а не на словах диктора.",
  (c) => !/<Captions\b/.test(c.body) && "Нет <Captions> — у стиля жёлтые субтитры, без них ролик хуже смотрят без звука.",
  (c) => {
    const foreign = FOREIGN.filter((n) => new RegExp(`<${n}\\b`).test(c.body));
    return foreign.length && `В стиле «Стикманы» элементы других стилей: ${foreign.join(", ")} — замени на InkScene, Stickman, Clip и схемы (Chain, Split, InkMap…).`;
  },
  (c) => {
    const n = c.shots.length, p = c.paragraphs;
    if (p && n < p) return `Сцен (<Shot>) ${n}, а абзацев ${p} — в этом стиле кадр меняется каждые 1–3 с: на абзац 2–4 Shot.`;
    return p && n < p * 1.6 && `Сцен ${n} на ${p} абзацев — темп медленный. Канал держит внимание сменой кадра каждые 1–3 с: дели абзацы на 2–4 Shot.`;
  },
  // крест отдельным клипартом поверх слова или предмета промахивается: студия сдвигает надпись от персонажей, животное уходит
  (c) => {
    const n = (c.body.match(/<Clip\b[^>]*?\bname="cross"/g) || []).length;
    return n && `Крест отдельным <Clip name="cross"> (${n} шт.) — промахивается, когда студия сдвигает надпись или животное уходит. Перечёркивай самой надписью или предметом: cross={cue(seg, "слово")} у HandText / Clip.`;
  },
  (c) => !/<Stickman\b/.test(c.body) && "В ролике нет ни одного персонажа <Stickman> — у стиля главное — живые человечки (современный герой и предок).",
  (c) => {
    const bad = [...new Set([...c.body.matchAll(/<Stickman\b[^>]*?who="([^"]+)"/g)].map((m) => m[1]).filter((w) => !c.chars.has(w.toLowerCase())))];
    return bad.length && `Нет таких персонажей: ${bad.join(", ")}. Есть: ${[...c.chars].join(", ") || "(персонажей нет — загрузите в «Мои материалы»)"}.`;
  },
  // пузыри: реплика длиннее ~30 знаков не помещается в пузырь и не читается за секунду
  (c) => {
    const long = [...c.body.matchAll(/\btext:\s*"([^"]{33,})"/g)].map((m) => m[1]).filter((x) => /say=\{[\s\S]*$/.test(c.body.slice(0, c.body.indexOf(x))));
    return long.length && `Реплики в пузырях длинные: ${long.slice(0, 3).map((x) => `«${x.slice(0, 40)}»`).join(", ")} — в пузырь 1–5 слов (до 30 знаков), остальное говорит диктор.`;
  },
  (c) => {
    const st = nums(c.shots.map((sh) => /<Stickman\b/.test(sh) && !/(moves|walk|talk|fx|exit|pickup|putdown|toss|give|push|say)=\{/.test(sh) && !/enter="/.test(sh) && !ACTION_POSE.test(sh)));
    return st.length && `Сцены ${st.join(", ")}: персонаж только стоит — дай ему действие на слове (moves: поза/эмоция/взгляд, walk, talk, fx) или дело: ест, пьёт, собирает, копает (pose="eat" | "drink" | "pick" | "dig"), входит/уходит из кадра (enter, exit).`;
  },
  (c) => c.hardClips.length && `Нет клипартов: ${c.hardClips.join(", ")} — будет пустая рамка «?». Возьми из списка в инструкции, добавь fallback="встроенный_предмет" или пусть пользователь загрузит картинку с этим именем в «Мои материалы» (под стилями).`,
  (c) => c.toMake.length && `Ждут генерации во Flow (пока стоят запасные): ${c.toMake.join(", ")} — готовые промпты в блоке «Шоты для генерации» под видео. Загрузите картинки под этими именами в «Мои материалы» (под стилями) и соберите ещё раз.`,
  (c) => {
    const wet = nums(c.shots.map((sh) => /<(Rain|Snow)\b/.test(sh) && /<InkScene\b/.test(sh) && !/weather=/.test(sh)));
    return wet.length && `Сцены ${wet.join(", ")}: дождь/снег поверх солнечной сцены — вместо отдельного <Rain>/<Snow> поставь погоду фону: <InkScene … weather="rain" | "storm" | "snow" /> (тучи, без солнца).`;
  },
  // животные мельче ~0.2 высоты кадра с телефона не разглядеть
  (c) => {
    const tiny = [...c.body.matchAll(/<Clip\b[^>]*?name="(\w+)"[^>]*?size=\{H \* ([\d.]+)\}/g)].filter((m) => ANIMALS.includes(m[1]) && Number(m[2]) < 0.2).map((m) => `${m[1]} (${m[2]} H)`);
    return tiny.length && `Мелкие животные: ${[...new Set(tiny)].join(", ")} — с телефона не разглядеть. Одно животное — size не меньше H * 0.3, стадо — H * 0.22–0.26.`;
  },
  // кодовые декорации поверх нарисованного фона пользователя выглядят чужими
  (c) => {
    const decor = !c.ownBackgrounds ? [] : nums(c.shots.map((sh) => {
      const hasPaint = /<Backdrop\b/.test(sh) || [...sh.matchAll(/<InkScene\b[^>]*?kind="(\w+)"/g)].some((m) => PAINTED.has(m[1]) && !/drawn/.test(m[0]));
      return hasPaint && /<Clip\b[^>]*?name="(tree|bush|grass|rock|cloud|sun|moon|mountain)"/.test(sh);
    }));
    return decor.length && `Сцены ${decor.join(", ")}: на нарисованном фоне стоят кодовые декорации (tree, bush, grass, rock, cloud, sun…) — на картинке это уже есть, убери их; клипарты оставь только для предметов и животных из текста.`;
  },
  // белый лист: предметы — к центру, не у краёв
  (c) => {
    const edge = nums(c.shots.map((sh) => isWhite(sh) && [...sh.matchAll(/<(Clip|Chain)\b[^>]*?x=\{W \* ([\d.]+)\}/g)].map((m) => Number(m[2])).some((v) => v < 0.2 || v > 0.8)));
    return edge.length && `Сцены ${edge.join(", ")}: на белом листе предметы у самого края — ставь их ближе к центру: x от W * 0.22 до W * 0.78, y = H * 0.5.`;
  },
  // белый лист с одним предметом и больше ничем — кадр пустой, с телефона смотрится как заглушка
  (c) => {
    const lone = nums(c.shots.map((sh) => {
      if (!isWhite(sh)) return false;
      const items = [...sh.matchAll(/<Clip\b[^>]*?>/g)].map((m) => m[0]);
      if (items.length !== 1 || SCHEMES.test(sh) || /count=\{?\d/.test(items[0]) || /label="/.test(items[0])) return false;
      const sz = Number((items[0].match(/size=\{H \* ([\d.]+)\}/) || [])[1] || 0);
      return !(sz && sz >= 0.6);
    }));
    return lone.length && `Сцены ${lone.join(", ")}: белый лист с одним предметом и пустотой вокруг. Сделай предмет крупным (size H * 0.6–0.7) или собери композицию: предмет + надпись HandText (1–3 слова, 110–150 px) / персонаж рядом реагирует / 2–3 предмета в ряд.`;
  },
  // одни и те же значки-реакции надоедают
  (c) => {
    const marks = [...c.body.matchAll(/kind:\s*"(!|\?|\?!)"/g)].length;
    return marks > 3 && `Значки «!» / «?» стоят ${marks} раз — это приедается. Оставь 2–3 на самые сильные моменты, остальное покажи позой и эмоцией (scared, facepalm, shrug, cheer), эффектом (sweat, steam, idea) или резким наездом punch на слове.`;
  },
  // свои компоненты в сцене (рамки-плашки, подписи) не знают о персонажах и наезжают на них
  (c) => {
    const own = [...c.body.matchAll(/const (\w+)\s*:\s*React\.FC\b/g)].map((m) => m[1]).filter((n) => n !== "Scene");
    return own.length && `Свои компоненты в сцене: ${own.join(", ")} — они не обходят персонажей и не озвучены. Для надписи в рамке бери <Plate>, для текста — <HandText>, для числа — <Counter>.`;
  },
  // крюк: первые секунды решают, останется ли зритель — не начинать с пустого белого листа
  (c) => c.shots[0] && isWhite(c.shots[0]) && !/<Stickman\b/.test(c.shots[0]) &&
    "Первый кадр — белый лист без персонажа. Первые 2–3 с решают, останется ли зритель: начни со сцены (фон + герой + действие в первые полсекунды, punch на ударном слове), а число или предмет поставь поверх этой сцены или вторым кадром.",
  (c) => [...c.body.matchAll(/<Stickman\b[^>]*?pose="lie"[^>]*?>/g)].some((m) => /kind: "zzz"/.test(m[0])) && "Спящий лежит позой lie с «zzz» — ставь позу sleep (глаза закрыты сами).",
  (c) => {
    const bad = [...c.body.matchAll(/<InkScene\b[^>]*?kind="([^"]+)"/g)].map((m) => m[1]).filter((k) => !SCENE_KINDS.includes(k));
    return bad.length && `Нет таких фонов InkScene: ${bad.join(", ")}. Есть: ${SCENE_KINDS.join(", ")}.`;
  },
];

export function lintStickman(code, paragraphs) {
  const c = sceneFacts(code, paragraphs);
  return RULES.map((rule) => rule(c)).filter((w) => typeof w === "string" && w);
}
