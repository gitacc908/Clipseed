// The video and its timeline always refer to the archived version.
// Drafts are drawn separately until Studio publishes a new export.
import { artCard, replaceImage } from "./art.js";
import { frameReview, inspectCut } from "./review.js";
import { movement } from "./movement.js";
import { playDraft } from "./rehearsal.js";
import { readDraft, saveDraft } from "./draft.js";
const byId = (id) => document.getElementById(id), make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const saved = (() => { try { return JSON.parse(localStorage.getItem("clipseed.appearance")) ?? "light"; } catch { return "light"; } })();
document.documentElement.dataset.theme = saved === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : saved;
async function api(url, body) { const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}), d = await r.json().catch(() => ({})); if (!r.ok) throw Error(d.message || d.error || "Studio did not answer."); return d; }
const say = (text) => { byId("message").textContent = text; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const style = new URLSearchParams(location.search).get("style") === "lifearc" ? "lifearc" : "toontales";
const styleName = style === "lifearc" ? "Life Arc" : "Toon Tales";
document.title = styleName + " · Cast & shots";
document.querySelector("h1").textContent = document.title;
let id, film, board, original, busy = false;
const changed = new Set(), artwork = new Set();
const draft = byId("draft");
const reportDraft = (error = "") => {
  draft.hidden = !error && !artwork.size && !changed.size;
  draft.classList.toggle("error", !!error);
  draft.textContent = error || "Saved in this browser · " + changed.size + " shots · " + artwork.size + " art changes · The player shows the published film.";
};
function remember() {
  if (film.style !== "lifearc") return;
  try {
    saveDraft(id, board, changed, artwork);
    reportDraft();
  } catch {
    reportDraft("This browser could not save your last change. Render the draft before leaving this page.");
  }
}
window.addEventListener("beforeunload", (e) => {
  if (style === "lifearc" && (busy || draft.classList.contains("error"))) {
    e.preventDefault();
    e.returnValue = true;
  }
});
const base = () => "/api/toontales/films/" + id;
const paint = () => {
  byId("render").hidden = (!changed.size && !artwork.size) || !film.canRemake;
  byId("render").disabled = busy;
  document.querySelectorAll(".shot").forEach((el, i) => {
    el.classList.toggle("changed", changed.has(i));
    const revert = el.querySelector(".restore");
    if (revert) revert.hidden = !changed.has(i);
  });
  document.querySelectorAll(".shot button, .shot input, .shot select, .asset button, .asset textarea, #films")
    .forEach((b) => (b.disabled = busy));
};
async function picture(request) {
  const r = await fetch(base() + "/picture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
  if (!r.ok) throw Error((await r.json().catch(() => ({}))).message || "The picture could not be drawn.");
  return URL.createObjectURL(await r.blob());
}
async function redraw(n, image) { replaceImage(image, await picture({ shots: board, shot: n })); }
async function waitForDraft(task) {
  while (task.status === "running") {
    await wait(1500);
    task = await api("/api/claude/write/" + task.id);
    say(task.stage);
  }
  if (task.status !== "done") throw Error(task.error || "The draft was not changed.");
  return shotsIn(task.code);
}

function asset(kind, which) {
  const key = kind === "model" ? "props" : "sets";
  const initial = base() + "/" + kind + "s/" + encodeURIComponent(which) + ".jpg";
  if (film.style !== "lifearc") return make("figure", {}, make("img", { src: initial, alt: which, loading: "lazy" }), make("figcaption", { textContent: which }));
  const source = original[0].film[key][which];
  return artCard({
    kind, id: which, original: source, initial, editable: film.canRemake, work,
    recovered: artwork.has(key + "/" + which) ? board[0].film[key][which] : null,
    preview: async (what, shots = board) => ({ url: await picture({ shots, what, which }), asset: shots[0].film[key][which] }),
    revise: async (notes) => waitForDraft(await api(base() + "/asset", { shots: board, kind, which, notes })),
    adopt: (next) => {
      board[0].film[key][which] = structuredClone(next);
      const name = key + "/" + which;
      if (next === source) artwork.delete(name); else artwork.add(name);
      remember();
      // Clear old draft pictures. A shot can also be framed by an object
      // which does not appear in the text of that particular paragraph.
      document.querySelectorAll(".shot img").forEach((image, n) => {
        if (!image.src.startsWith("blob:")) return;
        replaceImage(image, base() + "/shots/" + n + ".jpg");
        image.closest(".shot").querySelector(".cutNotes").textContent = "Published frames · check draft to see changes";
      });
      paint();
    },
  });
}
async function work(text, fn) { if (busy) return; busy = true; paint(); say(text); try { say((await fn()) || ""); } catch (e) { say(e.message); } finally { busy = false; paint(); } }
/** The storyboard inside scene code Studio returns: the array literal is plain JSON. */
const shotsIn = (code) => JSON.parse(code.slice(code.indexOf("ToonShot[] = ") + 13, code.indexOf(";\nexport const Scene")));

function shotCard(s, n) {
  const image = make("img", { src: `${base()}/shots/${n}.jpg`, alt: `The views of shot ${n + 1}`, loading: "lazy" }), views = make("div", { className: "views" }), ask = make("input", { placeholder: "What should change in this shot?", ariaLabel: `Change for shot ${n + 1}` });
  const life = film.style === "lifearc";
  const coverage = make("div", { className: "coverage" });
  const hold = make("input", { type: "checkbox", checked: !!board[n].keepViews });
  const notes = make("p", { className: "cutNotes" });
  if (life) {
    const cuts = s.cuts ?? [];
    const count = new Set(cuts.map((c) => c.view)).size;
    notes.textContent = count ? `Published cut · ${count} of ${s.views.length} proposed views` : "Proposed views";
    if (changed.has(n) || artwork.size) notes.textContent = "Published frames · check draft to see changes";
    const links = make("div", { className: "cutLinks" });
    for (const c of cuts) links.append(make("button", {
      textContent: "View " + (c.view >= 0 ? c.view + 1 : "auto") + " · " + c.t.toFixed(2) + "s",
      title: "Inspect this cut in the published film", onclick: () => inspectCut(c.t),
    }));
    coverage.append(notes, links, make("label", {}, hold, "Keep every timed view"));
  }
  async function change(apply) {
    const before = structuredClone(board[n]);
    try {
      apply(board[n]);
      await redraw(n, image);
      changed.add(n);
      remember();
      notes.textContent = "Draft · render to update the player";
      controls();
    } catch (e) {
      board[n] = before;
      controls();
      throw e;
    }
    return "Preview updated. The player shows the last render.";
  }
  hold.onchange = () => work("Checking the new timing…", () => change((shot) => {
    if (hold.checked) shot.keepViews = true;
    else delete shot.keepViews;
  }));
  const acting = life && film.canRemake && movement({
    read: () => board[n], marks: s.marks, moods: film.moods,
    apply: (edit, done) => work("Checking movement…", async () => {
      try {
        const result = await change(edit);
        done();
        return result;
      } catch (e) {
        done(e.message);
        throw e;
      }
    }),
  });
  const controls = () => {
    if (acting) acting.refresh();
    hold.checked = !!board[n].keepViews;
    views.replaceChildren(...board[n].views.map((v, k) => {
      const pick = (key, list, empty) => {
        const el = make("select", { ariaLabel: `${key} of view ${k + 1}` },
          ...(empty ? [make("option", { value: "", textContent: empty })] : []),
          ...list.map((x) => make("option", { value: x, textContent: x })));
        el.value = v[key] ?? "";
        el.onchange = () => work("Drawing the shot…", () => change((shot) => {
          if (el.value) v[key] = el.value;
          else delete v[key];
          delete v.fix;
          if (life) {
            shot.keepViews = true;
            if (key === "size" && !["wide", "full"].includes(v.size)) delete v.silhouette;
          }
        }));
        return el;
      };
      const used = s.cuts?.filter((c) => c.view === k);
      const timing = !changed.has(n) && s.cuts?.length
        ? used?.length ? used.map((c) => c.d.toFixed(2) + "s").join(" + ") : "unused"
        : "";
      const cue = board[n].cues.find((c) => c.id === v.on)?.phrase;
      const title = `${k + 1}. ${v.of.join(", ")}${cue ? ` on “${cue}”` : ""}`;
      const caption = [v.study && "model study", v.silhouette && "silhouette", v.graphic?.text].filter(Boolean).join(" · ");
      return make("label", { className: timing === "unused" ? "unused" : "" },
        make("span", { textContent: title }), ...(timing ? [make("strong", { textContent: timing })] : []),
        ...(v.study ? [] : [pick("size", film.sizes)]),
        pick("angle", film.angles.filter((a) => a !== "auto"), "best angle"),
        ...(life ? [pick("move", ["still", "push", "pull", "orbit", "track", "rise", "sink", "handheld", "snap"], "best move")] : []),
        caption);
    }));
  };
  const go = make("button", { textContent: "Stage it again" });
  go.onclick = () => work("Staging shot " + (n + 1) + " again…", async () => {
    const next = await waitForDraft(await api(base() + "/shots/" + n, { notes: ask.value, shots: board }));
    await change(() => { board[n] = next[n]; });
    ask.value = "";
    return "The film still has the old shot. Render it to see the change.";
  });
  const restore = make("button", { className: "restore", textContent: "Restore shot", hidden: true });
  restore.onclick = () => {
    const assets = board[0].film;
    board[n] = structuredClone(original[n]);
    board[0].film = assets;
    changed.delete(n);
    remember();
    const li = image.closest(".shot");
    if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src);
    li.replaceWith(shotCard(s, n));
    paint();
    say("Restored shot " + (n + 1) + ".");
  };
  const preview = make("button", { className: "playDraft", textContent: "Play draft" });
  preview.onclick = () => work("Drawing a draft…", () => playDraft(base(), board, n, s.text));
  const check = make("button", { textContent: "Check draft" });
  check.onclick = () => work("Checking artwork and timing…", async () => {
    await redraw(n, image);
    notes.textContent = "Draft preview · the player shows the published film";
  });
  controls(); const play = make("button", { textContent: life ? "Play original" : "Play" }); play.onclick = () => { const v = byId("video"); v.currentTime = s.cuts?.length ? Math.ceil(24 * s.cuts[0].t - 1e-6) / 24 : s.start || 0; v.play(); v.scrollIntoView({ behavior: "smooth", block: "center" }); };
  return make("li", { className: "shot" }, make("h3", { textContent: `${n + 1}. ${s.chapter ? s.chapter + " / " : ""}${s.title} · ${s.set}` }), make("p", { textContent: s.text }), image, ...s.notes.map((t) => make("p", { className: "note", textContent: t })), ...(film.canRemake ? [...(life ? [coverage] : []), views, ...(acting ? [acting.details] : []), make("div", { className: "ask" }, ask, go, ...(life ? [check, preview, restore] : []), play)] : [play]));
}
async function open(next, initialFrame = 0) {
  const path = "/api/toontales/films/" + next;
  byId("films").disabled = true;
  say("Opening the film…");
  try {
    [film, board] = await Promise.all([api(path), api(path + "/board")]);
  } catch (e) {
    if (id) byId("films").value = id;
    throw e;
  } finally {
    byId("films").disabled = busy;
  }
  for (const im of document.querySelectorAll("#film img")) if (im.src.startsWith("blob:")) URL.revokeObjectURL(im.src);
  id = next; changed.clear(); artwork.clear();
  const query = new URLSearchParams({ style, job: id });
  if (style === "lifearc" && Number.isSafeInteger(initialFrame) && initialFrame > 0) query.set("frame", initialFrame);
  history.replaceState(null, "", "?" + query);
  byId("title").textContent = film.title; byId("motif").textContent = film.motif; byId("video").src = film.video;
  original = structuredClone(board);
  const direction = film.style === "lifearc" && original[0]?.film?.lifeDirection;
  const notes = byId("visualNotes");
  notes.hidden = !direction;
  notes.open = false;
  notes.querySelector("p").textContent = direction || "";
  reportDraft();
  if (film.style === "lifearc" && film.canRemake) {
    try {
      board = readDraft(id, board, changed, artwork);
      reportDraft();
    } catch {
      reportDraft("Could not load local changes. Showing the published version.");
    }
  }
  frameReview(film, id, initialFrame);
  byId("cast").replaceChildren(...film.cast.map((c) => make("li", { textContent: `${c.id}: ${c.species}, ${c.age}${c.voice ? `. Voice: ${c.voice}` : ""}` }))); byId("castPicture").src = base() + "/cast.jpg";
  byId("propPanel").hidden = !film.models?.length;
  byId("models").replaceChildren(...(film.models ?? []).map(({ id }) => asset("model", id)));
  byId("sets").replaceChildren(...film.sets.map((id) => asset("set", id)));
  byId("shots").replaceChildren(...film.shots.map(shotCard));
  const nav = byId("jump");
  nav.hidden = !film.shots.some((q) => q.notes.length || q.chapter);
  nav.replaceChildren(make("option", { value: "", textContent: "Jump to a chapter or review note" }),
    ...film.shots.flatMap((s, index) => s.notes.length || s.chapter ? [make("option", {
      value: String(index), textContent: (index + 1) + ". " + (s.chapter || s.title) + (s.notes.length ? " · review" : ""),
    })] : []));
  nav.onchange = () => {
    if (nav.value) byId("shots").children[Number(nav.value)]?.scrollIntoView({ block: "start" });
    nav.value = "";
  };
  byId("film").hidden = false; say(""); paint();
}
byId("films").onchange = (e) => open(e.target.value).catch((x) => say(x.message));
byId("render").onclick = () => work("Rendering the changed film…", async () => { const { id: job } = await api("/api/render", await api(base() + "/request", { shots: board })); let j; do { await wait(1500); j = await api("/api/jobs/" + job); say(`${j.stage || "Rendering"} ${Math.round(j.progress || 0)}%`); } while (["running", "queued"].includes(j.status)); if (j.status !== "done") throw Error(j.error || "The render stopped.");
  if (style === "lifearc") {
    try { saveDraft(id, board, new Set(), new Set()); } catch { /* Storage is unavailable. */ }
  }
  await list(job); return "The changed film is ready."; });
async function list(want, initialFrame = 0) {
  const films = await api("/api/toontales/films?style=" + style);
  byId("films").replaceChildren(...films.map((f) => make("option", { value: f.jobId, textContent: f.name })));
  if (!films.length) return say("Choose " + styleName + " under Long form in Studio to make your first film.");
  const pick = films.find((f) => f.jobId === want) ?? films[0];
  byId("films").value = pick.jobId;
  await open(pick.jobId, pick.jobId === want ? initialFrame : 0);
}
const entry = new URLSearchParams(location.search);
list(entry.get("job"), Number(entry.get("frame"))).catch((e) => say(e.message));
