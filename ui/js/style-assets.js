// Окно студии — «Материалы» по стилю: картинки и клипы выбранного стиля (server/style-assets.js).
// Просмотр, убрать (можно вернуть на вкладке «Убранные»), добавить в наборы, из которых сценарист выбирает по имени:
// свою картинку или новую по описанию. Пункт «Общие материалы» показывает прежние вкладки (ui/js/materials.js).
let assetStyles = [], assetStyle = "", styleShown = null, styleTab = "", styleNote = null, styleBusy = false;
const showsStyleAssets = () => !!assetStyle;
const saUrl = (...parts) => "/api/style-assets/" + parts.map(encodeURIComponent).join("/");
const saSay = (text) => (window.StudioI18n ? StudioI18n.translate(text) : text); // ошибка сервера: перевести, если она из этого окна
const saSlug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 31);
const SA_ASPECT = { "3:4": "Вертикальная 3:4", "1:1": "Квадрат 1:1", "4:3": "Горизонтальная 4:3" };

async function initStyleAssets() {
  try { assetStyles = (await api("/api/style-assets")).styles; }
  catch {
    // окно новее запущенного сервера: старые вкладки остаются, но причина видна
    $("matStyleRow").innerHTML = `<div class="err-box">Материалы по стилям появятся после перезапуска студии.</div>`;
    $("matStyleRow").hidden = false;
    return;
  }
  const ru = document.documentElement.lang === "ru", select = $("matStyle");
  select.innerHTML = assetStyles.map((s) => `<option value="${esc(s.id)}">${esc(ru ? s.name : s.label)}</option>`).join("") +
    `<option value="">${esc(saSay("Общие материалы"))}</option>`;
  select.value = assetStyle;
  select.onchange = () => showAssetStyle(select.value);
  $("matStyleRow").hidden = false;
  $("saView").onclick = (e) => { if (e.target === $("saView") || e.target.closest(".sa-close")) $("saView").close(); };
  // Esc закрывает просмотр, а не всё окно материалов
  $("saView").onkeydown = (e) => { if (e.key === "Escape") { e.preventDefault(); $("saView").close(); } };
  $("saView").onclose = () => ($("saViewMedia").innerHTML = "");
}
/** Показать материалы стиля; пустой или незнакомый id — общие материалы. */
async function showAssetStyle(id) {
  assetStyle = assetStyles.some((s) => s.id === id) ? id : "";
  $("matStyle").value = assetStyle;
  $("matsBox").classList.toggle("by-style", !!assetStyle);
  styleTab = ""; styleNote = null; styleShown = null;
  if (!assetStyle) return renderAssets();
  $("assets").innerHTML = `<div class="hint">⏳ Загружаю материалы стиля…</div>`;
  $("matTabs").innerHTML = "";
  await loadStyleAssets();
}
async function loadStyleAssets() {
  const id = assetStyle;
  let data;
  try { data = await api(saUrl(id)); } catch (e) { data = { style: id, groups: [], removed: [], error: saSay(e.message) }; }
  if (id !== assetStyle) return;
  styleShown = data;
  renderStyleAssets();
}

function saTile(item, base, tools) {
  return `<figure class="sa-item" data-id="${esc(item.id)}">
    <button type="button" class="sa-pic" title="Открыть"><img loading="lazy" src="${base}/thumb?v=${item.v || 0}" alt="">${item.video ? `<span class="sa-play">▶</span>` : ""}</button>
    <div class="sa-cap">${item.title ? `<b data-no-i18n>${esc(item.title)}</b>` : ""}${(item.tags || []).map((t) => `<i>${esc(t)}</i>`).join("")}${item.text ? `<small data-no-i18n title="${esc(item.text)}">${esc(item.text)}</small>` : ""}</div>
    ${tools}</figure>`;
}
function saAddForm(group) {
  const aspects = group.add.aspects;
  return `<div class="sa-add" id="saAdd" hidden>
    <div class="sa-fields"><label>Имя<input id="saId" maxlength="31" autocomplete="off" placeholder="${group.id === "props" ? "oat-bowl" : "hip-thrust"}" data-no-i18n></label>
      <label>Описание для сценариста<input id="saText" maxlength="90" autocomplete="off"></label></div>
    <label>Что нарисовать<textarea id="saPrompt" maxlength="600" rows="3"></textarea></label>
    <div class="sa-actions">${aspects.length > 1 ? `<select id="saAspect" aria-label="Формат">${aspects.map((a) => `<option value="${a}">${SA_ASPECT[a]}</option>`).join("")}</select>` : ""}
      <button type="button" id="saDraw">🎨 Нарисовать</button><button type="button" id="saPick">⬆ Загрузить свою картинку</button>
      <input type="file" id="saFile" accept=".jpg,.jpeg,.png,.webp,image/*" hidden><button type="button" id="saCancel">Отмена</button></div>
    <div class="hint">${group.add.provider === "muapi" ? "Платный сервис MuAPI нарисует картинку." : "Картинку нарисует Codex."}</div>
    <div class="hint">Сценарист выбирает картинку по имени и описанию. Новые рисунки проходят проверку. Для своей картинки поле «Что нарисовать» не нужно.</div>
  </div>`;
}
function saNoteHtml() {
  const n = styleNote;
  if (!n) return "";
  if (n.kind === "error") return `<div class="err-box"><span data-no-i18n>${esc(n.text)}</span></div>`;
  if (n.kind === "busy") return `<div class="hint">${esc(n.text)}</div>`;
  if (n.kind === "removed") return `<div class="hint sa-note"><span>Убрано:</span> <b data-no-i18n>${esc(n.title)}</b> <button type="button" id="saUndo">↶ Вернуть</button></div>`;
  return `<div class="hint sa-note"><span>✅ Добавлено:</span> <b data-no-i18n>${esc(n.title)}</b>${n.warning ? ` <span>Замечание проверки:</span> <span data-no-i18n>${esc(n.warning)}</span>` : ""}</div>`;
}

function renderStyleAssets() {
  const data = styleShown, box = $("assets");
  if (!data || !assetStyle) return;
  const { groups, removed } = data;
  if (!(styleTab === "removed" && removed.length) && !groups.some((g) => g.id === styleTab)) styleTab = groups[0]?.id || "";
  const tab = (id, title, n) => `<button type="button" data-tab="${esc(id)}" aria-pressed="${id === styleTab}" class="${id === styleTab ? "on" : ""}">${esc(title)} · ${n}</button>`;
  $("matTabs").innerHTML = groups.map((g) => tab(g.id, g.title, g.items.length)).join("") + (removed.length ? tab("removed", "Убранные", removed.length) : "");
  $("matTabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
    styleTab = b.dataset.tab; styleNote = null;
    renderStyleAssets();
    $("matTabs").querySelector("[aria-pressed='true']")?.focus({ preventScroll: true });
  }));
  if (data.error) { box.innerHTML = `<div class="err-box"><span data-no-i18n>${esc(data.error)}</span></div>`; return; }
  const style = data.style;
  if (styleTab === "removed") {
    box.innerHTML = `<h4><span>Убранные · ${removed.length}</span><span class="mat-btns"><button type="button" id="saEmpty">Удалить все навсегда</button></span></h4>
      <div class="hint" style="margin-top:0">Убранные материалы в роликах не используются. Их можно вернуть на место или удалить навсегда.</div>${saNoteHtml()}
      <div class="sa-grid">${removed.map((item) => saTile({ ...item, tags: [item.group] }, saUrl(style, "removed", item.id),
        `<span class="tools"><button type="button" data-act="restore" title="Вернуть на место">↶</button><button type="button" data-act="erase" title="Удалить навсегда">✖</button></span>`)).join("")}</div>`;
  } else {
    const group = groups.find((g) => g.id === styleTab);
    if (!group) { box.innerHTML = `<div class="empty">У этого стиля пока нет материалов.</div>`; return; }
    box.innerHTML = `<h4><span><span${/[а-яё]/i.test(group.title) ? "" : " data-no-i18n"}>${esc(group.title)}</span> · ${group.items.length}</span>${group.add ? `<span class="mat-btns"><button type="button" id="saAddBtn">＋ Добавить</button></span>` : ""}</h4>
      <div class="hint" style="margin-top:0">${esc(group.note)}</div>${group.add ? saAddForm(group) : ""}${saNoteHtml()}
      <div class="sa-grid ${group.shape || ""}">${group.items.map((item) => saTile(item, saUrl(style, "file", group.id, item.id), item.locked
        ? `<span class="sa-lock" title="${esc(item.locked)}">🔒</span>`
        : `<span class="tools"><button type="button" data-act="remove" title="Убрать (можно вернуть)">🗑</button></span>`)).join("") || `<div class="empty">Пока пусто.</div>`}</div>`;
    if (group.add) bindStyleAdd(group);
  }
  bindStyleTiles(box, style);
}

function bindStyleTiles(box, style) {
  const removedTab = styleTab === "removed";
  const list = removedTab ? styleShown.removed : styleShown.groups.find((g) => g.id === styleTab)?.items || [];
  const base = (id) => (removedTab ? saUrl(style, "removed", id) : saUrl(style, "file", styleTab, id));
  box.querySelectorAll(".sa-item").forEach((tile) => {
    const item = list.find((i) => i.id === tile.dataset.id), url = base(item.id), pic = tile.querySelector(".sa-pic");
    pic.onclick = () => {
      const v = "?v=" + (item.v || 0);
      $("saViewMedia").innerHTML = item.video
        ? `<video src="${url}/video${v}" poster="${url}/thumb${v}" controls loop autoplay muted playsinline></video>` : `<img src="${url}/image${v}" alt="">`;
      $("saViewTitle").textContent = item.title || "";
      $("saViewText").textContent = item.text || "";
      $("saView").showModal();
    };
    if (item.video) {
      // клип играет в плитке под курсором
      pic.onpointerenter = (e) => {
        if (e.pointerType !== "mouse" || pic.querySelector("video")) return;
        const clip = document.createElement("video");
        Object.assign(clip, { src: url + "/video?v=" + (item.v || 0), muted: true, loop: true, playsInline: true });
        pic.append(clip);
        clip.play().catch(() => clip.remove());
      };
      pic.onpointerleave = () => pic.querySelector("video")?.remove();
    }
    tile.querySelectorAll("button[data-act]").forEach((b) => (b.onclick = () => styleAssetAction(b.dataset.act, item)));
  });
  if ($("saUndo")) $("saUndo").onclick = () => styleAssetAction("restore", { id: styleNote.id });
  if ($("saEmpty")) $("saEmpty").onclick = () => styleAssetAction("empty");
}

async function styleAssetAction(act, item) {
  if (styleBusy) return;
  const style = assetStyle, call = async (url, method) => {
    const r = await fetch(url, { method });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || r.statusText);
    return r.json();
  };
  styleBusy = true;
  try {
    if (act === "remove") {
      const r = await call(saUrl(style, "items", styleTab, item.id), "DELETE");
      styleNote = { kind: "removed", id: r.removed, title: item.title || item.text.slice(0, 60) };
    } else if (act === "restore") {
      await call(saUrl(style, "removed", item.id, "restore"), "POST");
      styleNote = null;
    } else if (act === "erase") {
      if (!confirm("Удалить этот материал навсегда? Вернуть его будет нельзя.")) return;
      await call(saUrl(style, "removed", item.id), "DELETE");
    } else if (act === "empty") {
      if (!confirm("Удалить все убранные материалы этого стиля навсегда? Вернуть их будет нельзя.")) return;
      await call(saUrl(style, "removed"), "DELETE");
    }
  } catch (e) { styleNote = { kind: "error", text: saSay(e.message) }; }
  finally { styleBusy = false; }
  if (style === assetStyle) await loadStyleAssets();
}

function bindStyleAdd(group) {
  const form = $("saAdd"), style = assetStyle;
  $("saAddBtn").onclick = () => { form.hidden = !form.hidden; if (!form.hidden) $("saId").focus(); };
  $("saCancel").onclick = () => (form.hidden = true);
  $("saId").onchange = () => ($("saId").value = saSlug($("saId").value));
  const fields = () => {
    const id = saSlug($("saId").value), description = $("saText").value.trim();
    $("saId").value = id;
    if (id.length < 2 || !/^[a-z]/.test(id)) throw new Error("Имя: латинские буквы, цифры и дефис, например hip-thrust.");
    if (!description) throw new Error("Добавьте короткое описание: по нему сценарист выбирает картинку.");
    return { id, description };
  };
  const add = async (text, work) => {
    if (styleBusy) return;
    let request;
    try { request = fields(); } catch (e) { alert(e.message); return; }
    styleBusy = true;
    form.querySelectorAll("button, input, textarea, select").forEach((el) => (el.disabled = true));
    form.querySelector(".hint").textContent = text;
    try {
      const r = await work(request);
      styleNote = { kind: "added", title: r.id, warning: r.warning };
    } catch (e) { styleNote = { kind: "error", text: saSay(e.message) }; }
    styleBusy = false;
    if (style === assetStyle) await loadStyleAssets();
  };
  $("saDraw").onclick = () => {
    const prompt = $("saPrompt").value.trim();
    if (prompt.length < 20) { alert("Опишите, что нарисовать: от 20 знаков."); return; }
    add("⏳ Рисую и проверяю картинку. Окно можно не закрывать.", (request) =>
      api(saUrl(style, "draw", group.id), { ...request, prompt, aspect: $("saAspect")?.value }));
  };
  $("saPick").onclick = () => { try { fields(); $("saFile").click(); } catch (e) { alert(e.message); } };
  $("saFile").onchange = () => {
    const file = $("saFile").files[0];
    if (!file) return;
    const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    add("⏳ Загружаю и проверяю картинку…", async ({ id, description }) => {
      const r = await fetch(saUrl(style, "upload", group.id) + `?id=${encodeURIComponent(id)}&description=${encodeURIComponent(description)}&ext=${encodeURIComponent(ext)}`, { method: "POST", body: file });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || r.statusText);
      return j;
    });
  };
}
