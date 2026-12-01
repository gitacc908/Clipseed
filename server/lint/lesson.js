// Стиль «Урок» (lesson, src/lesson): проверка кода сцены и текста от ИИ регулярками — набор, метки языка, время на словах.
import { stripComments } from "../util.js";
import { LANG_MARK } from "../bilingual.js";

const ARABIC = /[؀-ۿ]/, HARAKAT = /[ً-ْ]/;
const FOREIGN_SCRIPT = /[؀-ۿ֐-׿一-鿿぀-ヿ가-힯]/;
// языки на латинице и на кириллице: у них слово без метки видно только по смене алфавита (объяснение на кириллице — французское слово на латинице)
const LATIN_LANGS = new Set(["en", "fr", "es", "de", "it", "pt", "tr", "pl", "nl", "uz", "az", "id", "vi", "cs", "ro", "sv", "fi", "hu"]);
const CYRILLIC_LANGS = new Set(["ru", "uk", "kk", "be", "bg", "sr", "ky", "mn"]);
const LATIN = /\p{Script=Latin}/u, CYRILLIC = /\p{Script=Cyrillic}/u;
const scriptOf = (lang) => (LATIN_LANGS.has(lang) ? "latin" : CYRILLIC_LANGS.has(lang) ? "cyrillic" : "");
/** Слова алфавита изучаемого языка вне меток, если объяснение написано другим алфавитом (кириллица ↔ латиница). Аббревиатуры (TV, DNA) и одиночные буквы не в счёт. */
function strayAlphabet(outside, target) {
  const ts = scriptOf(String(target).slice(0, 2));
  if (!ts) return [];
  const re = ts === "latin" ? LATIN : CYRILLIC, other = ts === "latin" ? CYRILLIC : LATIN;
  const count = (r) => [...outside].filter((c) => r.test(c)).length;
  if (count(other) <= count(re)) return []; // объяснение тем же алфавитом — по буквам не отличить
  return [...new Set(outside.split(/[\s,.;:!?«»"()—–]+/).map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")).filter((w) => w.length >= 2 && re.test(w) && !(w === w.toUpperCase() && w.length <= 4)))];
}

/** Замечания к уроку: code — Scene.tsx, paragraphs — число абзацев, text — текст озвучки (с метками {xx: …}), target — код изучаемого языка. */
export function lintLesson(code, paragraphs, text = "", target = "") {
  const warn = [];
  const body = stripComments(code);
  if (!/РАСКАДРОВКА/i.test(code)) warn.push("Нет комментария-раскадровки в начале кода (абзац → какие плашки и карточки → на каком слове).");
  if (!/from\s+["']\.\.\/src\/lesson["']/.test(body)) warn.push('Импортируй набор стиля: import { … } from "../src/lesson" — у «Урока» свой набор, не src/kit.');
  if (/<(Stage|Shot|StockStage|FlatStage)\b/.test(body)) warn.push("<Stage>, <Shot>, <StockStage>, <FlatStage> — из других стилей: в «Уроке» сцена — <LessonStage segments={segments}>.");
  if (!/<LessonStage\b/.test(body)) warn.push("Нет <LessonStage segments={segments}> — вся сцена урока внутри него.");
  else if (!/<LessonStage\b[^>]*\bsegments=/.test(body)) warn.push("<LessonStage> без segments={segments} — не будет субтитров.");
  if (!/\bcue\(/.test(body)) warn.push('Нет ни одного cue(s, "слово") — плашки стоят «на глаз», а не на словах диктора.');
  if (/<Audio\b/.test(body)) warn.push("<Audio> не нужен — голоса и музыку добавляет студия.");

  // текст: метки языка
  const t = String(text);
  const marks = [...t.matchAll(new RegExp(LANG_MARK.source, "g"))];
  if (t.trim() && !marks.length)
    warn.push("В тексте нет ни одной метки {код: …} — слова изучаемого языка прочитает диктор с акцентом, голос носителя не прозвучит. Помечай их: {ar: كِتَابٌ} — книга.");
  const codes = [...new Set(marks.map((m) => m[1]))];
  if (target && codes.some((c) => c.slice(0, 2) !== target.slice(0, 2)))
    warn.push(`В метках языки ${codes.join(", ")}, а изучаемый — ${target}: голос носителя один — помечай только ${target}.`);
  // вне меток — письменность изучаемого языка (вязь, иероглифы) прочитает диктор
  const outside = t.replace(new RegExp(LANG_MARK.source, "g"), " ");
  const stray = [...new Set([...outside.split(/\s+/).filter((w) => FOREIGN_SCRIPT.test(w)), ...strayAlphabet(outside, target)])];
  if (stray.length) warn.push(`Слова ${stray.slice(0, 5).map((w) => `«${w}»`).join(", ")} написаны не в метке — их прочитает диктор. Оберни в {${target || "код"}: …}.`);
  const bare = marks.filter((m) => ARABIC.test(m[2]) && !HARAKAT.test(m[2])).map((m) => m[2]);
  if (bare.length) warn.push(`Арабский без огласовок: ${bare.slice(0, 4).map((w) => `«${w}»`).join(", ")} — ставь харакаты (كِتَابٌ, а не كتاب): по ним носитель читает правильно.`);
  const long = marks.filter((m) => m[2].trim().split(/\s+/).length > 9 || m[2].length > 60).map((m) => m[2]);
  if (long.length) warn.push(`Слишком длинные вставки: ${long.slice(0, 3).map((w) => `«${w.slice(0, 30)}…»`).join(", ")} — дроби на фразы по 1–7 слов с пояснениями между ними.`);
  if (marks.some((m) => /[А-Яа-яЁё]/.test(m[2])) && scriptOf(String(target).slice(0, 2)) !== "cyrillic") warn.push("Внутри метки {…} — русские буквы (перевод?). В метке — только изучаемый язык, перевод — после неё словами диктора.");

  // код: время на глаз
  if (/\bs\d+\.start\s*\+\s*\d/.test(body)) warn.push('Время «на глаз» (s1.start + 2.4) — ставь на слова: cue(s1, "слово").');
  if (paragraphs && (body.match(/<(Chip|Sentence|WordCard|BigWord|Avatar|Table|Tree|Passport|Note|Homework)\b/g) || []).length < paragraphs)
    warn.push(`Картинок меньше, чем абзацев (${paragraphs}) — на каждый абзац хотя бы одна плашка, карточка или схема.`);
  return warn;
}
