// Проверки ниш каналов поверх «Бумаги» (финансы, технологии, досье).

// Ниша канала поверх paper (AGENT_FINANCE.md / AGENT_TECH.md): своя страница, надписи на языке озвучки, правила ниши
const CYR = /[А-Яа-яЁё]/;
/** text — текст озвучки: русский текст — русские надписи можно (реклама, русский канал), иначе — только английские. */
export function lintNiche(body, shots, niche, text = "") {
  const warn = [];
  // лист ниши студия ставит сама; свой цвет страницы его закрывает
  const own = shots.filter((sh) => /^[^>]*\bbg="#/.test(sh)).length;
  if (own) warn.push(`У ${own} сцен свой цвет страницы (bg="#…") — он закрывает лист канала. Убери bg: лист ниши студия ставит сама.`);
  // надписи в кадре — на языке озвучки: английский текст — по-английски (Say и Captions берут слова из озвучки — их не трогаем)
  const ru = new Set();
  const russian = CYR.test(text);
  for (const m of body.matchAll(/<(\w+)\b([^>]*)>/g)) {
    if (m[1] === "Say") continue;
    for (const a of m[2].matchAll(/\b(text|label|headline|paper|date|caption|prefix|suffix|name|title|app|url)=["{]\s*["'`]?([^"'`}]*)/g)) if (CYR.test(a[2])) ru.add(a[2].trim().slice(0, 30));
    // строки внутри пропсов-списков: rows экрана ({ text: "…", value: "…" }), items ленты
    for (const a of m[2].matchAll(/\b(?:text|value):\s*["'`]([^"'`]*)/g)) if (CYR.test(a[1])) ru.add(a[1].trim().slice(0, 30));
    for (const a of m[2].matchAll(/\bitems=\{\[([^\]]*)\]/g)) for (const q of a[1].matchAll(/["'`]([^"'`]*)/g)) if (CYR.test(q[1])) ru.add(q[1].trim().slice(0, 30));
  }
  for (const m of body.matchAll(/>([^<>{}]+)</g)) if (CYR.test(m[1])) ru.add(m[1].trim().slice(0, 30));
  if (ru.size && !russian) warn.push(`Надписи в кадре на канале — по-английски, а тут по-русски: ${[...ru].slice(0, 5).map((x) => `«${x}»`).join(", ")}.`);
  if (niche === "tech") {
    // чертёж на кальке без белой кромки (cut={false} или голый Item) теряется на синем листе
    const bare = [...body.matchAll(/<(Move|Multiply|Swap|Item)\b([^>]*)>([\s\S]*?)<\/\1>/g)].filter((m) => (m[1] === "Item" || /cut=\{false\}/.test(m[2])) && /<\w+\b[^>]*\bline\b[^=]/.test(m[3])).length
      + [...body.matchAll(/<Multiply\b(?=[^>]*cut=\{false\})[^>]*render=\{[^}]*<\w+\b[^>]*\bline\b/g)].length;
    if (bare) warn.push(`Чертёж (line) лежит без белой кромки (${bare} раз: Item или cut={false}) — калька сливается с синим листом. Клади его в CutOut / Move / Multiply без cut={false}.`);
    if (!/\bline\b(?=[\s/>])/.test(body)) warn.push("Ни одного предмета-чертежа (проп line у иконок ниши) — у канала главный приём: чертежи на кальке + одна цветная вырезка поверх.");
  } else if (niche === "crime") {
    // у досье свои материалы: без них ролик выглядит как обычная бумага
    const kit = ["Polaroid", "RedString", "CaseFile", "Redacted", "EvidenceTag", "CrimeTape"].filter((c) => new RegExp(`<${c}[ >/]`).test(body));
    if (kit.length < 2) warn.push(`Материалов досье мало (${kit.join(", ") || "ни одного"}) — у канала главный приём: полароиды на доске, красная нить, папка дела, документы с цензурой, бирки улик. Возьми хотя бы два.`);
    const strings = [...body.matchAll(/<RedString\b/g)].length;
    if (shots.length >= 4 && !strings) warn.push("Нет ни одной красной нити (RedString) — доска с нитью между уликами — фирменный кадр канала, нужен хотя бы раз.");
  } else {
    if (!/<(FlipCounter|Counter|Bar|PaperChart)\b/.test(body)) warn.push("В финансовом ролике нет ни одной живой цифры (FlipCounter, Counter, Bar, PaperChart) — ключевые числа должны считаться в кадре.");
  }
  return warn;
}
