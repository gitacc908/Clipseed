// Cast, sets and shots of a finished Toon Tales film; one shot can be staged again or given other cameras, then the film is
// rendered through Studio's normal render. Only the changed shot and what follows it in its scene is drawn again.
const byId = (id) => document.getElementById(id), make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const saved = (() => { try { return JSON.parse(localStorage.getItem("clipseed.appearance")) ?? "light"; } catch { return "light"; } })();
document.documentElement.dataset.theme = saved === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : saved;
async function api(url, body) { const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}), d = await r.json().catch(() => ({})); if (!r.ok) throw Error(d.message || d.error || "Studio did not answer."); return d; }
const say = (text) => { byId("message").textContent = text; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let id, film, board, changed = new Set(), busy = false;
const base = () => "/api/toontales/films/" + id;
const paint = () => { byId("render").hidden = !changed.size || !film.canRemake; byId("render").disabled = busy; document.querySelectorAll(".shot").forEach((el, i) => el.classList.toggle("changed", changed.has(i))); document.querySelectorAll(".shot button").forEach((b) => (b.disabled = busy)); };

async function redraw(n, image) { const r = await fetch(base() + "/picture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ shots: board, shot: n }) }); if (!r.ok) throw Error((await r.json()).message || "The shot could not be drawn."); image.src = URL.createObjectURL(await r.blob()); }
async function work(text, fn) { if (busy) return; busy = true; paint(); say(text); try { say((await fn()) || ""); } catch (e) { say(e.message); } finally { busy = false; paint(); } }
/** The storyboard inside scene code Studio returns: the array literal is plain JSON. */
const shotsIn = (code) => JSON.parse(code.slice(code.indexOf("ToonShot[] = ") + 13, code.indexOf(";\nexport const Scene")));

function shotCard(s, n) {
  const image = make("img", { src: `${base()}/shots/${n}.jpg`, alt: `The views of shot ${n + 1}`, loading: "lazy" }), views = make("div", { className: "views" }), ask = make("input", { placeholder: "What should change in this shot?", ariaLabel: `Change for shot ${n + 1}` });
  const controls = () => views.replaceChildren(...board[n].views.map((v, k) => { const pick = (key, list, empty) => { const el = make("select", { ariaLabel: `${key} of view ${k + 1}` }, ...(empty ? [make("option", { value: "", textContent: empty })] : []), ...list.map((x) => make("option", { value: x, textContent: x }))); el.value = v[key] ?? ""; el.onchange = () => work("Drawing the shot…", async () => { const before = { ...v }; if (el.value) v[key] = el.value; else delete v[key]; delete v.fix; try { await redraw(n, image); changed.add(n); } catch (e) { board[n].views[k] = before; controls(); throw e; } return "The film still has the old shot. Render it to see the change."; }); return el; }; return make("label", {}, `${k + 1}. ${v.of.join(", ")}${s.cues[v.on] ? ` on “${s.cues[v.on]}”` : ""}`, pick("size", film.sizes), pick("angle", film.angles.filter((a) => a !== "auto"), "best angle")); }));
  const go = make("button", { textContent: "Stage it again" }); go.onclick = () => work(`Staging shot ${n + 1} again…`, async () => { let t = await api(`${base()}/shots/${n}`, { notes: ask.value, shots: board }); while (t.status === "running") { await wait(1500); t = await api("/api/claude/write/" + t.id); } if (t.status !== "done") throw Error(t.error || "The shot was not changed."); board = shotsIn(t.code); changed.add(n); controls(); await redraw(n, image); ask.value = ""; return "The film still has the old shot. Render it to see the change."; });
  controls(); const play = make("button", { textContent: "Play" }); play.onclick = () => { const v = byId("video"); v.currentTime = s.start || 0; v.play(); v.scrollIntoView({ behavior: "smooth", block: "center" }); };
  return make("li", { className: "shot" }, make("h3", { textContent: `${n + 1}. ${s.title} · ${s.set}` }), make("p", { textContent: s.text }), image, ...s.notes.map((t) => make("p", { className: "note", textContent: t })), ...(film.canRemake ? [views, make("div", { className: "ask" }, ask, go, play)] : [play]));
}
async function open(next) {
  id = next; changed.clear(); say("Opening the film…"); [film, board] = await Promise.all([api(base()), api(base() + "/board")]); history.replaceState(null, "", "?job=" + id);
  byId("title").textContent = film.title; byId("motif").textContent = film.motif; byId("video").src = film.video; byId("lab").href = "/motion-lab/?job=" + id; byId("lab").hidden = false;
  byId("cast").replaceChildren(...film.cast.map((c) => make("li", { textContent: `${c.id}: ${c.species}, ${c.age}${c.voice ? `. Voice: ${c.voice}` : ""}` }))); byId("castPicture").src = base() + "/cast.jpg";
  byId("sets").replaceChildren(...film.sets.map((s) => make("figure", {}, make("img", { src: `${base()}/sets/${s}.jpg`, alt: s, loading: "lazy" }), make("figcaption", { textContent: s })))); byId("shots").replaceChildren(...film.shots.map(shotCard)); byId("film").hidden = false; say(""); paint();
}
byId("films").onchange = (e) => open(e.target.value).catch((x) => say(x.message));
byId("render").onclick = () => work("Rendering the changed film…", async () => { const { id: job } = await api("/api/render", await api(base() + "/request", { shots: board })); let j; do { await wait(1500); j = await api("/api/jobs/" + job); say(`${j.stage || "Rendering"} ${Math.round(j.progress || 0)}%`); } while (["running", "queued"].includes(j.status)); if (j.status !== "done") throw Error(j.error || "The render stopped."); await list(job); return "The changed film is ready."; });
async function list(want) { const films = await api("/api/toontales/films"); byId("films").replaceChildren(...films.map((f) => make("option", { value: f.jobId, textContent: f.name }))); if (!films.length) return say("No Toon Tales film has been made yet. Choose Toon Tales under Long form in Studio."); const pick = films.find((f) => f.jobId === want) ?? films[0]; byId("films").value = pick.jobId; await open(pick.jobId); }
list(new URLSearchParams(location.search).get("job")).catch((e) => say(e.message));
