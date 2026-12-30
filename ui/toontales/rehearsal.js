// A temporary take has its own clock and controls. Keep the archive
// player on the same frame for a before and after comparison.
const el = (tag, attrs = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), attrs);
  node.append(...children);
  return node;
};

// Compare on the published film clock. A changed camera can start earlier
// than the old cut, even when the voice and the shot are identical.
function compareFrames(video, { from, count }) {
  const prev = el("button", { textContent: "−1 frame" });
  const next = el("button", { textContent: "+1 frame" });
  const out = el("output");
  const compare = el("button", { className: "compare", textContent: "Compare frames" });
  const draft = el("figcaption", { textContent: "Draft", hidden: true });
  const saved = el("video", { muted: true, playsInline: true, preload: "metadata" });
  const label = el("figcaption");
  const original = el("figure", { hidden: true }, label, saved);
  const pair = el("div", { className: "frames" }, el("figure", {}, draft, video), original);
  const nav = el("div", { className: "strip" }, out, prev, next, compare);
  let target;
  const ready = () => {
    if (original.hidden || saved.seeking || saved.readyState < 2 ||
        Math.floor(saved.currentTime * 24 + 1e-5) !== target) return;
    original.removeAttribute("aria-busy");
    label.textContent = "Published";
  };
  saved.onseeked = saved.onloadeddata = ready;
  saved.onerror = () => { label.textContent = "Published frame unavailable"; };
  const showOriginal = (frame) => {
    if (original.hidden) return;
    target = from + frame;
    // Never leave the previous image beside a different draft frame.
    original.setAttribute("aria-busy", "true");
    label.textContent = "Loading published frame…";
    if (!saved.hasAttribute("src")) saved.src = document.getElementById("video").src;
    saved.currentTime = (target + .5) / 24;
    ready();
  };
  const read = (t) => {
    const frame = Math.max(0, Math.min(count - 1, Math.floor(t * 24 + 1e-5)));
    out.textContent = "Frame " + (from + frame) + "  ·  " + ((from + frame) / 24).toFixed(2) + "s";
    prev.disabled = frame === 0;
    next.disabled = frame === count - 1;
    return frame;
  };
  const step = (d) => {
    video.pause();
    const n = Math.max(0, Math.min(count - 1, read(video.currentTime) + d));
    video.currentTime = (n + .5) / 24;
    showOriginal(n);
  };
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  compare.onclick = () => {
    const comparing = original.hidden;
    compare.textContent = comparing ? "Back to draft" : "Compare frames";
    original.hidden = draft.hidden = video.controls = !comparing;
    pair.classList.toggle("comparing", comparing);
    if (comparing) step(0);
  };
  video.onpause = video.onseeked = video.ontimeupdate = () => read(video.currentTime);
  read(0);
  return { pair, nav, prev, next };
}

export async function playDraft(base, shots, shot, label) {
  document.getElementById("video").pause();
  const abort = new AbortController();
  const title = el("h2", { id: "takeTitle", textContent: "Draft · Shot " + (shot + 1) });
  const close = el("button", { textContent: "Cancel" });
  const status = el("p", { role: "status", textContent: "Checking the scene and drawing the shot at 1080p…" });
  const dialog = el("dialog", { className: "take" }, el("div", { className: "strip" }, title, close), status);
  dialog.setAttribute("aria-labelledby", "takeTitle");
  document.body.append(dialog);
  dialog.showModal();
  const video = el("video", { controls: true, playsInline: true, preload: "auto" });
  let src;
  const closed = new Promise((resolve) => { dialog.onclose = resolve; });
  close.onclick = () => dialog.close();
  dialog.addEventListener("close", () => abort.abort(), { once: true });
  try {
    const r = await fetch(base + "/take", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ shots, shot }), signal: abort.signal });
    if (!r.ok) throw Error((await r.json().catch(() => ({}))).message || "Unable to draw this shot.");
    const info = JSON.parse(decodeURIComponent(r.headers.get("X-Clipseed-Take")));
    src = URL.createObjectURL(await r.blob());
    if (!dialog.open) return;
    status.textContent = (info.voiced ? "Narration only" : "Silent") + "  ·  24 fps  ·  " + info.count + " frames";
    video.src = src;
    video.onerror = () => { status.textContent = "This browser could not play the draft."; };
    const { pair, nav, prev, next } = compareFrames(video, info);
    dialog.append(pair, nav, el("p", { textContent: label }),
      ...info.notes.map((textContent) => el("p", { className: "note", textContent })));
    dialog.onkeydown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const button = { ",": prev, ".": next }[e.key];
      if (!button) return;
      e.preventDefault();
      e.stopPropagation();
      button.click();
    };
    close.textContent = "Close";
    await video.play().catch(() => {});
    await closed;
  } catch (e) {
    if (!abort.signal.aborted) {
      status.textContent = e.message;
      close.textContent = "Close";
      await closed;
    }
  } finally {
    video.pause();
    for (const player of dialog.querySelectorAll("video")) {
      player.removeAttribute("src");
      player.load();
    }
    if (src) URL.revokeObjectURL(src);
    dialog.remove();
  }
}
