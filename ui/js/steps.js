// Окно студии — меню шагов и сворачивание: на широком окне меню слева от шагов, на узком — полоской сверху (всегда на виду);
// галочка — шаг пройден; заголовок шага сворачивает его. Шаги — по именам (section.step[data-step]); в меню и номерах — только
// видимые (режим «Просто» прячет ручные шаги — ui/js/mode.js), номера по порядку. «Склейка» и «Ролик целиком» по умолчанию
// свёрнуты; «Ролик целиком» раскрывается сам, пока пакет идёт или его можно продолжить (в простом режиме без пакета скрыт);
// «Инструкция ИИ» сворачивается, когда вставлен код.
const STEPS = [["style", "Стиль"], ["ai", "Инструкция ИИ"], ["answer", "Ответ ИИ"], ["plot", "Сюжет"], ["languages", "Языки видео"], ["sound", "Звук"], ["make", "Сделать ролик"], ["build", "Сборка"], ["montage", "Склейка"], ["batch", "Ролик целиком"]];
const FOLD_KEY = "studio-folded"; // свёрнутые вручную шаги (имена); «Склейка» и «Ролик целиком» по умолчанию свёрнуты
const FOLD_DEFAULT = ["montage", "batch"];
const shown = (id) => !!$(id) && !$(id).classList.contains("hidden");
/** Пройден ли шаг (галочка в меню). */
const STEP_DONE = {
  style: () => recentStyles().length > 0, // стиль хоть раз выбран
  ai: () => !!$("code").value.trim(),
  answer: () => !!activeTopic() || !!$("text").value.trim() && (document.body.classList.contains("simple") || !!$("code").value.trim()),
  sound: () => ({ file: !!$("voiceAudio").value, lumean: !!$("lumeanTemplate").value, eleven: !!$("elevenVoice").value })[$("voiceMode").value] ?? true,
  plot: () => !!$("plot").value.trim() || $("plotMode").value === "off",
  languages: () => hasLanguageOutputs(),
  make: () => !!$("code").value.trim() || shown("batchBox"),
  build: () => shown("video") && !!$("video").getAttribute("src"),
  montage: () => shown("mtResult"),
  batch: () => shown("batchDone"),
};
const stepEl = (k) => document.querySelector(`section.step[data-step="${k}"]`);
const stepVisible = (k) => !!stepEl(k) && getComputedStyle(stepEl(k)).display !== "none";
const foldedSaved = () => { try { const v = JSON.parse(localStorage.getItem(FOLD_KEY)); return Array.isArray(v) ? v : FOLD_DEFAULT; } catch { return FOLD_DEFAULT; } };
function setFolded(k, fold, { save = true, anim = true } = {}) {
  // у шага «Стиль» свёрнутый вид свой — строка с выбранным стилем (setStyleOpen, ui/js/styles.js)
  const el = stepEl(k), apply = k === "style" ? (f) => setStyleOpen(!f) : (f) => el.classList.toggle("folded", f);
  if (anim) animateFold(el, fold, apply); else { apply(fold); el.dataset.fold = fold ? "1" : "0"; }
  el.querySelector(".fold-ic")?.setAttribute("aria-expanded", String(!fold));
  if (!save) return;
  const list = new Set(foldedSaved());
  if (fold) list.add(k); else list.delete(k);
  try { localStorage.setItem(FOLD_KEY, JSON.stringify([...list])); } catch { /* нет хранилища — до закрытия окна */ }
}

/** Меню и номера шагов — по видимым шагам (зовётся при смене режима и когда «Ролик целиком» появился / скрылся). */
function renderNav() {
  const nav = $("stepsNav");
  const keys = STEPS.map(([k]) => k).filter(stepVisible);
  // демо (ui/js/demo.js) называет шаги по-своему — в меню то же
  const demo = document.body.classList.contains("demo");
  const h2text = (k) => { const heading = stepEl(k).querySelector("h2"); if (window.StudioI18n) return window.StudioI18n.sourceText(heading).trim(); const h = heading.cloneNode(true); h.querySelectorAll(".num, .style-sum").forEach((x) => x.remove()); return h.textContent.trim(); };
  // в меню — коротко; у «Текста» и «Сделать ролик» заголовок свой в каждом режиме — берётся из заголовка шага
  const label = (k) => (k === "style" ? "Стиль" : demo || ["answer", "make"].includes(k) ? h2text(k) : STEPS.find(([x]) => x === k)[1]);
  keys.forEach((k, i) => { stepEl(k).querySelector(".num").textContent = i + 1; });
  const now = nav.querySelector(".now")?.dataset.k || "style";
  nav.innerHTML = `<div class="sn">${keys.map((k, i) => `<button type="button" data-k="${k}" class="${k === now ? "now" : ""}">${navIcon(k)}<span class="nav-label">${i + 1}. ${label(k)}</span><span class="d" aria-hidden="true"></span></button>`).join("")}</div>`;
}

function initSteps() {
  const nav = $("stepsNav");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    setFolded(b.dataset.k, false);
    stepEl(b.dataset.k).scrollIntoView({ behavior: "smooth", block: "start" });
    // последние шаги до середины экрана не доезжают (страница кончается) — подсветить сразу
    nav.querySelectorAll("button").forEach((x) => x.classList.toggle("now", x === b));
  };
  const all = STEPS.map(([k]) => k).filter((k) => stepEl(k));
  // заголовок шага сворачивает и раскрывает шаг; свёрнутые запоминаются
  for (const k of all) {
    const h = stepEl(k).querySelector("h2");
    h.classList.add("fold-h");
    h.insertAdjacentHTML("beforeend", `<button type="button" class="fold-ic" aria-label="Свернуть или раскрыть шаг" aria-expanded="true"></button>`);
    h.onclick = () => setFolded(k, stepEl(k).dataset.fold !== "1");
  }
  for (const k of foldedSaved()) if (all.includes(k)) setFolded(k, true, { save: false, anim: false });
  renderNav();
  let hadCode = !!$("code").value.trim();
  const tick = () => {
    for (const b of nav.querySelectorAll("button[data-k]")) b.classList.toggle("done", STEP_DONE[b.dataset.k]());
    // вставили код сцены — инструкция для ИИ больше не нужна: шаг сворачивается (один раз на вставку)
    const code = !!$("code").value.trim();
    if (code && !hadCode && stepVisible("ai")) setFolded("ai", true);
    hadCode = code;
    // «Ролик целиком»: в простом режиме виден, только пока пакет идёт или его можно продолжить; идёт — раскрыт
    const batch = stepEl("batch"), active = shown("batchBox") || shown("batchResume");
    if (batch.classList.contains("batch-idle") === active) { batch.classList.toggle("batch-idle", !active); renderNav(); }
    if (active && batch.classList.contains("folded") && !batch.dataset.auto) {
      batch.dataset.auto = "1";
      setFolded("batch", false, { save: false });
    }
    if (typeof updateMakeRoute === "function") updateMakeRoute();
  };
  tick();
  setInterval(tick, 1000);
  // шаг на экране — подсвечен в меню
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) nav.querySelectorAll("button").forEach((b) => b.classList.toggle("now", b.dataset.k === e.target.dataset.step));
  }, { rootMargin: "-30% 0px -60% 0px" });
  for (const k of all) io.observe(stepEl(k));
}

function navIcon(key) {
  const paths = {
    style:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 2 2 0 0 1 1-4h2a4 4 0 0 0 4-4c0-4-5-6-9-6Z"/><circle cx="7" cy="10" r=".7"/><circle cx="10" cy="6" r=".7"/><circle cx="15" cy="7" r=".7"/>',
    answer:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    plot:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    languages:'<path d="M3 5h12M9 2v3M5 5c0 6 7 10 7 10M13 5c0 6-5 9-10 11M13 21l4-10 4 10M15 17h4"/>',
    sound:'<path d="M3 10v4M7 6v12M11 3v18M15 7v10M19 9v6M23 11v2"/>',
    build:'<path d="m12 3 10 6-10 6L2 9Zm-10 12 10 6 10-6M2 12l10 6 10-6"/>',
    make:'<path d="m13 2-9 12h7l-1 8 10-13h-7Z"/>'
  };
  return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[key] || paths.answer}</svg>`;
}
