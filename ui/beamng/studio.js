import { shots, edit, seconds, handles, checkMoment, buildMontage } from "./episode.js";

const $ = id => document.getElementById(id);
const video = $("preview");
const takes = shots.map(() => null);
let active = 0;
let busy = false;

function select(i) {
  active = i;
  const take = takes[i], shot = shots[i];
  $("name").textContent = shot.name;
  $("cue").textContent = shot.cue;
  $("angle").textContent = shot.angle;
  $("model").textContent = shot.model;
  $("empty").hidden = !!take;
  $("replace").hidden = $("marker").hidden = video.hidden = !take;
  video.pause();
  video.removeAttribute("src");
  if (take) {
    video.src = take.url;
    $("time").value = take.mark ?? "";
  }
  video.load();
  refresh();
}

function ready(i) {
  const take = takes[i];
  return !!take && !checkMoment(i, take.mark, take.duration);
}

function refresh() {
  const count = shots.filter((_, i) => ready(i)).length;
  $("count").textContent = `${count} / ${shots.length} ready`;
  $("export").disabled = busy || count !== shots.length;
  for (const id of ["choose", "replace", "mark", "time"]) $(id).disabled = busy;
  Array.from($("list").children).forEach((button, i) => {
    button.setAttribute("aria-pressed", i === active);
    button.querySelector("b").textContent = ready(i) ? "✓" : takes[i] ? "…" : "+";
    button.querySelector("small").textContent = takes[i]?.file.name ?? shots[i].angle;
  });
  const take = takes[active], { before, after } = handles(active);
  const note = `Keep ${before}s before and ${after}s after the moment.`;
  $("hint").textContent = take?.error || (take && Number.isFinite(take.mark)
    ? checkMoment(active, take.mark, take.duration) || `✓ Marked at ${take.mark}s. ${note}`
    : note);
  $("hint").classList.toggle("warning", !!take?.error || (Number.isFinite(take?.mark) && !ready(active)));
}

shots.forEach((shot, i) => {
  const button = document.createElement("button");
  button.innerHTML = `<span class="number">0${i + 1}</span><span>${shot.name}<small></small></span><b></b>`;
  button.style.setProperty("--color", shot.color);
  button.onclick = () => select(i);
  $("list").append(button);
});

let elapsed = 0;
for (const part of edit) {
  const block = document.createElement("button");
  const time = new Date(elapsed * 1000).toISOString().slice(14, 19);
  block.textContent = part.label;
  block.title = `${time} · ${part.label} · ${seconds(part)}s`;
  block.style.setProperty("--color", shots[part.shot].color);
  block.style.flexGrow = seconds(part);
  block.onclick = () => select(part.shot);
  $("strip").append(block);
  elapsed += seconds(part);
}

function setMoment(mark) {
  const take = takes[active];
  take.mark = mark;
  if (Number.isFinite(mark)) localStorage.setItem(take.key, mark);
  else localStorage.removeItem(take.key);
  refresh();
}

$("choose").onclick = $("replace").onclick = () => $("file").click();
$("file").onchange = () => {
  const file = $("file").files[0];
  if (!file) return;
  $("file").value = "";
  if (takes[active]) URL.revokeObjectURL(takes[active].url);
  const key = JSON.stringify(["beamng-01", active, file.name, file.size, file.lastModified]);
  const saved = localStorage.getItem(key);
  takes[active] = { file, key, url: URL.createObjectURL(file), mark: saved === null ? null : Number(saved) };
  select(active);
};
video.onloadedmetadata = () => {
  const take = takes[active];
  if (!take || video.currentSrc !== take.url) return;
  take.duration = video.duration;
  const { before, after } = handles(active);
  if (!Number.isFinite(video.duration) || !video.videoWidth) take.error = "Choose a finished video recording.";
  else if (video.duration < before + after) take.error = `This shot needs at least ${before + after}s of video.`;
  else video.currentTime = take.mark ?? before;
  refresh();
};
video.onerror = () => {
  const take = takes[active];
  if (take && video.currentSrc === take.url) {
    take.error = "Cannot play this file here. Try Chrome or an H.264 MP4.";
    take.duration = 0;
    refresh();
  }
};
$("time").oninput = () => setMoment($("time").valueAsNumber);
$("time").onchange = () => {
  if (Number.isFinite(takes[active].mark)) video.currentTime = takes[active].mark;
};
$("mark").onclick = () => {
  video.pause();
  $("time").value = video.currentTime.toFixed(3);
  setMoment($("time").valueAsNumber);
};

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Clipseed could not finish the request.");
  return data;
}

$("export").onclick = async () => {
  const status = $("feedback");
  busy = true;
  video.pause();
  refresh();
  status.hidden = false;
  try {
    for (const [i, take] of takes.entries()) {
      if (take.ref) continue;
      status.textContent = `Importing recording ${i + 1} of ${takes.length} into Clipseed…`;
      const result = await request("/api/montage-upload?name=" + encodeURIComponent(take.file.name),
        { method: "POST", body: take.file });
      take.ref = result.ref;
    }
    const { id } = await request("/api/montage", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildMontage(takes)),
    });
    for (;;) {
      const job = await request("/api/montage/" + id);
      if (job.status === "done") {
        const link = document.createElement("a");
        link.href = job.url;
        link.textContent = "Watch the MP4 ↗";
        link.target = "_blank";
        status.replaceChildren("Saved in Clipseed. ", link);
        break;
      }
      if (job.status !== "running") throw new Error(job.error || "Export stopped.");
      status.textContent = `Exporting the episode… ${job.progress}%`;
      await new Promise(resolve => setTimeout(resolve, 900));
    }
  } catch (err) {
    status.textContent = err.message;
  } finally {
    busy = false;
    refresh();
  }
};

select(0);
