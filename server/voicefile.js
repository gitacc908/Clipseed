// Своя озвучка (платный сервис): mp3 всего ролика + тайминги слов (JSON).
// Студия находит в общей озвучке абзацы текста этой части и берёт только их отрезок —
// длинный ролик собирается частями по ~2 минуты, озвучку и тайминги загружают один раз.
import fs from "node:fs";

/** Слова фразы с общим временем: время делится по длине слов (субтитры и сегменты без слов). */
export function spreadWords(text, start, end) {
  const ws = String(text ?? "").replace(/<[^>]+>/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (!ws.length || !Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];
  const total = ws.reduce((a, w) => a + w.length + 1, 0);
  let t = start;
  return ws.map((w) => { const d = ((end - start) * (w.length + 1)) / total; const o = { w, start: t, end: t + d }; t += d; return o; });
}

/** Субтитры .srt / .vtt → слова (время внутри фразы — по длине слов). Фразы субтитров короткие — для поиска абзацев хватает. */
export function subtitleWords(src) {
  const ts = (s) => { const m = s.trim().replace(",", ".").split(":").map(Number); return m.length === 3 ? m[0] * 3600 + m[1] * 60 + m[2] : m[0] * 60 + m[1]; };
  const out = [];
  for (const block of String(src).replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i].split("-->");
    out.push(...spreadWords(lines.slice(i + 1).join(" "), ts(a), ts(b.trim().split(/\s+/)[0])));
  }
  return out;
}

/** Слова из файла таймингов: [{ w, start, end }] в секундах от начала общей озвучки. */
export function readTimingWords(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const fromList = (list) =>
    list
      .map((x) => ({ w: String(x.word ?? x.text ?? x.w ?? "").trim(), start: Number(x.start ?? x.start_time ?? x.s), end: Number(x.end ?? x.end_time ?? x.e) }))
      .filter((x) => x.w && Number.isFinite(x.start) && Number.isFinite(x.end));
  // 1) готовый список слов (el-timestamps/v1 у lumean, Whisper-подобные форматы)
  if (Array.isArray(d.words) && d.words.length) return fromList(d.words);
  if (Array.isArray(d) && d.length && (d[0].word || d[0].text)) return fromList(d);
  // 1б) Whisper / faster-whisper verbose_json: segments[] со словами или только с фразами (время слов — по длине)
  if (Array.isArray(d.segments) && d.segments.length) {
    if (d.segments.some((s) => Array.isArray(s.words) && s.words.length)) return fromList(d.segments.flatMap((s) => s.words ?? []));
    return d.segments.flatMap((s) => spreadWords(s.text, Number(s.start), Number(s.end)));
  }
  // 2) посимвольные тайминги ElevenLabs (alignment) → слова по пробелам
  const al = d.alignment ?? d.normalized_alignment ?? (d.characters ? d : null);
  if (al && Array.isArray(al.characters)) {
    const out = [];
    let cur = null;
    al.characters.forEach((ch, i) => {
      if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = null; } return; }
      const s = al.character_start_times_seconds[i], e = al.character_end_times_seconds[i];
      if (!cur) cur = { w: ch, start: s, end: e };
      else { cur.w += ch; cur.end = e; }
    });
    if (cur) out.push(cur);
    return out;
  }
  throw new Error("в файле таймингов нет слов (ожидается words[] или alignment.characters)");
}

// буквы любого письма (\p{L}): «Урок» ищет и абзацы из одной вставки — {ar: مَعَ السَّلَامَةِ}, {zh: 再见}; огласовки (\p{M}) не в счёт
const normalizeWord = (w) => w.toLowerCase().replace(/[’`]/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}']+/gu, "");
// A timing provider can transcribe the same English count as "24" or "twenty-four".
// Canonicalize only whole count tokens, keeping the original captions and timestamps.
const smallNumbers = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const counts = new Map(smallNumbers.map((word, i) => [word, i]));
for (const [i, word] of tens.entries()) {
  const base = (i + 2) * 10;
  counts.set(word, base);
  for (let unit = 1; unit <= 9; unit++) counts.set(word + "-" + smallNumbers[unit], base + unit);
}
const norm = (word) => {
  const token = word.toLowerCase().replace(/^[“‘"'(]+|[”’"'),.!?:;]+$/gu, "").replace(/[‐‑]/gu, "-");
  const count = counts.get(token);
  if (count !== undefined) return "#" + count;
  const cleaned = normalizeWord(word);
  if (/^\d{1,2}$/.test(cleaned) && !/[-+−]\d|\d[.,/:]\d/u.test(token)) return "#" + Number(cleaned);
  return cleaned;
};

/**
 * Найти абзацы в общей озвучке. paras — тексты абзацев этой части, words — все слова озвучки.
 * Возвращает [{ start, end, words: [{w,start,end}] по словам текста абзаца, match }] или бросает ошибку с номером абзаца.
 */
// edge-tts склеивает число со следующими словами в одно «слово» («4 ноября 1966 года», «194 сантиметров»): режем на слова,
// время делим по длине — иначе часть, которая начинается с даты или числа, не находится в озвучке
const splitMerged = (words) => words.flatMap((x) => {
  const parts = String(x.w).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return [x];
  const total = parts.reduce((a, q) => a + q.length, 0), dur = x.end - x.start;
  let t = x.start;
  return parts.map((q) => { const d = (dur * q.length) / total; const o = { ...x, w: q, start: t, end: t + d }; t += d; return o; });
});

// одно и то же слово с другим окончанием: распознавание путает падежи («правительство» / «правительства», «упразднило» / «упразднила»)
const eq = (a, b) => {
  if (a === b) return true;
  const m = Math.min(a.length, b.length);
  if (m < 5) return false;
  let i = 0;
  while (i < m && a[i] === b[i]) i++;
  return i >= Math.max(4, m - 2);
};

/** Сколько слов из list есть среди слов озвучки pool (в любом порядке, каждое слово озвучки — один раз). */
const bagHits = (pool, list) => {
  const free = [...pool];
  let n = 0;
  for (const h of list) { const k = free.findIndex((w) => w !== null && eq(w, h)); if (k >= 0) { n++; free[k] = null; } }
  return n;
};

// Recognition writes a spoken English amount in digits ("a thousand dollars" → "$1000", "48,000"). When the script spells it
// out, expand the recognized token into words (time shared by length), so one token does not throw the alignment off.
// An amount the script also writes in digits is left as it is.
const ONES = smallNumbers, TENS = ["", "", ...tens];
function spellUnder1000(n) {
  const out = [];
  if (n >= 100) { out.push(ONES[Math.floor(n / 100)], "hundred"); n %= 100; }
  if (n >= 20) out.push(TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : ""));
  else if (n > 0) out.push(ONES[n]);
  return out;
}
export function spellNumber(n) {
  if (n === 0) return ["zero"];
  const out = [];
  for (const [size, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]]) {
    if (n >= size) { out.push(...spellUnder1000(Math.floor(n / size)), name); n %= size; }
  }
  return [...out, ...spellUnder1000(n)];
}
function spellAmounts(words, paras) {
  const script = paras.join(" ");
  return words.flatMap((x) => {
    const m = String(x.w).trim().match(/^([$€£]?)(\d{1,3}(?:,\d{3})+|\d{3,12})(%?)([.,!?;:]?)$/);
    if (!m || script.includes(m[2])) return [x];
    const value = Number(m[2].replace(/,/g, ""));
    if (!Number.isSafeInteger(value) || value >= 1e12) return [x];
    const parts = [...spellNumber(value), ...(m[1] ? [{ $: "dollars", "€": "euros", "£": "pounds" }[m[1]]] : []), ...(m[3] ? ["percent"] : [])];
    const total = parts.reduce((a, q) => a + q.length, 0), dur = x.end - x.start;
    let t = x.start;
    return parts.map((q) => { const d = (dur * q.length) / total; const o = { ...x, w: q, start: t, end: t + d }; t += d; return o; });
  });
}

// A Chinese or Japanese question and its answer may be one script token but
// two timed phrases. Only use exact grouping when the whole recording matches
// in order, ignoring spaces. Excerpts and missing lines need the matcher below.
function exactCjkParagraphs(paras, words) {
  if (!paras.some((p) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(p))) return null;
  const out = [];
  let i = 0;
  for (const para of paras) {
    const text = para.replace(/\s+/g, "");
    let offset = 0;
    const from = i;
    while (offset < text.length) {
      const token = words[i];
      if (!token?.w || !text.startsWith(token.w, offset)) return null;
      if (token.end < token.start || (i && token.start < words[i - 1].start)) return null;
      offset += token.w.length;
      i++;
    }
    if (from === i || words[i - 1].end <= words[from].start) return null;
    out.push({ start: words[from].start, end: words[i - 1].end, words: words.slice(from, i), match: 1 });
  }
  return i === words.length ? out : null;
}

export function alignParagraphs(paras, words) {
  words = splitMerged(words);
  const exact = exactCjkParagraphs(paras, words);
  if (exact) return exact;
  words = spellAmounts(words, paras);
  const W = words.map((x) => norm(x.w));
  const toks = paras.map((p) => p.split(/\s+/).filter(Boolean));
  const flat = []; // все слова текста подряд: [абзац, номер слова, норма]
  toks.forEach((t, pi) => t.forEach((w, wi) => { const n = norm(w); if (n) flat.push({ pi, wi, n }); }));
  if (!flat.length) throw new Error("пустой текст");

  // начало части: место в озвучке, где лучше всего совпадают первые 12 слов текста
  const head = flat.slice(0, 12).map((x) => x.n);
  // место выбирается по совпавшим словам минус пропуски: «the» в конце прошлого абзаца не перебьёт настоящее начало
  // (там слова идут подряд); начинать можно только с одного из первых слов текста
  let best = -1, bestScore = -Infinity, bestHits = 0;
  for (let i = 0; i < W.length; i++) {
    // начало — первое слово текста; если диктор его пропустил — второе или третье (с пропуском в штрафе)
    const o = [0, 1, 2].find((x) => x < head.length && eq(W[i], head[x]));
    if (o === undefined) continue;
    let hits = 1, skips = o, j = i + 1;
    for (const h of head.slice(o + 1)) {
      let k = j;
      while (k < W.length && k < j + 3 && !eq(W[k], h)) k++;
      if (k < W.length && k < j + 3) { hits++; skips += k - j; j = k + 1; }
    }
    const sc = hits - skips * 0.5;
    if (sc > bestScore) { bestScore = sc; best = i; bestHits = hits; }
  }
  if (best < 0 || bestHits < Math.ceil(head.length * 0.5)) {
    // запасной поиск: в начале части несколько слов подряд распознаны обрывками («Consorzio Venezia Nuova» → «консорция в венеция
    // новое») — считаем, сколько из первых 20 слов текста есть в ближайших 30 словах озвучки, в любом порядке
    const head2 = flat.slice(0, 20).map((x) => x.n);
    best = -1; bestScore = -Infinity; bestHits = 0;
    for (let i = 0; i < W.length; i++) {
      const o = [0, 1, 2].find((x) => x < head2.length && eq(W[i], head2[x]));
      if (o === undefined) continue;
      const hits = bagHits(W.slice(i, i + 30), head2);
      if (hits - o > bestScore) { bestScore = hits - o; best = i; bestHits = hits; }
    }
    if (best < 0 || bestHits < Math.ceil(head2.length * 0.6))
      throw new Error("начало текста этой части не найдено в озвучке — проверь, что текст и тайминги от одного ролика");
  }

  // идём по тексту и озвучке вместе; не найденное слово (оговорка, пропуск) пропускаем, окно поиска — 8 слов
  // неозвученные строки (заголовки) не должны «съедать» слова: сначала находим их, потом проходим ещё раз без них
  const idxOf = toks.map(() => []); // номера слов flat по абзацам
  flat.forEach((x, fi) => idxOf[x.pi].push(fi));
  const fiOf = new Map(flat.map((x, fi) => [x.pi + ":" + x.wi, fi]));
  const shareOf = (hit, pi) => {
    const idx = idxOf[pi];
    return idx.length ? idx.filter((fi) => hit.has(fi)).length / idx.length : 0;
  };
  const excluded = new Set();
  let hit;
  for (let pass = 0; pass < 4; pass++) {
    hit = new Map(); // индекс в flat → индекс в words
    let j = best;
    const order = flat.map((x, fi) => fi).filter((fi) => !excluded.has(flat[fi].pi));
    order.forEach((fi, oi) => {
      const x = flat[fi];
      let k = j;
      while (k < W.length && k < j + 8 && !eq(W[k], x.n)) k++;
      // A match three or more words ahead must be confirmed by the words after it: at least two of the next three
      // words of the text follow it in order. Otherwise a common word ("and", "the") recognized wrongly here jumps
      // ahead to a later one and skips everything in between.
      const nextN = order.slice(oi + 1, oi + 4).map((f) => flat[f].n);
      let follow = 0;
      for (let q = k + 1, n = 0; n < nextN.length && q < Math.min(W.length, k + 6); q++) if (eq(W[q], nextN[n])) { follow++; n++; }
      const confirmed = k - j < 3 || nextN.length < 2 || follow >= 2;
      if (k < W.length && k < j + 8 && confirmed) { hit.set(fi, k); j = k + 1; return; }
      if (k < W.length && k < j + 8) return; // an unconfirmed far match: skip this word and keep the place
      // место потеряно: распознавание разбило слова на обрывки («NHESS» → «н h e s e»), диктор вставил фразу —
      // ищем дальше (до 80 слов), но только «якорь»: это слово и два следующих слова текста подряд, и за ними — хотя бы половина
      // из 8 следующих слов текста (иначе «сделке со следствием» цепляется за «сделок со следствием» на 45 слов дальше)
      const nx = order.slice(oi + 1, oi + 11).map((f) => flat[f].n);
      if (nx.length < 2) return;
      const follows = (k) => bagHits(W.slice(k + 3, k + 16), nx.slice(2)) >= Math.ceil(nx.slice(2).length / 2);
      for (k = j; k < W.length - 2 && k < j + 80; k++)
        if (eq(W[k], x.n) && eq(W[k + 1], nx[0]) && eq(W[k + 2], nx[1]) && follows(k)) { hit.set(fi, k); j = k + 1; return; }
    });
    const fresh = toks.map((t, pi) => pi).filter((pi) => !excluded.has(pi) && toks[pi].length <= 10 && shareOf(hit, pi) < 0.6);
    if (!fresh.length) break;
    fresh.forEach((pi) => excluded.add(pi));
  }

  const out = toks.map((t, pi) => {
    const got = idxOf[pi].filter((fi) => hit.has(fi));
    const share = excluded.has(pi) ? 0 : shareOf(hit, pi);
    if (share < 0.6) {
      // короткая неозвученная строка (заголовок, пометка) — пропускаем: сцена нулевой длины, время подставится ниже
      if (t.length <= 10) return { start: NaN, end: NaN, words: t.map((w) => ({ w, start: NaN, end: NaN })), match: share, skipped: true };
      throw new Error(`абзац ${pi + 1} не найден в озвучке (совпало ${Math.round(share * 100)}% слов): «${paras[pi].slice(0, 60)}…» — текст должен совпадать с озвученным`);
    }
    const ws = got.map((fi) => words[hit.get(fi)]);
    const start = ws[0].start, end = ws[ws.length - 1].end;
    // тайминг каждого слова текста: совпавшее — его время; не найденные подряд (иностранные названия, распознанные обрывками) —
    // делят по длине промежуток между соседними найденными словами (там диктор их и произносит), иначе субтитр их не покажет
    const per = t.map((w, wi) => {
      const fi = fiOf.get(pi + ":" + wi) ?? -1;
      const src = fi >= 0 && hit.has(fi) ? words[hit.get(fi)] : null;
      return src ? { w, start: src.start, end: src.end, found: true } : { w, start: NaN, end: NaN, found: false };
    });
    for (let a = 0; a < per.length; a++) {
      if (per[a].found) continue;
      let b = a;
      while (b + 1 < per.length && !per[b + 1].found) b++;
      const prev = per[a - 1], next = per[b + 1], run = per.slice(a, b + 1);
      const need = run.reduce((s, x) => s + 0.07 * (x.w.length + 1), 0); // примерно столько диктор их говорит
      let from = prev ? prev.end : next.start - need, to = next ? next.start : prev.end + need;
      let share = run;
      // промежутка почти нет (распознавание склеило слова) — делим время вместе с найденным словом перед ними
      if (to - from < 0.12 * run.length && prev) { from = prev.start; share = [prev, ...run]; }
      if (to - from < 0.12 * share.length) to = from + 0.12 * share.length;
      const total = share.reduce((s, x) => s + x.w.length + 1, 0);
      let c = from;
      for (const x of share) { const d = ((to - from) * (x.w.length + 1)) / total; x.start = c; x.end = c + d; c += d; }
      a = b;
    }
    return { start, end, words: per.map(({ w, start: s, end: e }) => ({ w, start: s, end: e })), match: share };
  });
  if (out.every((p) => p.skipped)) throw new Error("ни один абзац не найден в озвучке — проверь, что текст и тайминги от одного ролика");
  // пропущенным строкам — время соседнего озвученного абзаца (сцена нулевой длины)
  for (let i = 0; i < out.length; i++) {
    if (!out[i].skipped) continue;
    const prev = out.slice(0, i).reverse().find((p) => !p.skipped), next = out.slice(i + 1).find((p) => !p.skipped);
    const t0 = prev ? prev.end : next.start;
    out[i].start = out[i].end = t0;
    out[i].words.forEach((w) => { w.start = w.end = t0; });
  }
  for (let i = 1; i < out.length; i++)
    if (!out[i].skipped && out[i].start < out[i - 1].start) throw new Error(`абзацы ${i} и ${i + 1} идут в озвучке в другом порядке`);
  return out;
}
