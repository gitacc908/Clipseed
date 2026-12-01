// «Стоки»: проверка кадров фоновым Claude. Превью кандидатов → листы (по 4 плана, до 6 кандидатов) в папке снимков →
// Claude (Sonnet) смотрит листы и по фразе диктора ранжирует подходящие кандидаты каждого плана. Без входа в Claude
// или при ошибке — null: подбор идёт по порядку поиска, как раньше.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { ROOT, PYTHON, SHOTS, mk } from "./config.js";
import { askClaude } from "./claude.js";
import { politeFetch, frameThumb, candAt } from "./stock.js";
import { placeNames } from "./place.js";

const THUMBS = mk(".cache", "stock", "thumbs");
const ROWS = 4, COLS = 6, SHEETS_PER_ASK = 8; // 8 листов = 32 плана на один запрос к Claude
// срок одного запроса проверки: обычно 1–2 мин; дольше — Claude завис или упёрся в лимит, а рендер ждёт подбор (его таймаут — 30 мин)
export const CHECK_TIMEOUT_MS = 5 * 60000;
export const STOCK_RANK_VERSION = "2026-11-05-phrase-first-v4"; // меняется вместе с правилами проверки/промптом

/** Ответ ask или ошибка через ms: зависший вызов отменяется (task.cancelled), рендер не ждёт его до своего таймаута. */
const withTimeout = (ask, ms) => {
  const task = { cancelled: false, child: null };
  let timer;
  const stop = new Promise((_, rej) => { timer = setTimeout(() => { task.cancelled = true; rej(new Error(`Claude не ответил за ${Math.round(ms / 1000)} с`)); }, ms); });
  return Promise.race([ask(task), stop]).finally(() => clearTimeout(timer));
};

async function thumb(c) {
  const f = path.join(THUMBS, c.id.replace(/[^\w-]/g, "_") + ".jpg");
  if (fs.existsSync(f)) return f;
  if (c.local) return (await frameThumb(c.url, c.kind === "video", f)) ? f : "";
  if (!c.thumb) return "";
  try {
    const r = await politeFetch(c.thumb);
    if (!r.ok) return "";
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    return f;
  } catch { return ""; }
}

const runPy = (job) => new Promise((res, rej) => {
  const jf = job.out + ".json";
  fs.writeFileSync(jf, JSON.stringify(job));
  const p = spawn(PYTHON, [path.join(ROOT, "scripts", "stock_sheet.py"), jf], { windowsHide: true });
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  p.on("error", rej);
  p.on("close", (code) => { fs.rmSync(jf, { force: true }); code === 0 ? res() : rej(new Error("лист превью: " + err.slice(-300))); });
});

/**
 * rows: [{ q, text, cands: [кандидат…] }] → для каждой строки { pick: номера подходящих по убыванию (0-based), q?: новый запрос,
 * если не подошёл ни один } или null; всё целиком null — проверить не удалось (нет входа, лимит, не ответил за timeoutMs).
 * ask — вызов модели (тесты подменяют), timeoutMs — срок на один запрос.
 */
export async function rankWithClaude(rows, log = console.log, { ask = askClaude, timeoutMs = CHECK_TIMEOUT_MS, subject = "", place = "" } = {}) {
  if (!rows.length) return [];
  const names = placeNames(place);
  const dir = path.join(SHOTS, "stock-check"); // папка снимков: фоновому Claude открыт Read только в ней
  fs.mkdirSync(dir, { recursive: true });
  const key = crypto.createHash("sha1").update(JSON.stringify(rows.map((r) => [r.q, r.cands.map((c) => c.id)]))).digest("hex").slice(0, 10);
  const out = [];
  for (let g = 0; g < rows.length; g += ROWS * SHEETS_PER_ASK) {
    const part = rows.slice(g, g + ROWS * SHEETS_PER_ASK);
    const sheets = [];
    for (let s = 0; s < part.length; s += ROWS) {
      const chunk = part.slice(s, s + ROWS);
      const file = path.join(dir, `${key}-${g + s}.jpg`);
      if (!fs.existsSync(file)) {
        const thumbs = await Promise.all(chunk.map((r) => Promise.all(r.cands.slice(0, COLS).map(thumb))));
        await runPy({ out: file, rows: thumbs.map((t) => ({ thumbs: t })) });
      }
      sheets.push({ file, chunk, from: g + s });
    }
    const lines = sheets.flatMap((sh, si) => sh.chunk.map((r, ri) =>
      `Лист ${si + 1}, строка ${String.fromCharCode(65 + ri)} — план ${sh.from + ri + 1}: ` +
      (r.bg ? `ФОН под вклейку — нужно само место «${r.q}»: ясное, светлое, БЕЗ людей и животных${subject ? ` и без «${subject}» (его студия вклеит сама)` : ""}, со свободным местом в середине и внизу; диктор говорит «${(r.text || "").slice(0, 160)}»`
        : `диктор говорит «${(r.text || "").slice(0, 220)}»; искали: "${r.q}"`) + `; кандидатов: ${Math.min(COLS, r.cands.length)}` +
      (r.cands.some((c) => c.tags || c.title) ? `; описание: ${r.cands.slice(0, COLS).map((c, i) => `${i + 1}) ${c.tags ? c.tags.split(",").slice(0, 5).join(",") : (c.title || "").replace(/^File:|.w+$/g, "").slice(0, 60)}`).join(" | ")}` : "") +
      (names.length && !r.bg ? `; место ролика в описании у: ${r.cands.slice(0, COLS).map((c, i) => (candAt(c, names) ? i + 1 : 0)).filter(Boolean).join(", ") || "ни у одного"}` : "")));
    const prompt = "# ЗАДАНИЕ ОТ СТУДИИ\n\nТы — монтажёр документального ролика. Студия нашла в стоках кандидатов-кадры для каждого плана. " +
      "Открой листы (Read) и для каждого плана выбери кадры, которые ПОКАЗЫВАЮТ то, о чём говорит диктор (место, предмет, событие, эпоха). " +
      "Не подходят: другое место или страна, когда диктор называет конкретное (Венеция ≠ любой город), современный кадр, когда речь о прошлом " +
      "(для архива), постановочные и случайные кадры не по смыслу, текст и логотипы на весь кадр, тёмные и почти пустые кадры, абстракции, помехи и размытое — где зритель не поймёт, что изображено (кадр должен быть ясным и читаться с телефона). Лучше честное «ни один» — студия поищет иначе." +
      // «Юмор-шортс»: ролик держится вокруг одного предмета (как губка у образца) — кадры с ним вперёд
      // место ролика: вода, город, улица, погода, природа — оттуда, а не «похоже по смыслу» из другой страны
      (names.length ? ` Весь ролик — о «${place}» (место или герой с именем). Герой с именем — только он сам: другая собака той же темы, другой человек не подходят. Где план показывает место (город, реку, море, залив, улицы, здания, погоду, природу), подходит только кадр ОТТУДА: узнаваемый или с этим местом в описании (студия отметила номера). Океан, тропические острова, горы, чужой город и одноимённые места в других странах вместо этого места — не подходят, даже если похожи по настроению. Предметы и детали крупно (документы, деньги, руки, приборы) могут быть откуда угодно.` : "") +
      // 2026-11-05: раньше «кадр с предметом, но не по фразе, лучше случайного» — и в шортсе про корабль корабль стоял
      // даже на фразах про повара и про руку, которая хватает со дна (жалоба коллеги): теперь главное — фраза
      (subject ? ` Это короткий ролик вокруг одного предмета — «${subject}». Главное — кадр про то, о чём ИМЕННО ЭТА фраза диктора: если она о другом (человек, профессия, животное, действие, другой предмет или место) — нужен кадр про это, а «${subject}» здесь НЕ подходит. Кадры, где «${subject}» виден крупно, ставь первыми только среди тех, что подходят к фразе (на планах-ФОНАХ предмета быть не должно).` : "") + "\n\n" +
      `Листы:\n${sheets.map((s, i) => `${i + 1}. ${s.file}`).join("\n")}\n\nНа листе строки A, B, C, D — планы, в строке кандидаты с номерами 1–${COLS} в углу.\n\n` +
      lines.join("\n") + "\n\nОтвет — только JSON без пояснений: {\"1\": [3, 1], \"2\": {\"q\": \"flooded square venice\"}, \"3\": {\"q\": \"hand reaching underwater\", \"cut\": \"hand\", \"bg\": \"dark underwater\"}, …} — для каждого плана " +
      "(номер плана) номера подходящих кандидатов от лучшего; если не подходит ни один — объект с новым поисковым запросом q по-английски " +
      "и, если готовый кадр такой фразы в стоках вряд ли есть (рука хватает в темноте, повар на тонущем корабле), — как собрать его коллажем: " +
      "cut — что вырезать и поставить поверх (1–2 слова: hand, cook, skeleton), bg — фон-место под вырезку (2–4 слова: dark underwater, ship at sea); " +
      "(2–5 слов: что именно снять, чтобы показать фразу; для стоков — без дат и имён людей, но" +
      (names.length ? ` с названием места, если план про место («${names[0].name} embankment storm», а не «stormy sea»)` : " с названием места, если диктор его называет") + "; для архива — место и год).";
    try {
      // лимит исчерпан — не ждём его сброса (askClaude ждал бы часами), идём без проверки
      const r = await withTimeout((task) => ask(prompt, task, () => {}, { only: ["sonnet"], needsClaude: true, timeoutMs, noWait: true }), timeoutMs + Math.min(15000, timeoutMs));
      const m = r.text.match(/\{[\s\S]*\}/);
      const j = m ? JSON.parse(m[0]) : {};
      part.forEach((row, i) => {
        const v = j[String(g + i + 1)];
        const max = Math.min(COLS, row.cands.length);
        const nums = (a) => (Array.isArray(a) ? a.map((n) => Number(n) - 1).filter((n) => n >= 0 && n < max) : []);
        if (Array.isArray(v)) out.push({ pick: nums(v) });
        else if (v && typeof v === "object") out.push({ pick: nums(v.pick), q: String(v.q ?? "").slice(0, 80),
          ...(v.cut ? { cut: String(v.cut).slice(0, 30), bg: String(v.bg ?? "").slice(0, 60) } : {}) });
        else out.push(null);
      });
      log(`🎞 Проверка кадров Claude: планы ${g + 1}–${g + part.length}, без подходящих — ${out.slice(g).filter((x) => x && !x.pick.length).length}${r.cost != null ? ` ($${r.cost.toFixed(2)})` : ""}`);
    } catch (e) {
      log("⚠ Проверка кадров не удалась — беру кадры по порядку поиска: " + e.message.slice(0, 200));
      return null;
    }
  }
  return out;
}

/** Все вырезки по запросу негодны (сток отдаёт не то: «cook» — еда) — Claude подсказывает запрос, по которому предмет
 *  или человек найдётся целиком на простом фоне. → строка или "" (нет входа, лимит, не ответил). */
export async function suggestCutoutQuery(q, { ask = askClaude, timeoutMs = CHECK_TIMEOUT_MS } = {}) {
  const prompt = "# ЗАДАНИЕ ОТ СТУДИИ\n\nДля коллажа нужна вырезка «" + q + "» (предмет или человек целиком, фон убирает нейросеть). " +
    "Поиск фото в стоках (Pixabay, Pexels, Wikimedia) по этому запросу дал только негодное: не тот предмет, обрезанные или сложные фото. " +
    "Предложи один запрос по-английски, 2–4 слова, по которому найдётся именно это целиком на простом фоне (для людей и профессий — человек: «cook» → «chef man white uniform»). " +
    "Ответ — только JSON: {\"q\": \"…\"}.";
  try {
    const r = await withTimeout((task) => ask(prompt, task, () => {}, { only: ["sonnet"], needsClaude: true, timeoutMs, noWait: true }), timeoutMs + Math.min(15000, timeoutMs));
    const m = r.text.match(/\{[\s\S]*\}/);
    return String((m ? JSON.parse(m[0]).q : "") ?? "").trim().slice(0, 60);
  } catch { return ""; }
}

/**
 * «Юмор-шортс»: вырезки предмета q глазами Claude — лист (scripts/cutout_sheet.py) → какие годятся для коллажа.
 * files — вырезки (webp с прозрачностью) → [true/false по каждой] или null (нет входа, лимит, не ответил).
 */
export async function judgeCutouts(q, files, log = console.log, { ask = askClaude, timeoutMs = CHECK_TIMEOUT_MS } = {}) {
  if (!files.length) return [];
  const dir = path.join(SHOTS, "stock-check");
  fs.mkdirSync(dir, { recursive: true });
  const sheet = path.join(dir, `cut-${crypto.createHash("sha1").update(q + files.join("|")).digest("hex").slice(0, 10)}.jpg`);
  try {
    await new Promise((res, rej) => {
      const p = spawn(PYTHON, [path.join(ROOT, "scripts", "cutout_sheet.py"), sheet, ...files], { windowsHide: true });
      let err = "";
      p.stderr.on("data", (d) => (err += d));
      p.on("error", rej);
      p.on("close", (code) => (code === 0 ? res() : rej(new Error("лист вырезок: " + err.slice(-300)))));
    });
    const prompt = "# ЗАДАНИЕ ОТ СТУДИИ\n\nТы — монтажёр мем-коллажа для шортса: вырезанные из фото предметы вклеиваются в фото места " +
      `(кот — в комнату, панда — в бамбуковый лес). Студия вырезала «${q}» из стоковых фото (фон убирала нейросеть). Открой лист (Read): ${sheet}\n` +
      `На листе ${files.length} вырезок на сером, номер — в красном углу.\n\n` +
      `Годится: это действительно «${q}» (настоящее фото, не игрушка, не статуя, не рисунок), предмет ЦЕЛИКОМ — у зверя видны тело, ` +
      "все лапы, уши, хвост; контур ровный и аккуратный, как вырезка ножницами. Не годится: только голова, морда или погрудный портрет, " +
      "срезанные лапы, уши, хвост или низ (прямой срез — предмет был обрезан краем фото), рваный, бахромчатый или «обкусанный» контур, " +
      "нитки и хвосты фона, куски фона, цветная кайма вокруг, лишние предметы или люди рядом, непонятно что изображено. " +
      "Длинный предмет от края до края (стебель бамбука, палка, шест) может быть ровно срезан на концах — это годится. " +
      "Сомневаешься — не годится: студия возьмёт другое фото.\n" +
      "Исключение — ЧЕЛОВЕК (профессия, герой): снятый по пояс или по грудь, с ровным горизонтальным срезом снизу и аккуратным контуром — " +
      "годится как «half» (студия поставит его к нижнему краю кадра, срез уйдёт за край): номера таких — в \"half\".\n\n" +
      "Ответ — только JSON без пояснений: {\"ok\": [номера годных целиком], \"half\": [номера людей по пояс]}, например {\"ok\": [2, 4]}, {\"ok\": [], \"half\": [1]} или {\"ok\": []}. " +
      `Если не годится ни одна, добавь q — запрос по-английски (2–4 слова), по которому в стоках найдётся «${q}» целиком на простом фоне ` +
      "(для людей и профессий — человек: «cook» → «chef man white uniform»): {\"ok\": [], \"q\": \"chef man white uniform\"}.";
    const r = await withTimeout((task) => ask(prompt, task, () => {}, { only: ["sonnet"], needsClaude: true, timeoutMs, noWait: true }), timeoutMs + Math.min(15000, timeoutMs));
    const m = r.text.match(/\{[\s\S]*\}/);
    const j = m ? JSON.parse(m[0]) : {};
    const ok = new Set((j.ok ?? []).map(Number)), half = new Set((j.half ?? []).map(Number));
    const out = files.map((_, i) => (ok.has(i + 1) ? true : half.has(i + 1) ? "half" : false)); // "half" — человек по пояс
    if (!ok.size && !half.size && typeof j.q === "string" && j.q.trim()) out.q = j.q.trim().slice(0, 60); // подсказка: запрос лучше
    log(`✂ Проверка вырезок «${q}» Claude: годных ${out.filter(Boolean).length} из ${files.length}${r.cost != null ? ` ($${r.cost.toFixed(2)})` : ""}`);
    return out;
  } catch (e) {
    log(`⚠ Проверка вырезок «${q}» не удалась — беру без проверки: ` + e.message.slice(0, 200));
    return null;
  } finally {
    fs.rmSync(sheet, { force: true });
  }
}
