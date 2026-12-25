// Окно студии — «Мои материалы» (под плитками стилей): вкладки, загрузка, архив.
// ── материалы («Мои материалы»: загрузить, переименовать, удалить — server/routes/materials.js) ──
// промпты для генерации материалов во Flow / Nano Banana — стиль как у встроенных персонажей и фонов
const GEN_PROMPT = {
  characters: "Full-body front view of a simple cartoon stickman character: [describe hair, face and outfit]. Big round head with simple dot eyes and a small smile, thin black stick arms and legs, arms held slightly away from the body, legs apart, the outfit covers the torso. Flat colors, clean dark outline, no shadow. Plain solid bright green background (#00FF00), whole figure visible, centered.",
  backgrounds: "Wide 16:9 cartoon scene: [describe place and time of day]. Flat colors, soft shading, props and details at the left and right edges, empty flat ground in the lower part of the frame, no people, no text, cartoony.",
  clipart: "Single [describe animal or object], side view facing right, on a plain white background, no shadow, flat cartoon colors, clean dark outline, cartoony.",
};
const MAT_HINT = {
  characters: "Персонаж: во весь рост, вид спереди, на ровном ярко-зелёном фоне без тени, руки чуть в стороны.",
  backgrounds: "Фон: широкая картинка 16:9, внизу ровная пустая земля — там встанут персонажи.",
  clipart: "Животное или предмет: один, на белом или зелёном фоне, без тени; животные смотрят вправо.",
  people: "Фото человека: лицо хорошо видно; имя — как его назовёт диктор (студия вырежет портрет сама).",
};
function thumbRow(title, kind, items, src, wide) {
  const list = items.length
    ? `<div class="thumbs">${items.map((n) => `<figure class="${wide ? "wide" : ""}" data-kind="${kind}" data-name="${n.replace(/"/g, "&quot;")}"><img loading="lazy" src="${src(n)}" alt="${n}"><figcaption>${n}</figcaption>
        <span class="tools"><button type="button" data-act="rename" title="Переименовать">✎</button><button type="button" data-act="delete" title="Удалить (в Корзину)">🗑</button></span></figure>`).join("")}</div>`
    : `<div class="empty">Пока пусто — загрузите свои картинки.</div>`;
  return `<h4><span>${title} · ${items.length}</span><span class="mat-btns"><button type="button" data-pick="${kind}">＋ Загрузить</button><input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" multiple hidden data-upload="${kind}">` +
    (GEN_PROMPT[kind] ? `<button type="button" data-prompt="${kind}">📋 Промпт</button>` : "") + `<button data-dir="${kind}">📂 Папка</button></span></h4>` +
    `<div class="hint" style="margin-top:0">${MAT_HINT[kind]}</div>${list}`;
}
// загрузка одного файла: имя спрашиваем, «уже есть» — предлагаем заменить; персонаж — предпросмотр нарезки
async function uploadMaterial(kind, file) {
  const base = file.name.replace(/\.[^.]+$/, "");
  const name = prompt(`Имя для «${file.name}»` + (kind === "people" ? " (как назовёт диктор):" : " (по нему ИИ будет звать его в сцене):"), base);
  if (!name) return;
  const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
  const send = (replace) => fetch(`/api/materials/${kind}?name=${encodeURIComponent(name)}&ext=${encodeURIComponent(ext)}${replace ? "&replace=1" : ""}`, { method: "POST", body: file });
  const box = $("matResult");
  box.classList.remove("hidden");
  box.innerHTML = `<div class="hint">⏳ Загружаю и проверяю «${name}»…</div>`;
  let r = await send(false), j = await r.json().catch(() => ({}));
  if (r.status === 409 && confirm(j.message)) { r = await send(true); j = await r.json().catch(() => ({})); }
  if (!r.ok) { box.innerHTML = `<div class="err-box">❌ ${j.message || r.statusText}</div>`; return; }
  if (kind === "characters") {
    const f = j.found, mark = (ok, t) => `<li class="${ok ? "ok" : "no"}">${ok ? "✔" : "✖"} ${t}</li>`;
    box.innerHTML = `<h4>Персонаж «${j.name}» — так студия его поняла</h4><div class="char-prev">
      <img src="${j.preview}?t=${Date.now()}" alt="нарезка"><div><div class="parts"><img src="${j.head}?t=${Date.now()}" alt="голова">${j.costume ? `<img src="${j.costume}?t=${Date.now()}" alt="костюм">` : ""}</div>
      <ul class="checks">${mark(f.head, "голова")}${mark(f.face, "лицо: глаза и рот (будут моргать и говорить)")}${mark(f.costume, "костюм")}${mark(f.arms && f.legs, "руки и ноги (рисуются линиями)")}</ul>
      <div class="hint">Линии на картинке: красная — шея, сиреневая — плечи, голубая — таз, зелёная — ступни, синим — костюм. В сцене ИИ зовёт его <b>who="${j.name}"</b>.</div></div></div>`;
  } else box.innerHTML = `<div class="hint">✅ «${j.name}» добавлен${kind === "people" ? "о" : ""}. ИИ увидит его в инструкции.</div>`;
}
// Все материалы одним zip; заменяемые оригиналы сохраняются, прерванный импорт восстанавливается.
const mb = (b) => (b / 1048576).toFixed(b > 1048576 * 10 ? 0 : 1) + " МБ";
let materialIoBusy = false, materialIoTimer;
function materialIoControls(busy) {
  for (const id of ["matExport", "matImportBtn", "matImport", "matReplace", "matRecover"]) $(id).disabled = busy;
}
async function refreshMaterialArchive() {
  clearTimeout(materialIoTimer);
  try {
    const s = await api("/api/materials-status");
    materialIoControls(materialIoBusy || s.busy);
    $("matRecover").hidden = !s.recoveryRequired;
    if (s.recoveryRequired) $("matIoSt").textContent = "⚠ Импорт прерван. " + (s.error ? s.error + ". " : "") + "Восстановите материалы перед продолжением работы.";
    else if (s.busy) $("matIoSt").textContent = "⏳ " + (s.phase || "Работа с материалами…");
    if (s.busy || materialIoBusy) materialIoTimer = setTimeout(refreshMaterialArchive, 1500);
  } catch { materialIoControls(materialIoBusy); if (materialIoBusy) materialIoTimer = setTimeout(refreshMaterialArchive, 1500); }
}
function beginMaterialIo(text) {
  materialIoBusy = true; materialIoControls(true); $("matIoSt").textContent = text;
  materialIoTimer = setTimeout(refreshMaterialArchive, 1500);
}
async function endMaterialIo() { materialIoBusy = false; await refreshMaterialArchive(); }
$("matExport").onclick = async () => {
  beginMaterialIo("⏳ Собираю архив…");
  try {
    const r = await api("/api/materials-export", {});
    $("matIoSt").textContent = `✅ ${r.files} файлов, ${mb(r.bytes)} — архив скачивается`;
    location.href = r.url;
  } catch (e) { $("matIoSt").textContent = "❌ " + e.message; }
  await endMaterialIo();
};
$("matImportBtn").onclick = () => $("matImport").click();
$("matImport").onchange = async () => {
  const f = $("matImport").files[0];
  if (!f) return;
  const replace = $("matReplace").checked;
  if (replace && !confirm("Заменить совпадающие файлы материалами из архива? Прежние файлы сохранятся в резервной копии.")) { $("matImport").value = ""; return; }
  beginMaterialIo(`⏳ Загружаю ${f.name} (${mb(f.size)})…`);
  try {
    const r = await fetch("/api/materials-import" + (replace ? "?replace=1" : ""), { method: "POST", headers: { "Content-Type": "application/zip" }, body: f });
    const j = await r.json();
    if (!r.ok) throw new Error(j.message);
    const NAMES = Object.fromEntries((assets?.materialKinds || []).map((k) => [k.id, k.countLabel]));
    const by = Object.entries(j.by || {}).map(([k, n]) => `${NAMES[k] ?? k} ${n}`).join(", ");
    $("matIoSt").textContent = `✅ Импортировано ${j.added}${by ? ` (${by})` : ""}` + (j.kept ? `, уже были — оставлены: ${j.kept}` : "") + (j.backedUp ? `, прежние файлы сохранены: ${j.backedUp}` : "") + (j.skipped ? `, файлов вне материалов пропущено: ${j.skipped}` : "");
    loadAssets();
  } catch (e) { $("matIoSt").textContent = "❌ " + e.message; }
  $("matImport").value = "";
  await endMaterialIo();
};
$("matRecover").onclick = async () => {
  beginMaterialIo("⏳ Восстанавливаю материалы…");
  try { await api("/api/materials-recover", {}); $("matIoSt").textContent = "✅ Прерванный импорт отменён. Материалы восстановлены."; await loadAssets(); }
  catch (e) { $("matIoSt").textContent = "❌ " + e.message; }
  await endMaterialIo();
};

function bindMaterials(root) {
  root.querySelectorAll("button[data-pick]").forEach((b) => (b.onclick = () => b.nextElementSibling.click()));
  root.querySelectorAll("input[data-upload]").forEach((inp) => (inp.onchange = async () => {
    for (const f of inp.files) await uploadMaterial(inp.dataset.upload, f);
    inp.value = ""; loadAssets();
  }));
  root.querySelectorAll("button[data-prompt]").forEach((b) => (b.onclick = copyBtn(b, "📋 Промпт", () => navigator.clipboard.writeText(GEN_PROMPT[b.dataset.prompt]), "✅ Скопирован")));
  root.querySelectorAll("figure[data-kind] button[data-act]").forEach((b) => (b.onclick = async () => {
    const fig = b.closest("figure"), kind = fig.dataset.kind, name = fig.dataset.name;
    const enc = encodeURIComponent(name.replace(/\.[^.]+$/, ""));
    try {
      if (b.dataset.act === "delete") {
        if (!confirm(`Удалить «${name}»? Файл уйдёт в Корзину.`)) return;
        const r = await fetch(`/api/materials/${kind}/${enc}`, { method: "DELETE" });
        if (!r.ok) throw new Error((await r.json()).message);
      } else {
        const to = prompt("Новое имя:", name.replace(/\.[^.]+$/, ""));
        if (!to) return;
        await api(`/api/materials/${kind}/${enc}/rename`, { to });
      }
      loadAssets();
    } catch (e) { alert(e.message); }
  }));
}
const materialTabs = () => [...(assets?.materialKinds || []).filter((k) => k.tab).map((k) => [k.id, k.title]), ["keys", "Ключ Pixabay"]];
let matTab = "people";
function renderAssets() {
  const box = $("assets");
  if (typeof showsStyleAssets === "function" && showsStyleAssets()) return; // выбран стиль — его материалы рисует ui/js/style-assets.js
  if (!assets) { box.innerHTML = ""; $("matTabs").innerHTML = ""; return; }
  const count = { characters: assets.characters.length, backgrounds: assets.backgrounds.length, clipart: assets.clipart.length, people: assets.people.length, footage: assets.footage ?? 0, memes: assets.memes ?? 0 };
  $("matTabs").innerHTML = materialTabs().map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${k === matTab}" class="${k === matTab ? "on" : ""}">${n}${k in count ? ` · ${count[k]}` : ""}</button>`).join("");
  $("matTabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
    matTab = b.dataset.tab;
    renderAssets();
    $("matTabs").querySelector("[aria-pressed='true']")?.focus({ preventScroll: true });
  }));
  const enc = encodeURIComponent, k = assets.stockKeys ?? {};
  const html = {
    characters: () => thumbRow("Персонажи", "characters", assets.characters, (n) => `/character/${enc(n)}/source`),
    backgrounds: () => thumbRow("Фоны", "backgrounds", assets.backgrounds, (n) => `/thumb/backgrounds/${enc(n)}`, true),
    clipart: () => thumbRow("Животные и предметы", "clipart", assets.clipart, (n) => `/clipart/${enc(n)}`),
    people: () => thumbRow("Фото людей", "people", assets.people, (f) => `/people/${enc(f)}?w=192&h=240&tone=bw`),
    footage: () => `<h4><span>Свои кадры · ${count.footage}</span><span class="mat-btns"><button data-dir="footage">📂 Папка</button></span></h4>` +
      `<div class="hint" style="margin-top:0">Добавьте свои видео и фото в эту папку. Используйте описательные имена файлов, например «venice flood 1966.mp4».</div>`,
    memes: () => `<h4><span>Мемы · ${count.memes}</span><span class="mat-btns"><button data-dir="memes">📂 Папка</button></span></h4>` +
      `<div class="hint" style="margin-top:0">Назовите файл по персонажу и реакции, например «кот-в-шоке.png».</div>`,
    keys: () => `<div class="hint">Для доступа к видео и фото Pixabay получите бесплатный ключ на <b>pixabay.com/api/docs</b> → строка «key (required)». Без ключа — архивы Wikimedia Commons, Openverse, NASA.</div>` +
      (k.pixabay ? `<div class="hint">✅ Ключ Pixabay сохранён.</div>` : `<div class="err-box">Нет ключа Pixabay — будут только архивные кадры.</div>`) +
      `<div class="row"><input id="pixabayKey" placeholder="ключ Pixabay (12345678-abc…)" style="flex:1" autocomplete="off"><button id="pixabaySave">Сохранить ключ</button></div>`,
  };
  box.innerHTML = html[matTab]();
  if ($("pixabaySave")) $("pixabaySave").onclick = async () => {
    const key = $("pixabayKey").value.trim();
    if (!key) return;
    try { await api("/api/stock/keys", { pixabay: key }); await loadAssets(); }
    catch (e) { alert("Ключ не сохранён: " + e.message); }
  };
  bindDirs(box);
  bindMaterials(box);
}
async function loadAssets() { try { assets = await api("/api/assets"); } catch { assets = null; } renderAssets(); refreshMaterialArchive(); }
const bindDirs = (root) => root.querySelectorAll("button[data-dir]").forEach((b) => (b.onclick = () => api("/api/open-dir", { name: b.dataset.dir })));
