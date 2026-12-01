// Ручной редактор частей хранит свои поля отдельно от формы новой сборки.
const partEditorState = { detail: null, task: null, candidate: null, candidateCode: "", busy: false, loading: 0, initialized: false };
const peMessage = (s) => { $("peStatus").textContent = s; };
const peRoot = (suffix = "") => `/api/batch/${encodeURIComponent($("peBatch").value)}${suffix}`;
const pePartRoot = (suffix = "") => peRoot(`/parts/${$("pePart").value}${suffix}`);
const peDraftKey = () => `motion-part-draft:${$("peBatch").value}:${$("pePart").value}`;
function peControls() {
  const s = partEditorState, ready = !!s.detail;
  for (const id of ["peBatch", "pePart", "peRefresh"]) $(id).disabled = s.busy;
  for (const id of ["peRender", "peCopy", "peCode"]) $(id).disabled = s.busy || !ready;
  $("peAccept").disabled = s.busy || !s.candidate || s.candidateCode !== $("peCode").value;
  $("peRestore").disabled = s.busy || !ready || !s.detail.versions;
  $("peJoin").disabled = s.busy || !ready || !s.detail.parts.every((p) => p.ready);
  $("peStop").classList.toggle("hidden", !s.busy || !s.task);
}
function peAssembly(detail) {
  $("peAssembly").textContent = (detail.recovery ? `⚠ ${detail.recovery} ` : "") + (detail.needsMontage ? "Часть заменена. Чтобы обновить полный ролик, нажмите «Пересобрать ролик целиком»."
    : detail.final?.url ? "Полный ролик соответствует принятым частям." : "Полный ролик ещё не склеен. Когда все части готовы, можно пересобрать его целиком.");
  $("peFull").classList.toggle("hidden", !detail.final?.url);
  if (detail.final?.url) $("peFull").href = detail.final.url;
  $("peFull").textContent = detail.needsMontage ? "▶ Открыть предыдущую склейку" : "▶ Открыть ролик целиком";
}
function peShowPart(detail) {
  const s = partEditorState;
  s.detail = detail; s.candidate = null;
  $("peFields").classList.remove("hidden");
  $("peText").value = detail.text; $("peCode").value = detail.code;
  try {
    const draft = JSON.parse(localStorage.getItem(peDraftKey()) || "null");
    if (draft?.revision === detail.revision && typeof draft.code === "string") $("peCode").value = draft.code;
  } catch { /* хранилище может быть недоступно */ }
  $("peOriginal").src = detail.video;
  $("pePreview").pause(); $("pePreview").removeAttribute("src"); $("pePreview").load();
  $("pePreviewBox").classList.add("hidden");
  peAssembly(detail); peControls();
}
async function peLoadPart() {
  const s = partEditorState, token = ++s.loading;
  s.detail = null; s.candidate = null; $("peFields").classList.add("hidden");
  if (!$("pePart").value) { peControls(); return; }
  try {
    const detail = await api(pePartRoot());
    if (token !== s.loading) return;
    peShowPart(detail); peMessage("Код выбранной части готов к правке");
  } catch (e) { if (token === s.loading) peMessage(e.message); }
  peControls();
}
async function peLoadBatch() {
  const s = partEditorState, token = ++s.loading;
  s.detail = null; s.candidate = null; $("peFields").classList.add("hidden"); $("pePart").replaceChildren();
  if (!$("peBatch").value) { peControls(); return; }
  try {
    const b = await api(peRoot("/edit"));
    if (token !== s.loading) return;
    for (const p of b.parts) {
      const o = document.createElement("option"); o.value = String(p.index);
      o.textContent = `Часть ${p.index}${p.heading ? " — " + p.heading : ""}${p.ready ? "" : " (ещё не собрана)"}`;
      o.disabled = !p.ready; $("pePart").appendChild(o);
    }
    $("pePart").value = String(b.parts.find((p) => p.ready)?.index || "");
    await peLoadPart();
  } catch (e) { if (token === s.loading) peMessage(e.message); }
}
async function peRefresh() {
  const s = partEditorState, selected = $("peBatch").value, token = ++s.loading;
  s.detail = null; s.candidate = null; $("peFields").classList.add("hidden"); peControls();
  peMessage("Загрузка сохранённых пакетов…");
  try {
    const batches = await api("/api/batches/editable");
    if (token !== s.loading) return;
    $("peBatch").replaceChildren(); $("pePart").replaceChildren();
    for (const b of batches) {
      const o = document.createElement("option"); o.value = b.id;
      const date = b.created ? new Date(b.created).toLocaleString("ru-RU") : b.id;
      o.textContent = `${b.title || b.theme || "Ролик"} · ${date} · ${b.parts.length} ч.`;
      $("peBatch").appendChild(o);
    }
    if (batches.some((b) => b.id === selected)) $("peBatch").value = selected;
    if (batches.length) await peLoadBatch();
    else peMessage("Пока нет сохранённых пакетов с готовыми частями. Сначала соберите «Ролик целиком».");
    s.initialized = true;
  } catch (e) { peMessage(e.message); }
}
async function pePoll(id) {
  const s = partEditorState;
  try {
    const r = await fetch(`/api/batch-edit/${encodeURIComponent(id)}`);
    const t = await r.json();
    if (!r.ok) { s.busy = false; s.task = null; peControls(); peMessage(t.message || "Задача недоступна — выберите часть заново"); return; }
    s.task = t;
    if (t.status === "running") {
      peMessage(`${t.job?.stage || t.stage}${t.progress ? ` · ${t.progress}%` : ""}`);
      peControls(); setTimeout(() => pePoll(id), 900); return;
    }
    s.busy = false; s.task = null; peControls();
    if (t.status !== "done") { peMessage(t.error || (t.status === "cancelled" ? "Отменено" : "Не удалось собрать")); return; }
    if (t.kind === "part-edit") {
      s.candidate = t.id; $("pePreview").src = t.preview.url;
      $("pePreviewBox").classList.remove("hidden");
      const notes = [...(t.job?.warnings || [])].map((v) => typeof v === "string" ? v : JSON.stringify(v));
      $("peWarnings").textContent = notes.join("\n"); $("peWarnings").classList.toggle("hidden", !notes.length);
      $("peSheet").classList.toggle("hidden", !t.job?.sheetUrl);
      if (t.job?.sheetUrl) $("peSheet").href = t.job.sheetUrl;
      peMessage("Вариант готов. Просмотрите его и нажмите «Принять замену»."); peControls();
    } else {
      s.detail = { ...s.detail, final: t.final, needsMontage: false }; peAssembly(s.detail);
      // Синхронизируем ревизию и поля после новой склейки.
      await peLoadPart(); peMessage("Новая склейка готова. Откройте ролик целиком.");
    }
  } catch (e) {
    peMessage("Нет связи с сервером. Повторяем проверку задачи…");
    setTimeout(() => pePoll(id), 2000);
  }
}
async function peStart(join) {
  const s = partEditorState;
  if (!s.detail || s.busy) return;
  s.busy = true; s.task = null; peControls(); peMessage(join ? "Запуск склейки…" : "Запуск сборки части…");
  try {
    if (!join) { s.candidate = null; s.candidateCode = $("peCode").value; }
    const t = await api(join ? peRoot("/rejoin") : pePartRoot("/render"), join ? {} : { code: s.candidateCode, revision: s.detail.revision });
    s.task = t; peControls(); pePoll(t.id);
  } catch (e) { s.busy = false; peControls(); peMessage(e.message); }
}
async function peCommit(restore) {
  const s = partEditorState;
  if (s.busy || !s.detail) return;
  s.busy = true; peControls();
  try {
    const detail = await api(pePartRoot(restore ? "/restore" : "/accept"), { taskId: s.candidate, revision: s.detail.revision });
    try { localStorage.removeItem(peDraftKey()); } catch { /* нет хранилища */ }
    peShowPart(detail); peMessage(restore ? "Предыдущая версия возвращена. Пересоберите ролик целиком." : "Часть заменена. Теперь пересоберите ролик целиком.");
  } catch (e) { peMessage(e.message); }
  s.busy = false; peControls();
}
$("partEditor").ontoggle = () => { if ($("partEditor").open && !partEditorState.initialized) peRefresh(); };
$("peRefresh").onclick = peRefresh;
$("peBatch").onchange = peLoadBatch;
$("pePart").onchange = peLoadPart;
$("peCode").oninput = () => {
  try { localStorage.setItem(peDraftKey(), JSON.stringify({ code: $("peCode").value, revision: partEditorState.detail?.revision })); } catch { /* нет хранилища */ }
  peControls();
};
$("peCopy").onclick = async () => {
  try {
    await navigator.clipboard.writeText("Исправь код этой части ролика по моей просьбе. Сохрани текст озвучки, порядок и границы сцен. Верни Scene.tsx целиком.\n\nТекст озвучки:\n" + $("peText").value + "\n\nКод Scene.tsx:\n" + $("peCode").value);
    peMessage("Текст и код скопированы. Вставьте их во внешний чат и допишите нужную правку.");
  } catch (e) { peMessage("Не удалось скопировать: " + e.message); }
};
$("peRender").onclick = () => peStart(false);
$("peJoin").onclick = () => peStart(true);
$("peAccept").onclick = () => peCommit(false);
$("peRestore").onclick = () => peCommit(true);
$("peStop").onclick = async () => {
  if (!partEditorState.task) return;
  try { await api(`/api/claude/write/${partEditorState.task.id}/cancel`, {}); peMessage("Останавливаем задачу…"); }
  catch (e) { peMessage(e.message); }
};
peControls();
