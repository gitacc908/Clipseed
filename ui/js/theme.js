// Тема окна: светлая / тёмная / системная (как в Windows). Выбор — в localStorage, на <html> — data-theme (у системной его
// нет — работает prefers-color-scheme, ui/style.css). Скрипт подключён в <head>: окно сразу открывается в своей теме, без вспышки.
(() => {
  const KEY = "clipseed.appearance";
  const tool = new URLSearchParams(location.search).get("tool");
  if (parent !== window && ["account", "audio", "materials"].includes(tool)) {
    document.documentElement.dataset.tool = tool;
  }
  const get = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || "light"; }
    catch { return "light"; }
  };
  const apply = (t) => {
    if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
    else document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  };
  apply(get());
  document.addEventListener("DOMContentLoaded", () => {
    const box = document.getElementById("themeSwitch");
    if (!box) return;
    const mark = () => box.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.t === get()));
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      try { localStorage.setItem(KEY, JSON.stringify(b.dataset.t)); } catch { /* приватный режим — тема только до закрытия окна */ }
      apply(b.dataset.t);
      mark();
      box.closest("details").open = false;
    });
    mark();
  });
})();
