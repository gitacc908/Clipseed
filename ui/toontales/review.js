// MP4 presentation times are at the start of a frame. Seek to its centre
// to avoid landing a frame early on a rounded timestamp.
const el = (id) => document.getElementById(id);
const video = el("video"), fps = 24, startFrame = (t) => Math.ceil(fps * t - 1e-6);
let cuts = [], current = 0, frame = 0, last = 0, callback, frameLink;
const jump = (i) => el("shots").children[i]?.scrollIntoView({ block: "start" });

function readout(n) {
  frame = Math.max(0, Math.min(n, last));
  current = Math.max(0, cuts.findLastIndex((c) => c.frame <= frame));
  const c = cuts[current];
  if (!c) return;
  const minutes = Math.floor(frame / (fps * 60)), seconds = Math.floor(frame / fps) % 60;
  const pad = (n) => String(n).padStart(2, "0");
  el("timecode").textContent = [minutes, seconds, frame % fps].map(pad).join(":") + " · frame " + frame;
  el("timecode").href = frameLink + frame;
  el("cut").value = String(current);
  el("shotLink").textContent = "Edit shot " + (c.shot + 1);
  el("cutBack").disabled = current === 0;
  el("cutNext").disabled = current === cuts.length - 1;
  el("frameBack").disabled = frame === 0;
  el("frameNext").disabled = frame >= last;
}
function seek(n) {
  video.pause();
  readout(n);
  video.currentTime = (frame + .5) / fps;
}
export function inspectCut(t) {
  seek(startFrame(t));
  el("screen").scrollIntoView({ block: "center" });
}
function monitor(_, info) {
  if (video.paused || video.ended || !cuts.length) return;
  readout(Math.round(info.mediaTime * fps));
  callback = video.requestVideoFrameCallback(monitor);
}
el("frameBack").onclick = () => seek(frame - 1);
el("frameNext").onclick = () => seek(frame + 1);
el("cutBack").onclick = () => seek(cuts[current - 1].frame);
el("cutNext").onclick = () => seek(cuts[current + 1].frame);
el("cut").onchange = () => seek(cuts[Number(el("cut").value)].frame);
el("shotLink").onclick = () => { video.pause(); jump(cuts[current].shot); };
video.addEventListener("play", () => {
  if (callback != null) video.cancelVideoFrameCallback(callback);
  callback = video.requestVideoFrameCallback?.(monitor);
});
const sync = () => readout(Math.floor(video.currentTime * fps + 1e-5));
video.addEventListener("seeked", sync);
video.addEventListener("pause", sync);
if (!video.requestVideoFrameCallback) video.addEventListener("timeupdate", sync);
video.addEventListener("loadedmetadata", () => {
  if (Number.isFinite(video.duration)) last = Math.max(0, Math.round(video.duration * fps) - 1);
  sync();
});
document.addEventListener("keydown", (e) => {
  if (!cuts.length || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("dialog,input,textarea,select,[contenteditable]")) return;
  const button = { ",": "frameBack", ".": "frameNext", "[": "cutBack", "]": "cutNext" }[e.key];
  if (!button) return;
  e.preventDefault();
  el(button).click();
});

export function frameReview(film, job, initialFrame = 0) {
  cuts = film.style !== "lifearc" ? [] : film.shots.flatMap((s, i) => (s.cuts || []).map((c) => ({
    ...c, shot: i, frame: startFrame(c.t), label: c.study || s.views[c.view]?.of?.join(" + ") || s.set,
  })));
  el("review").hidden = !cuts.length;
  el("facts").hidden = !cuts.length;
  if (!cuts.length) return;
  frameLink = "?style=lifearc&job=" + encodeURIComponent(job) + "&frame=";
  const end = cuts.at(-1).t + cuts.at(-1).d;
  last = Math.round(end * fps) - 1;
  el("cut").replaceChildren(...cuts.map((c, i) => new Option(
    (i + 1) + " / " + cuts.length + " · " + c.label + " · " + c.d.toFixed(2) + "s", String(i))));
  const notes = film.shots.filter((s) => s.notes.length);
  el("facts").textContent = [
    film.shots.length + " shots", cuts.length + " cuts", film.sets.length + " sets", film.models.length + " models",
    notes.length ? notes.length + " shots to review" : "No review flags",
  ].join("  ·  ");
  if (Number.isSafeInteger(initialFrame) && initialFrame > 0) seek(initialFrame);
  else readout(0);
}
