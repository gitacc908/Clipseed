// Plot editing and independent translated video editions. The original editor stays intact.
let languageTaskId = "", languageStarting = false, languagePollToken = 0, plotPollToken = 0;
const languageValues = () => ({
  outputLanguages: [...document.querySelectorAll("#languageList input:checked")].map((el) => el.value),
  languageVoices: Object.fromEntries([...document.querySelectorAll("#languageList select")].map((el) => [el.dataset.language, el.value])),
});
const hasLanguageOutputs = () => languageValues().outputLanguages.length > 0;

function initLanguageOptions(languages) {
  const list = $("languageList");
  list.innerHTML = languages.map((l) => `<div class="language-choice"><label><input type="checkbox" value="${esc(l.id)}">${esc(l.label)}</label><select data-language="${esc(l.id)}" aria-label="Голос: ${esc(l.label)}"><option value="">По настройкам звука</option>${l.voices.map((v) => `<option value="${esc(v.id)}">${esc(v.label)}</option>`).join("")}</select></div>`).join("");
  for (const l of languages) $("sourceLanguage").add(new Option(l.label, l.id));
  try {
    const saved = JSON.parse(localStorage.getItem("motion-language-options") || "{}");
    for (const el of list.querySelectorAll("input")) el.checked = Array.isArray(saved.outputLanguages) && saved.outputLanguages.includes(el.value);
    for (const el of list.querySelectorAll("select")) {
      const value = saved.languageVoices?.[el.dataset.language];
      if ([...el.options].some((o) => o.value === value)) el.value = value;
    }
  } catch {}
  list.onchange = () => {
    try { localStorage.setItem("motion-language-options", JSON.stringify(languageValues())); } catch {}
    updateMakeRoute();
  };
}

function languageBusy(on) {
  for (const id of ["languageMakeBtn", "makeBtn", "claudeBtn", "renderBtn", "plotBtn"]) $(id).disabled = on;
  $("languageCancel").classList.toggle("hidden", !on);
  $("languageCancel").disabled = false;
}

function showLanguages(task) {
  const labels = { queued: "Ожидание", translating: "Перевод", rendering: "Голос и сборка", done: "Готово", error: "Ошибка", cancelled: "Остановлено", interrupted: "Прервано" };
  $("languageStatus").textContent = task.stage + (task.progress == null ? "" : ` · ${task.progress}%`) + ` · ${mmss(task.seconds || 0)}`;
  $("languageStatus").classList.toggle("err", ["error", "interrupted"].includes(task.status));
  $("languageResults").innerHTML = task.outputs.map((o) => `<article class="language-result">
    <b>${esc(o.label)}</b> · ${esc(labels[o.status] || o.status)}${o.duration ? ` · ${o.duration.toFixed(1)} с` : ""}
    ${o.voice ? `<span class="hint"> · ${esc(o.voice.split("-").at(-1).replace("Neural", ""))}</span>` : ""}
    ${o.error ? `<div class="err">${esc(o.error)}</div>` : ""}
    ${o.status === "done" && o.videoUrl ? `<div><a href="${esc(o.videoUrl)}" target="_blank" rel="noopener">▶ Посмотреть</a><a href="${esc(o.videoUrl)}" download="motion-${esc(o.language)}.mp4">⬇ Скачать MP4</a><a href="/api/languages/${encodeURIComponent(task.id)}/${encodeURIComponent(o.language)}/script" target="_blank" rel="noopener">Текст перевода</a></div>` : ""}
    ${o.warnings?.length ? `<details><summary>Замечания к видео: ${o.warnings.length}</summary>${o.warnings.map((w) => `<p>${esc(w)}</p>`).join("")}</details>` : ""}
  </article>`).join("");
  $("languageRetry").classList.toggle("hidden", task.status === "running" || task.outputs.every((o) => o.status === "done"));
  if (task.plot && !$("plot").value.trim()) { $("plot").value = task.plot; save(); }
}

async function pollLanguages(id) {
  const token = ++languagePollToken;
  languageTaskId = id;
  try { localStorage.setItem("motion-language-batch", id); } catch {}
  languageBusy(true);
  try {
    for (;;) {
      const task = await api("/api/languages/" + encodeURIComponent(id));
      if (token !== languagePollToken) return;
      showLanguages(task);
      if (task.status !== "running") { loadHistory(); break; }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  } catch (e) {
    if (token === languagePollToken) $("languageStatus").textContent = "Не удалось проверить пакет: " + e.message + ". Обновите страницу, чтобы проверить снова.";
  } finally { if (token === languagePollToken) languageBusy(false); }
}

async function startLanguageOutputs(overrides = {}) {
  if (languageStarting) return;
  if (!hasLanguageOutputs()) { $("languageStatus").textContent = "Отметьте хотя бы один язык."; return; }
  languageStarting = true;
  languageBusy(true);
  $("languageRetry").classList.add("hidden");
  try {
    if (!(await claudeCheck())) { $("languageStatus").textContent = "Подключите ИИ в панели аккаунта для перевода и сцен."; return; }
    const task = await api("/api/languages", { ...($("languageSource").value === "existing" ? payload() : writerPayload()), ...overrides });
    setFolded("languages", false, { save: false });
    stepEl("languages").scrollIntoView({ behavior: "smooth", block: "start" });
    await pollLanguages(task.id);
  } catch (e) { $("languageStatus").textContent = e.message; $("languageStatus").classList.add("err"); }
  finally { languageStarting = false; languageBusy(false); }
}
$("languageMakeBtn").onclick = () => startLanguageOutputs();
$("languageCancel").onclick = async () => {
  if (!languageTaskId) return;
  $("languageCancel").disabled = true;
  try { await api(`/api/languages/${encodeURIComponent(languageTaskId)}/cancel`, {}); }
  catch (e) { $("languageStatus").textContent = e.message; $("languageCancel").disabled = false; }
};
$("languageRetry").onclick = async () => {
  if (languageStarting || !languageTaskId) return;
  languageStarting = true;
  languageBusy(true);
  $("languageRetry").classList.add("hidden");
  try {
    const task = await api(`/api/languages/${encodeURIComponent(languageTaskId)}/retry`, {});
    await pollLanguages(task.id);
  } catch (e) { $("languageStatus").textContent = e.message; $("languageRetry").classList.remove("hidden"); }
  finally { languageStarting = false; languageBusy(false); }
};

async function pollPlot(pending) {
  const token = ++plotPollToken;
  $("plotBtn").disabled = true;
  $("plotCancel").classList.remove("hidden");
  try {
    for (;;) {
      const task = await api(`/api/claude/write/${encodeURIComponent(pending.id)}`);
      if (token !== plotPollToken) return;
      $("plotStatus").textContent = task.status === "error" ? task.error : task.stage;
      if (task.status === "done") {
        if ($("text").value === pending.text && $("plot").value === pending.plot) {
          $("plot").value = task.plot;
          $("plotMode").value = "auto";
          save();
        } else {
          $("plotDraft").value = task.plot;
          $("plotDraftBox").classList.remove("hidden");
          $("plotDraftBox").open = true;
          $("plotStatus").textContent = "Вы изменили текст или план во время работы. Новый план сохранён ниже.";
        }
      }
      if (task.status !== "running") { try { localStorage.removeItem("motion-plot-task"); } catch {} break; }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  } catch (e) { $("plotStatus").textContent = e.message; }
  finally { if (token === plotPollToken) { $("plotBtn").disabled = false; $("plotCancel").classList.add("hidden"); } }
}
$("plotBtn").onclick = async () => {
  $("plotBtn").disabled = true;
  try {
    if (!(await claudeCheck())) { $("plotStatus").textContent = "Подключите ИИ в панели аккаунта."; return; }
    const params = payload();
    const task = await api("/api/plot", params);
    const pending = { id: task.id, text: params.text, plot: params.plot };
    try { localStorage.setItem("motion-plot-task", JSON.stringify(pending)); } catch {}
    await pollPlot(pending);
  } catch (e) { $("plotStatus").textContent = e.message; }
  finally { $("plotBtn").disabled = false; }
};
$("plotCancel").onclick = async () => {
  try {
    const pending = JSON.parse(localStorage.getItem("motion-plot-task") || "null");
    if (pending) await api(`/api/claude/write/${encodeURIComponent(pending.id)}/cancel`, {});
  } catch (e) { $("plotStatus").textContent = e.message; }
};
$("plotApply").onclick = () => {
  $("plot").value = $("plotDraft").value;
  $("plotMode").value = "auto";
  $("plotDraftBox").classList.add("hidden");
  save();
};
function resumeLanguageUi() {
  try {
    const linked = new URL(location.href).searchParams.get("languages");
    const id = linked && /^w[a-z0-9]{1,60}$/.test(linked) ? linked : localStorage.getItem("motion-language-batch");
    if (id) pollLanguages(id);
    if (linked && id === linked) {
      setFolded("languages", false, { save: false });
      stepEl("languages").scrollIntoView({ block: "start" });
    }
  } catch {}
  try { const pending = JSON.parse(localStorage.getItem("motion-plot-task") || "null"); if (pending) pollPlot(pending); } catch {}
}
