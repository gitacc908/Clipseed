// «Юмор-шортс»: вырезки предметов для мем-коллажа (кот в комнате, панда в бамбуковом лесу, Смерть с косой рядом с котом).
// Кандидаты — Pixabay: PNG с прозрачным фоном → фото «isolated» (предмет снят целиком) → Викисклад (свободные лицензии, отбор по
// названию файла; там много целых зверей) → обычные фото Pixabay (без сгенерированных ИИ);
// фон убирает scripts/cutout.py (rembg isnet-general-use). n — какая по счёту удачная вырезка (разные фото одного предмета).
// Статуэтки, игрушки, маски и рисунки отсеиваются по тегам; рамки, заливку и предмет, обрезанный краем фото (срезаны уши, лапы),
// отбрасывает cutout.py; фото не про q не берутся вовсе (ботинки вместо детёныша панды хуже пустого места),
// а на n-ю вырезку без фото студия повторяет предыдущую отражённой (again). Каждую новую вырезку смотрит Claude (Sonnet,
// листом по 4: рваный контур, обрубок, куски фона — мимо), вердикты — в verdicts-<VER>.json; без Claude — как раньше, без проверки.
// Кэш: .cache/stock/cutouts (вырезка + описание; «не нашлось» — сутки).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { ROOT, PYTHON, mk } from "./config.js";
import { politeFetch, stockKeys, commons } from "./stock.js";
import { judgeCutouts, suggestCutoutQuery } from "./stockcheck.js";

export const CUTOUTS = mk(".cache", "stock", "cutouts");
const VER = "c8"; // поменял scripts/cutout.py — подними
const DAY = 24 * 3600 * 1000;
const MAX_TRIES = 24; // попыток на предмет (обрезанные краем отсеиваются до Claude; пачки по 4 годных — лист Claude)
const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

const pixabayHits = async (key, q, extra) => {
  const r = await politeFetch(`https://pixabay.com/api/?key=${key}&q=${encodeURIComponent(q.slice(0, 100))}&image_type=photo&per_page=40&safesearch=true${extra}`);
  if (!r.ok) return [];
  return ((await r.json()).hits ?? []).filter((h) => !h.isAiGenerated && h.largeImageURL);
};

const words = (q) => q.toLowerCase().split(/\s+/).filter((w) => w.length >= 3).map((w) => w.replace(/s$/, ""));
/** Общие первые теги Pixabay («animal, panda, …») — главное тогда во втором. */
const GENERIC = new Set(["animal", "nature", "mammal", "wildlife", "wild", "pet", "bird", "insect", "zoo", "cute", "food", "plant", "object",
  "isolated", "background", "white", "png", "close-up", "closeup", "portrait"]);
/** Фото про q: главное слово запроса — первый тег, или второй после общего («animal») или другого слова запроса («hospital, bed»);
 *  и хотя бы половина слов — в первых 5 (Pixabay ставит главное первым): «panda» ≠ «statue, animal, sculpture, panda»,
 *  «grim reaper» ≠ «dancer, ballerina, grim reaper» и ≠ «cigarette, reaper», «green bamboo stalks» ≠ «bamboo scoop, scoop». */
export const relevant = (q, tags) => {
  const t = String(tags ?? "").toLowerCase().split(",").map((x) => x.trim());
  const ws = words(q);
  if (!ws.length) return true;
  const full = ws.join(" "), top5 = t.slice(0, 5).join(" ");
  // главное — последнее слово (у трёх слов и предпоследнее: «green bamboo stalks»); «baby panda» ≠ «baby shoes»;
  // тег — само слово, начинается с него («panda bear») или весь запрос; «red panda» — другой зверь, не «panda»
  const main = ws.length >= 3 ? ws.slice(-2) : ws.slice(-1);
  const is = (tag, list) => list.some((w) => tag.replace(/s$/, "") === w || tag.startsWith(w + " "));
  const hit = (tag = "") => is(tag, main) || (ws.length > 1 && tag.includes(full));
  const first = hit(t[0]) || (hit(t[1]) && (GENERIC.has(t[0].replace(/s$/, "")) || is(t[0], ws)));
  return first && ws.filter((w) => top5.includes(w)).length * 2 >= ws.length;
};
/** Не живой предмет, а его изображение: статуэтка, игрушка, маска, рисунок (если сам запрос не про это — «toy car»). */
const FAKE = ["statue", "sculpture", "figurine", "figure", "toy", "doll", "plush", "teddy", "mascot", "mask", "costume", "deco",
  "decoration", "ornament", "souvenir", "carving", "ceramic", "porcelain", "plaster", "unpainted", "resin", "cartoon", "illustration", "drawing", "comic", "painting", "lego"];
export const fake = (q, tags) => {
  const t = String(tags ?? "").toLowerCase().split(/\s*,\s*|\s+/).map((w) => w.replace(/s$/, ""));
  const ws = words(q);
  return FAKE.some((f) => t.includes(f) && !ws.includes(f));
};
/** Кандидаты про q по порядку: с прозрачным фоном, обычные, «isolated»; без повторов, статуэток и рисунков. */
export async function cutoutCandidates(q) {
  const key = stockKeys().pixabay;
  const none = Promise.resolve([]);
  const [tr, iso, plain, cm] = await Promise.all([key ? pixabayHits(key, q, "&colors=transparent") : none, key ? pixabayHits(key, q + " isolated", "") : none,
    key ? pixabayHits(key, q, "") : none, commons(q).catch(() => [])]);
  const seen = new Set(), fresh = (id) => !seen.has(id) && seen.add(id);
  const px = (hits) => hits.filter((h) => fresh(h.id) && relevant(q, h.tags) && !fake(q, h.tags))
    .map((h) => ({ id: h.id, url: h.largeImageURL, src: "Pixabay", author: h.user ?? "", license: "Pixabay Content License", page: h.pageURL }));
  // Викисклад: тегов нет — главное слово запроса в названии файла («Giant Panda Tai Shan.JPG»), статуэтки и рисунки мимо
  const ws = words(q), main = ws[ws.length - 1] ?? "";
  const wiki = cm.filter((c) => {
    const t = c.title.toLowerCase().replace(/^file:/, "").replace(/\.[a-z]+$/, "").replace(/[_\-.,()]+/g, " ");
    return fresh(c.id) && main && t.includes(main) && !fake(q, t.split(" ").join(","));
  }).map((c) => ({ id: c.id, url: c.url, src: c.src, author: c.author, license: c.license, page: c.page }));
  return [...px(tr), ...px(iso), ...wiki, ...px(plain)];
}

const runCut = (src, out) => new Promise((resolve) => {
  const p = spawn(PYTHON, [path.join(ROOT, "scripts", "cutout.py"), src, out], { cwd: ROOT, windowsHide: true });
  let so = "", err = "";
  p.stdout.on("data", (d) => (so += d));
  p.stderr.on("data", (d) => (err += d));
  p.on("error", (e) => resolve({ ok: false, err: e.message }));
  p.on("close", (code) => {
    let j = {};
    try { j = JSON.parse(so.trim().split(/\r?\n/).pop() || "{}"); } catch { /* не JSON */ }
    resolve({ ok: code === 0 && fs.existsSync(out), ...j, err: j.why || (code === 3 ? "фон не убрался" : err.slice(-200)) });
  });
});

const inflight = new Map();
// запрос → лучший запрос от Claude, когда все вырезки по нему негодны (в памяти процесса)
const altQueries = new Map();
const fold = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
/**
 * Вырезка предмета q (по-английски, «panda», «grim reaper»), n-я удачная из кандидатов.
 * → { file, w, h, src, author, license, page, q, again? } (file — в CUTOUTS) или null; again — n-й не нашлось, это предыдущая.
 * candidates — список кандидатов, cut — вырезка (src, out) → { ok, w, h, err }, judge — проверка (q, файлы) → [true/false] | null
 * (тесты подменяют все три).
 */
export async function findCutout(q, n = 0, opts = {}) {
  q = String(q).trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);
  n = Math.max(0, Math.min(5, Math.floor(Number(n) || 0)));
  const m = await findOne(q, n, opts);
  if (m) return m;
  const prev = n ? await findCutout(q, n - 1, opts) : null;
  if (prev) return { ...prev, again: true };
  // «baby panda» не нашлось вовсе — без первого слова («panda»): маленькая панда в коллаже и так читается детёнышем;
  // со сдвигом n + 1 — «детёныш» не копия «мамы» (q="panda" n=0) рядом. Три слова — до двух («green bamboo stalks» →
  // «bamboo stalks»), одно слово от трёх не остаётся («stalks» — неизвестно что)
  // «cook» по стокам — готовка и еда, а не человек: Claude бракует всё (2026-11-05: повар Окенэ так и не нашёлся).
  // Запрос лучше подсказывает Claude — глядя на забракованные вырезки, а если все фото уже были забракованы раньше
  // (их он снова не смотрит) — текстом. Один раз на запрос (alt — сам уже подсказка).
  if (!opts.alt) {
    let alt = altQueries.get(q);
    if (!alt && opts.suggest !== false && (opts.suggestQuery || !opts.judge)) { // тесты с подставным judge — без настоящего Claude
      alt = await (opts.suggestQuery ?? suggestCutoutQuery)(q);
      if (alt) altQueries.set(q, alt);
    }
    if (alt && fold(alt) !== q) {
      opts.log?.(`✂ «${q}»: пробую запрос Claude «${alt}»`);
      const m3 = await findCutout(alt, n, { ...opts, alt: true, shortened: true });
      if (m3) return m3;
    }
  }
  const ws = q.split(" ");
  if (ws.length < 2 || opts.shortened) return null;
  const rest = ws.slice(1).join(" ");
  opts.log?.(`✂ «${q}»: годных вырезок нет — беру «${rest}»`);
  return findCutout(rest, n + 1, { ...opts, shortened: ws.length === 2 });
}

// вердикты Claude по вырезкам: «q|id фото» → годится / нет (общие для всех n; нет записи — ещё не смотрел)
// -h1: с 2026-11-05 люди по пояс годятся («half») — прежние «не годится» по ним пересматриваются
const VERDICTS = path.join(CUTOUTS, `verdicts-${VER}-h1.json`);
const readVerdicts = () => { try { return JSON.parse(fs.readFileSync(VERDICTS, "utf8")); } catch { return {}; } };
const addVerdicts = (add) => fs.writeFileSync(VERDICTS, JSON.stringify({ ...readVerdicts(), ...add }));
// один предмет — по очереди: n = 0, 1, 2 делят вердикты, Claude не смотрит одно фото дважды
const chains = new Map();
const serial = (q, fn) => {
  const p = (chains.get(q) ?? Promise.resolve()).then(fn);
  chains.set(q, p.catch(() => {}));
  return p;
};

function findOne(q, n, { candidates = cutoutCandidates, cut = runCut, judge = judgeCutouts, log = () => {} }) {
  const key = sha([q, n, VER].join("|")), meta = path.join(CUTOUTS, key + ".json");
  const cached = () => {
    try {
      const m = JSON.parse(fs.readFileSync(meta, "utf8"));
      if (!m.file && m.alt) altQueries.set(q, m.alt);
      if (m.file ? fs.existsSync(path.join(CUTOUTS, m.file)) : Date.now() - fs.statSync(meta).mtimeMs < DAY) return { m: m.file ? m : null };
    } catch { /* нет в кэше */ }
    return null;
  };
  const hit = cached();
  if (hit) return Promise.resolve(hit.m);
  if (!inflight.has(key)) inflight.set(key, serial(q, async () => {
    const again = cached(); // пока ждали очереди, мог найти другой рендер
    if (again) return again.m;
    const list = await candidates(q);
    const file = `${key}.webp`, out = path.join(CUTOUTS, file);
    const v = readVerdicts(), vk = (c) => `${q}|${c.id}`;
    const ready = []; // годные вырезки по порядку кандидатов: { c, r, tmp }
    let unchecked = false, tries = 0, i = 0;
    while (i < list.length && tries < MAX_TRIES + n && ready.length <= n) {
      // пачка до 4 вырезок → Claude смотрит новые одним листом
      const batch = [];
      while (i < list.length && batch.length < 4 && tries < MAX_TRIES + n) {
        const c = list[i++];
        if (v[vk(c)] === false) continue; // Claude уже забраковал
        tries++;
        const ext = /\.png($|\?)/i.test(c.url) ? ".png" : ".jpg";
        const src = path.join(CUTOUTS, `src-${c.id}${ext}`), tmp = path.join(CUTOUTS, `${key}-t${i}.webp`);
        try {
          if (!fs.existsSync(src)) {
            const r = await politeFetch(c.url);
            if (!r.ok) continue;
            fs.writeFileSync(src, Buffer.from(await r.arrayBuffer()));
          }
        } catch { continue; }
        const r = await cut(src, tmp);
        if (!r.ok) {
          log(`✂ «${q}»: кадр ${c.id} не подошёл (${r.err || "ошибка"})`);
          if (r.err && !/ошибка|error/i.test(r.err)) addVerdicts({ [vk(c)]: (v[vk(c)] = false) }); // брак вырезки — навсегда, не режем снова
          continue;
        }
        batch.push({ c, r, tmp });
      }
      const fresh = batch.filter((b) => v[vk(b.c)] === undefined);
      if (fresh.length) {
        const res = await judge(q, fresh.map((b) => b.tmp), log);
        if (res?.q) altQueries.set(q, res.q); // все негодны — Claude подсказал запрос лучше («cook» → «chef man white uniform»)
        if (res) {
          const add = {};
          fresh.forEach((b, k) => (add[vk(b.c)] = v[vk(b.c)] = res[k] === "half" ? "half" : !!res[k])); // «half» — человек по пояс
          addVerdicts(add);
        } else unchecked = true; // нет Claude — берём без проверки и не запоминаем выбор
      }
      for (const b of batch) {
        if (v[vk(b.c)] === false) {
          log(`✂ «${q}»: кадр ${b.c.id} — Claude: вырезка не годится`);
          fs.rmSync(b.tmp, { force: true });
        } else ready.push(b);
      }
    }
    // целые фигуры — вперёд, по пояс («half») — после: их студия ставит к нижнему краю кадра
    ready.sort((a, b) => (v[vk(a.c)] === "half") - (v[vk(b.c)] === "half"));
    const choice = ready[n];
    ready.forEach((b) => b !== choice && fs.rmSync(b.tmp, { force: true }));
    if (!choice) {
      if (!unchecked) fs.writeFileSync(meta, JSON.stringify({ file: null, q, ...(altQueries.get(q) ? { alt: altQueries.get(q) } : {}) }));
      return null;
    }
    fs.renameSync(choice.tmp, out);
    const m = { file, w: choice.r.w, h: choice.r.h, ...(v[vk(choice.c)] === "half" ? { half: true } : {}), src: choice.c.src, author: choice.c.author, license: choice.c.license, page: choice.c.page, q };
    if (!unchecked) fs.writeFileSync(meta, JSON.stringify(m));
    return m;
  }).finally(() => inflight.delete(key)));
  return inflight.get(key);
}
