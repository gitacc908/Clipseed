// Image-to-video for styles that animate their stills (GainScan Variation 0).
// One switch chooses where Wan 2.2 runs:
//   VIDEO_PROVIDER=muapi   (default) Wan 2.2 14B image-to-video through MuAPI (wan2.2-image-to-video).
//   VIDEO_PROVIDER=comfyui the same model on this machine through a ComfyUI server (COMFYUI_URL, default
//                          http://127.0.0.1:8188) with an API-format workflow (COMFYUI_WORKFLOW, default
//                          config/comfyui/wan22-i2v.json). The workflow's placeholders are filled per clip.
// Both return MP4 bytes. Callers cache clips by their inputs, so a provider is only asked once per design.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomInt } from "node:crypto";
import { ROOT } from "./config.js";
import { muapiImage, muapiKey, muapiUpload } from "./muapi.js";
import { throwIfStopped } from "./operation.js";

export const VIDEO_PROVIDERS = ["muapi", "comfyui"];
export const videoProvider = () => (String(process.env.VIDEO_PROVIDER || "").trim().toLowerCase() === "comfyui" ? "comfyui" : "muapi");
const comfyUrl = () => String(process.env.COMFYUI_URL || "http://127.0.0.1:8188").replace(/\/+$/, "");
const comfyWorkflow = () => process.env.COMFYUI_WORKFLOW || path.join(ROOT, "config", "comfyui", "wan22-i2v.json");

/** What animates the clips, for logs, the cache key and the requirements check. */
export function videoModel(provider = videoProvider()) {
  return provider === "comfyui"
    ? { provider, model: "wan2.2-i2v-14b", label: "Wan 2.2 14B image-to-video (local ComfyUI)" }
    : { provider, model: "wan2.2-image-to-video", label: "Wan 2.2 14B image-to-video (MuAPI)" };
}

/** Whether the selected provider can run on this machine: { ok, label, problem?, fix? }. */
export async function videoStatus(provider = videoProvider()) {
  const { label } = videoModel(provider);
  if (provider === "muapi") {
    try { muapiKey(); return { ok: true, label }; }
    catch { return { ok: false, label, problem: "The MuAPI API key is missing.", fix: "Add MUAPI_API_KEY to ~/.config/muapi/credentials.env, or run Wan 2.2 locally with VIDEO_PROVIDER=comfyui." }; }
  }
  if (!fs.existsSync(comfyWorkflow()))
    return { ok: false, label, problem: `The ComfyUI workflow ${path.relative(ROOT, comfyWorkflow())} is missing.`, fix: "Export the Wan 2.2 image-to-video workflow from ComfyUI in API format to that path." };
  let argv;
  try { argv = await comfyArgv(); }
  catch {
    return { ok: false, label, problem: `ComfyUI is not answering at ${comfyUrl()}.`, fix: "Start ComfyUI with the Wan 2.2 models installed, or switch back to the API with VIDEO_PROVIDER=muapi." };
  }
  // Without SageAttention ComfyUI silently uses a slower attention and every clip takes about twice as long
  // (2026-12-20: the system service had lost the flag). Restart it with the flag when it is idle; refuse work otherwise.
  if (!argv.includes(SAGE) && !(await restartComfyWithSage()))
    return { ok: false, label, problem: "ComfyUI is running without SageAttention, so every clip would take about twice as long.",
      fix: "Add --use-sage-attention to ComfyUI's start command (/etc/systemd/system/comfyui.service), then run sudo systemctl restart comfyui." };
  return { ok: true, label };
}

const SAGE = "--use-sage-attention";
async function comfyArgv() {
  const res = await fetch(comfyUrl() + "/system_stats", { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw Error(String(res.status));
  const argv = (await res.json())?.system?.argv;
  return Array.isArray(argv) ? argv : [];
}
let restarting = null;
/** Restart the ComfyUI service when its queue is empty; true once it answers with SageAttention on. */
function restartComfyWithSage() {
  restarting ||= (async () => {
    try {
      const q = await comfyQueue();
      if (q.running.length || q.pending.length) return false;
      const { spawnSync } = await import("node:child_process");
      // Allowed without a password by /etc/sudoers.d/clipseed-comfyui; the service file holds the flag.
      if (spawnSync("sudo", ["-n", "systemctl", "restart", "comfyui"], { timeout: 60000 }).status !== 0) return false;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        try { return (await comfyArgv()).includes(SAGE); } catch {}
      }
      return false;
    } catch { return false; } finally { setTimeout(() => { restarting = null; }, 0); }
  })();
  return restarting;
}

/**
 * Animate one still. `image` is a local PNG/JPEG, `prompt` describes the motion, `negative` what to keep out (ComfyUI
 * only; read when the workflow guides with it), `loop` asks the model to end on the starting frame so the clip repeats
 * cleanly. Returns { bytes, cost, provider, model }.
 */
export async function animateStill({ image, prompt, negative = NEGATIVE, seconds = 5, loop = true }, task = {}) {
  const { provider, model } = videoModel();
  throwIfStopped(task);
  if (provider === "comfyui") return { ...(await comfyAnimate({ image, prompt, negative, seconds, loop }, task)), provider, model };
  const url = await muapiUpload(image);
  const body = {
    prompt, image_url: url, aspect_ratio: "9:16", duration: seconds,
    resolution: process.env.GAINSCAN_VIDEO_RESOLUTION === "480p" ? "480p" : "720p",
    quality: process.env.GAINSCAN_VIDEO_QUALITY === "high" ? "high" : "medium",
  };
  if (loop) body.last_image = url;
  // Video jobs take longer than images: allow up to 20 minutes.
  const out = await muapiImage(model, body, task, { polls: 300 });
  return { bytes: out.bytes, cost: out.cost, provider, model };
}

// ── Local ComfyUI ────────────────────────────────────────────────────────────
// The workflow is ComfyUI's API format. String values "{{IMAGE}}", "{{PROMPT}}", "{{NEGATIVE}}", and numbers given as
// "{{FRAMES}}", "{{SEED}}", "{{WIDTH}}", "{{HEIGHT}}" are replaced. The output node must save an MP4.
const NEGATIVE = "blurry, distorted limbs, extra limbs, extra fingers, morphing body, flicker, camera shake, text, watermark, face, eyes, mouth";

export function fillWorkflow(workflow, values) {
  const fill = (v) => {
    if (typeof v === "string") {
      const whole = /^\{\{(\w+)\}\}$/.exec(v);
      if (whole && Object.hasOwn(values, whole[1])) return values[whole[1]];
      return v.replace(/\{\{(\w+)\}\}/g, (m, k) => (Object.hasOwn(values, k) ? String(values[k]) : m));
    }
    if (Array.isArray(v)) return v.map(fill);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
    return v;
  };
  return fill(workflow);
}

async function comfy(pathname, init = {}) {
  const res = await fetch(comfyUrl() + pathname, { ...init, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw Error(`ComfyUI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

/** ComfyUI's queue: { running, pending } prompt ids. */
async function comfyQueue() {
  const q = await (await comfy("/queue")).json();
  const ids = (list) => (Array.isArray(list) ? list : []).map((entry) => entry?.[1]).filter(Boolean);
  return { running: ids(q.queue_running), pending: ids(q.queue_pending) };
}
async function comfyPending(id) {
  try { return (await comfyQueue()).pending.includes(id); } catch { return false; }
}
/**
 * Stop one prompt without touching the others: several productions can share ComfyUI, and a bare /interrupt stops
 * whichever clip happens to be running. A queued prompt is deleted; a running one is interrupted only if it is ours.
 */
export async function stopComfyPrompt(id) {
  const json = { method: "POST", headers: { "Content-Type": "application/json" } };
  const { running, pending } = await comfyQueue();
  if (pending.includes(id)) await comfy("/queue", { ...json, body: JSON.stringify({ delete: [id] }) });
  if (running.includes(id)) await comfy("/interrupt", { ...json, body: JSON.stringify({ prompt_id: id }) });
}

async function comfyAnimate({ image, prompt, negative = NEGATIVE, seconds, loop = true }, task) {
  // Name the upload by content: clips are queued together and ComfyUI reads the file when the prompt runs,
  // so a shared name (every still is still.png) let a later upload replace an earlier clip's start frame.
  const bytes = fs.readFileSync(image), form = new FormData();
  form.append("image", new Blob([bytes], { type: "image/png" }), `clipseed-${createHash("sha256").update(bytes).digest("hex").slice(0, 32)}.png`);
  form.append("overwrite", "true");
  const uploaded = await (await comfy("/upload/image", { method: "POST", body: form })).json();
  const workflow = fillWorkflow(JSON.parse(fs.readFileSync(comfyWorkflow(), "utf8")), {
    IMAGE: uploaded.name, PROMPT: prompt, NEGATIVE: negative, FRAMES: Math.round(seconds * 16) + 1, SEED: randomInt(2 ** 31), WIDTH: 720, HEIGHT: 1280,
  });
  // Without loop the clip is free to end wherever the movement ends: drop the end frame from first/last-frame nodes.
  if (!loop) for (const node of Object.values(workflow)) if (node?.inputs && "end_image" in node.inputs) delete node.inputs.end_image;
  const { prompt_id: id } = await (await comfy("/prompt", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: workflow, client_id: "clipseed" }) })).json();
  if (!id) throw Error("ComfyUI did not accept the workflow.");
  // A reel animates several clips at once and task.child holds only one, so every clip also clears itself from
  // ComfyUI when the task stops: a cancelled reel must not leave queued clips in front of another production's.
  const child = { abort: () => { stopComfyPrompt(id).catch(() => {}); } };
  task.child = child;
  try {
    // A local 14B clip can take a while on a 16 GB card: wait up to 90 minutes of its own work.
    // Time spent waiting in ComfyUI's queue behind other clips (another production's) does not count.
    for (let i = 0; i < 1080;) {
      await new Promise((r) => setTimeout(r, 5000));
      throwIfStopped(task);
      const history = (await (await comfy("/history/" + id)).json())[id];
      if (!history) {
        if (!(await comfyPending(id))) i++;
        continue;
      }
      i++;
      if (history.status?.status_str === "error") throw Error("ComfyUI workflow failed: " + JSON.stringify(history.status.messages ?? []).slice(-400));
      const files = Object.values(history.outputs ?? {}).flatMap((o) => Object.values(o).flat()).filter((f) => f && typeof f === "object" && /\.(mp4|webm|mov)$/i.test(f.filename ?? ""));
      if (!history.status?.completed && !files.length) continue;
      if (!files.length) throw Error("The ComfyUI workflow finished without saving a video.");
      const f = files[0], q = new URLSearchParams({ filename: f.filename, subfolder: f.subfolder ?? "", type: f.type ?? "output" });
      return { bytes: Buffer.from(await (await comfy("/view?" + q)).arrayBuffer()), cost: 0 };
    }
    throw Error("ComfyUI did not finish the clip in 90 minutes.");
  } catch (e) {
    child.abort();
    throw e;
  } finally { if (task.child === child) task.child = null; }
}
