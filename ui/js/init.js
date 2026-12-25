// Окно студии — запуск окна — подключается последним, когда все файлы уже загружены.
(async function init() {
  if (document.documentElement.dataset.tool) return initEmbeddedTool();
  updCheck();
  setInterval(() => updCheck(), 30 * 60e3);
  const o = await api("/api/options");
  applyDemo(o); // режим демо (STUDIO_DEMO=1): плашка, без служебного — ui/js/demo.js
  maxSeconds = o.maxSeconds;
  renderStyles(o.themes, o.maxSecondsByTheme, o.maxSeconds);
  initLanguageOptions(o.outputLanguages || []);
  fill($("voice"), o.voices, "id", "label");
  fill($("music"), [{ n: "", l: "Без музыки" }, ...o.music.map((m) => ({ n: m, l: m }))], "n", "l");
  $("durationSeconds").max = maxSeconds;
  fill($("animeCharacter"), o.animeCharacters || [], "id", "name");
  restore(o.defaultVoiceMode);
  initStyleMusic(o.defaultMusicByTheme);
  refreshUi();
  initSteps(); // меню шагов и сворачивание — ui/js/steps.js
  applyMode(getMode()); // «Просто» / «Вручную» — ui/js/mode.js (в демо — свой вид)
  const panel = new URLSearchParams(location.search).get("panel");
  if (panel === "account" && !o.demo) $("accountOpen").click();
  const panelStep = {materials:"style",editor:"answer",audio:"sound"}[panel];
  if (panelStep) {
    if (panel === "editor" && !o.demo) applyMode("manual");
    setFolded(panelStep, false, {save:false, anim:false});
    const target = panel === "materials" ? $("matsBox") : panel === "editor" ? $("code") : stepEl("sound");
    if (panel === "materials") target.open = true;
    requestAnimationFrame(() => target.scrollIntoView({block:"center"}));
  }
  loadAssets();
  if (!o.demo) initStyleAssets(); // материалы по стилям — ui/js/style-assets.js
  loadHistory();
  claudeCheck();
  resumeLanguageUi();
  // Claude писал код, а страницу обновили — продолжить следить за той же задачей
  try { const cid = localStorage.getItem("motion-claude"); if (cid) claudePoll(cid); } catch {}
  // ролик целиком: идёт — следить дальше; после перезапуска сервера — предложить продолжить
  try { const bid = localStorage.getItem("motion-batch"); if (bid) batchPoll(bid); else batchCheckResume(); } catch {}
  // шаг 4: показать последнее собранное видео (если файл ещё есть) — его можно посмотреть или удалить «Очистить»
  try {
    const last = JSON.parse(localStorage.getItem("motion-last") || "null");
    if (last?.video) {
      let j = null;
      if (last.job) { try { j = await api("/api/jobs/" + last.job); } catch {} }
      if (j?.status === "done" && j.videoUrl) { currentJob = last.job; showJob(j); }
      else if ((await fetch("/renders/" + encodeURIComponent(last.video), { method: "HEAD" })).ok) {
        const saved = last.theme && last.job ? {jobId:last.job,style:last.theme} :
          (await api("/api/motion-lab/jobs").catch(()=>[])).find(r=>r.name===last.video);
        currentJob = saved?.jobId || null;
        showJob({ ...saved, status:"done", stage:"Последнее собранное видео", progress:100, log:[], videoUrl:"/renders/"+last.video, warnings:[] });
      }
      else localStorage.removeItem("motion-last");
    }
  } catch {}
  for (const f of FIELDS) { $(f).addEventListener("input", refreshUi); $(f).addEventListener("change", refreshUi); }
  bindDirs(document);
  $("renderBtn").onclick = startRender;
  $("previewBtn").onclick = preview;
  bindVoiceControls();
  if (["lumean", "eleven"].includes($("voiceMode").value)) loadVoiceApi();
  $("cancelBtn").onclick = () => currentJob && api("/api/jobs/" + currentJob + "/cancel", {});
  $("guideBtn").onclick = () => {
    const th = $("theme").value, back = `📋 Скопировать инструкцию: «${guideName()}»`;
    return copyBtn($("guideBtn"), back, async () => {
      const r = await fetch("/api/agent-guide?theme=" + encodeURIComponent(th));
      if (!r.ok) throw new Error("не удалось загрузить инструкцию для выбранного стиля");
      await navigator.clipboard.writeText(await r.text());
    }, "✅ Скопировано — вставьте в чат с ИИ вместе с текстом", 3000)();
  };
  $("copyLogBtn").onclick = copyBtn($("copyLogBtn"), "📋 Скопировать ошибку для ИИ", () =>
    navigator.clipboard.writeText("Студия выдала ошибку при сборке. Исправь Scene.tsx и пришли его целиком.\n\n" + lastLog));
  $("copyNotesBtn").onclick = copyBtn($("copyNotesBtn"), "📋 Скопировать замечания", () => navigator.clipboard.writeText(
    "Посмотри контактный лист рендера (картинка: кадры с таймкодами).\n" +
    (lastNotes.length ? "Автоанализ кода нашёл:\n" + lastNotes.map((w) => "- " + w).join("\n") + "\n" : "") +
    "Найди по кадрам слабые места (статика, мелкие объекты, наложения, пустоты, шаблонные сравнения слева/справа) и пришли исправленный Scene.tsx целиком."));
  $("copyShotsBtn").onclick = copyBtn($("copyShotsBtn"), "📋 Скопировать шоты", () => navigator.clipboard.writeText($("shotsText").textContent));
  $("copySheetBtn").onclick = copyBtn($("copySheetBtn"), "🖼 Скопировать контактный лист", async () => {
    if (!sheetPng) prepareSheet();
    await navigator.clipboard.write([new ClipboardItem({ "image/png": sheetPng })]);
  }, "✅ Скопировано — Ctrl+V в чат", 2600);
})();
