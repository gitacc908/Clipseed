// Окно студии — версия программы и обновление.
// ───── версия программы и обновление из папки на Google Диске (server/update.js) ─────
let upd = null;
function updShow(html, kind = "") {
  const b = $("updBox");
  b.hidden = !html; b.className = "upd-box " + kind; b.innerHTML = html || "";
}
async function updCheck(force = false) {
  try { upd = await api("/api/version" + (force ? "?check=1" : "")); } catch { return; }
  const btn = $("updBtn");
  if (upd.disabled) {
    btn.hidden = true; btn.disabled = true;
    $("updVer").textContent = `Version ${upd.current} · updates disabled`;
    $("updVer").title = upd.reason || "Updates are disabled";
    updShow("");
    return;
  }
  btn.hidden = upd.dev; // рабочая копия с git обновляется через git
  btn.disabled = !upd.available;
  btn.className = upd.available ? "ready" : "";
  btn.textContent = upd.recoveryRequired ? "↶ Восстановить студию" : upd.retry ? `↻ Повторить обновление ${upd.latest}` : upd.available ? `⬇ Обновить до ${upd.latest}` : "Обновить";
  btn.title = upd.available ? (upd.notes || []).join("\n") : upd.error || (upd.noRelease ? "Релиз пока не опубликован" : "У вас последняя версия");
  $("updVer").textContent = `версия ${upd.current}` + (upd.dev ? " · git" : upd.error ? " · обновления недоступны" : upd.noRelease ? " · релиз пока не опубликован" : upd.available ? "" : " · последняя");
  $("updVer").title = upd.error ? `${upd.error}. Нажмите, чтобы проверить ещё раз.` : "Проверить обновления ещё раз";
  // итог прошлого обновления — один раз
  const last = upd.last;
  let seen = ""; try { seen = localStorage.getItem("motion-upd-seen") || ""; } catch {}
  if (last?.at && last.at !== seen) {
    try { localStorage.setItem("motion-upd-seen", last.at); } catch {}
    if (last.ok) updShow(`✅ Студия обновлена: ${esc(last.from)} → ${esc(last.version)}.` + (upd.latest === upd.current && upd.notes?.length ? `<ul>${upd.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""), "ok");
    else updShow(`⚠ Обновление ${esc(last.from)} → ${esc(last.version || "?")} не завершено:<ul>${(last.notes || []).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`, "bad");
  }
  if (upd.recoveryRequired) updShow("⚠ Обновление прервано. Нажмите «Восстановить студию», чтобы вернуть сохранённые файлы прежней версии.", "bad");
}
async function updRun() {
  if (upd?.disabled || !upd?.available) return;
  const notes = (upd.notes || []).map((n) => "• " + n).join("\n");
  const recovery = !!upd.recoveryRequired, before = upd.last?.at || "";
  if (!confirm(recovery ? "Восстановить прежнюю версию студии из сохранённой копии? Студия перезапустится, материалы и ролики останутся."
    : `Обновить студию до версии ${upd.latest}?\n\n${notes ? "Что нового:\n" + notes + "\n\n" : ""}Студия перезапустится. При смене зависимостей установка может занять несколько минут. Ваши материалы и ролики останутся.`)) return;
  try { await api(recovery ? "/api/update/recover" : "/api/update", { version: upd.latest }); } catch (e) { updShow("⚠ " + esc(e.message), "bad"); return; }
  $("updBtn").disabled = true;
  const tick = async () => {
    try {
      const s = await api("/api/update/status");
      if (s.error) { updShow("⚠ " + esc(s.error), "bad"); $("updBtn").disabled = false; return; }
      if (s.installation?.recoveryRequired) {
        upd.recoveryRequired = true; $("updBtn").disabled = false; $("updBtn").textContent = "↶ Восстановить студию";
        updShow("⚠ Обновление прервано. Можно восстановить прежнюю версию сохранённой копией.", "bad"); return;
      }
      // После отката версия снова старая: ждём итог операции, а не только номер новой версии.
      if (s.last?.at && s.last.at !== before && !s.installation) { location.reload(); return; }
      updShow(`⏳ ${esc(s.stage || (recovery ? "Восстанавливаю студию…" : "Устанавливаю и проверяю новую версию…"))}${s.progress ? ` ${s.progress}%` : ""}`);
    } catch {
      updShow("⏳ Студия перезапускается — не закрывайте окно…");
    }
    setTimeout(tick, 1500);
  };
  tick();
}
$("updBtn").addEventListener("click", updRun);
$("updVer").addEventListener("click", () => updCheck(true));
