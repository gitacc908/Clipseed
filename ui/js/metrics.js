// Расклад времени обычной сборки и склейки; все подписи отчёта выводятся как текст.
function metricTime(ms) {
  const value = Number(ms), seconds = Number.isFinite(value) ? Math.max(0, value) / 1000 : 0, rounded = Math.round(seconds);
  return seconds < 60 ? `${seconds.toFixed(seconds < 10 ? 1 : 0)} с` : `${Math.floor(rounded / 60)} мин ${rounded % 60} с`;
}
function showMetrics(id, report) {
  const box = $(id); if (!box) return;
  box.hidden = !report; if (!report) return;
  const summary = box.querySelector("summary"), body = box.querySelector(".metrics-body");
  summary.textContent = "Время по этапам" + (report.activeMs != null ? " · " + metricTime(report.activeMs) : "");
  body.replaceChildren();
  const table = document.createElement("table"), tbody = document.createElement("tbody"); table.appendChild(tbody);
  const states = { running: "идёт", error: "ошибка", cancelled: "отменено", timed_out: "таймаут", interrupted: "прервано" };
  for (const stage of report.stages || []) {
    const row = document.createElement("tr"), name = document.createElement("td"), time = document.createElement("td");
    if (stage.parent) row.className = "metric-detail";
    name.textContent = stage.label + (stage.parallel ? " · параллельно" : "") + (states[stage.status] ? ` (${states[stage.status]})` : "");
    time.textContent = metricTime(stage.durationMs); row.append(name, time); tbody.appendChild(row);
  }
  body.appendChild(table);
  const note = document.createElement("p"); note.className = "hint";
  note.textContent = (report.queueMs >= 1000 ? `Ожидание очереди: ${metricTime(report.queueMs)}. ` : "") + "Вложенные и параллельные этапы входят в общее время.";
  if (report.counters?.ttsHit != null || report.counters?.ttsMiss != null) note.textContent += ` Озвучка: готовых абзацев из прошлых сборок — ${report.counters.ttsHit || 0}, без кэша — ${report.counters.ttsMiss || 0}.`;
  if (report.persistence === "error") note.textContent += " Замеры не удалось сохранить на диск.";
  if (report.persistence === "pending") note.textContent += " Сохранение замеров ещё выполняется.";
  body.appendChild(note);
  if (report.finishedAt && report.persistence === "local" && /^\/api\/metrics\/\d{13}-[a-f0-9-]{36}\.json$/.test(report.reportUrl || "")) {
    const link = document.createElement("a"); link.href = report.reportUrl; link.textContent = "Скачать замеры"; link.download = ""; body.appendChild(link);
  }
}
