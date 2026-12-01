// Окно студии — шаг 5: склейка частей.
// ───────── склейка частей ─────────
let mt = [];
try { mt = JSON.parse(localStorage.getItem("motion-montage") || "[]"); } catch {}
const mtSave = () => { try { localStorage.setItem("motion-montage", JSON.stringify(mt)); } catch {} };
function mtRender() {
  const box = $("mtList");
  box.innerHTML = "";
  mt.forEach((it, i) => {
    const r = document.createElement("div");
    r.className = "row"; r.draggable = true;
    r.innerHTML = `<b>${i + 1}</b><span class="nm"></span><span class="du">${mmss(it.duration)}</span>`;
    r.querySelector(".nm").textContent = it.name;
    const btn = (txt, title, fn) => { const b = document.createElement("button"); b.textContent = txt; b.title = title; b.onclick = fn; r.appendChild(b); };
    btn("▲", "Выше", () => { if (i > 0) { [mt[i - 1], mt[i]] = [mt[i], mt[i - 1]]; mtSave(); mtRender(); } });
    btn("▼", "Ниже", () => { if (i < mt.length - 1) { [mt[i + 1], mt[i]] = [mt[i], mt[i + 1]]; mtSave(); mtRender(); } });
    btn("✕", "Убрать", () => { mt.splice(i, 1); mtSave(); mtRender(); });
    r.ondragstart = (e) => { e.dataTransfer.setData("text/mt-row", String(i)); r.classList.add("drag"); };
    r.ondragend = () => r.classList.remove("drag");
    r.ondragover = (e) => { if (e.dataTransfer.types.includes("text/mt-row")) e.preventDefault(); };
    r.ondrop = (e) => {
      const from = Number(e.dataTransfer.getData("text/mt-row"));
      if (Number.isNaN(from) || !e.dataTransfer.types.includes("text/mt-row")) return;
      e.preventDefault(); e.stopPropagation();
      const [it2] = mt.splice(from, 1); mt.splice(i, 0, it2); mtSave(); mtRender();
    };
    box.appendChild(r);
  });
  const total = mt.reduce((x, it) => x + it.duration, 0);
  $("mtTotal").textContent = mt.length ? `Частей: ${mt.length} · всего ~${mmss(total)}` : "Список пуст";
  $("mtGo").disabled = mt.length < 2;
}
async function mtAdd(ref, label) {
  const i = await api(`/api/clipinfo?ref=${encodeURIComponent(ref)}${label ? "&label=" + encodeURIComponent(label) : ""}`);
  mt.push({ ref: i.ref, name: i.name, duration: i.duration });
  mtSave(); mtRender();
}
async function mtAddFiles(files) {
  for (const f of files) {
    if (!/\.(mp4|mov|mkv|webm)$/i.test(f.name)) continue;
    $("mtTotal").textContent = `Добавляю ${f.name}…`;
    try {
      // файл из папки renders — берём его там, без загрузки
      const r = await fetch(`/api/clipinfo?ref=${encodeURIComponent(f.name)}`);
      if (r.ok && (await r.json()).size === f.size) { await mtAdd(f.name); continue; }
      const up = await fetch(`/api/montage-upload?name=${encodeURIComponent(f.name)}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: f }).then((x) => x.json());
      if (!up.ref) throw new Error(up.message || "не удалось загрузить");
      await mtAdd(up.ref, f.name);
    } catch (e) { alert(`${f.name}: ${e.message}`); }
  }
  mtRender();
}
{
  const dz = $("mtDrop"), sec = dz.closest("section");
  dz.onclick = () => $("mtFile").click();
  $("mtFile").onchange = (e) => mtAddFiles([...e.target.files]);
  // бросать можно в любое место шага 5: файлы из Проводника или строки из «Последние видео»
  const isRow = (e) => e.dataTransfer.types.includes("text/mt-row");
  sec.addEventListener("dragover", (e) => { if (isRow(e)) return; e.preventDefault(); dz.classList.add("over"); });
  sec.addEventListener("dragleave", (e) => { if (!sec.contains(e.relatedTarget)) dz.classList.remove("over"); });
  sec.addEventListener("drop", async (e) => {
    if (isRow(e)) return;
    e.preventDefault(); dz.classList.remove("over");
    const files = [...e.dataTransfer.files];
    if (files.length) return mtAddFiles(files);
    // ссылка на ролик студии (строка из списка видео): /renders/имя.mp4
    const ref = e.dataTransfer.getData("text/mt-ref") ||
      decodeURIComponent(((e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain") || "").match(/\/renders\/([^/?#\s]+\.mp4)/i) || [])[1] || "");
    if (ref) { try { await mtAdd(ref); } catch (err) { alert(err.message); } }
  });
  // файл, брошенный мимо полей, не должен открываться в браузере вместо студии
  document.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
  document.addEventListener("drop", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
  $("mtClear").onclick = () => { mt = []; mtSave(); mtRender(); };
  let mtId = null;
  $("mtCancel").onclick = () => mtId && api(`/api/montage/${mtId}/cancel`, {});
  $("mtGo").onclick = async () => {
    showMetrics("montageMetrics", null);
    $("mtErr").classList.add("hidden"); $("mtResult").classList.add("hidden");
    try {
      const r = await api("/api/montage", { refs: mt.map((x) => x.ref), trim: $("mtTrim").checked });
      mtId = r.id;
      $("mtGo").disabled = true; $("mtCancel").classList.remove("hidden"); $("mtProg").classList.remove("hidden");
      for (;;) {
        await new Promise((res) => setTimeout(res, 1500));
        const j = await api(`/api/montage/${mtId}`);
        showMetrics("montageMetrics", j.metrics);
        $("mtPct").textContent = j.progress + "%"; $("mtBar").style.width = j.progress + "%";
        $("mtStage").textContent = j.total ? `Склейка: ${mmss(j.total)} видео` : "Склейка…";
        if (j.status === "done") {
          $("mtStage").textContent = `Готово: ${j.name}.mp4`;
          $("mtVideo").src = j.url; $("mtDownload").href = j.url; $("mtDownload").download = j.name + ".mp4";
          $("mtSources").classList.toggle("hidden", !j.sourcesUrl); if (j.sourcesUrl) $("mtSources").href = j.sourcesUrl;
          $("mtResult").classList.remove("hidden"); loadHistory(); break;
        }
        if (j.status !== "running") { $("mtErr").textContent = j.status === "cancelled" ? "Отменено" : j.error; $("mtErr").classList.remove("hidden"); break; }
      }
    } catch (e) { $("mtErr").textContent = e.message; $("mtErr").classList.remove("hidden"); }
    $("mtCancel").classList.add("hidden"); mtRender();
  };
  mtRender();
}
