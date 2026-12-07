// MuAPI jobs for styles that draw new artwork per reel (Stick Story) or animate stills (GainScan Variation 0, server/video-provider.js).
// The key comes from MUAPI_API_KEY or ~/.config/muapi/credentials.env, the same as scripts/muapi_pack.py.
// A submitted job is billable, so a submit is never retried here; callers decide whether to redraw.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { throwIfStopped } from "./operation.js";

const BASE = "https://api.muapi.ai/api/v1";

export function muapiKey() {
  const env = String(process.env.MUAPI_API_KEY || "").trim();
  if (env) return env;
  const file = path.join(os.homedir(), ".config", "muapi", "credentials.env");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      if (line.startsWith("MUAPI_API_KEY=")) return line.slice(14).trim().replace(/^["']|["']$/g, "");
    }
  }
  throw Error("MuAPI: set MUAPI_API_KEY or add it to ~/.config/muapi/credentials.env.");
}

async function call(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { "x-api-key": muapiKey(), ...(init.headers || {}) }, signal: AbortSignal.timeout(120000) });
  const body = await res.text();
  let data;
  try { data = JSON.parse(body); } catch { data = { raw: body.slice(0, 300) }; }
  if (!res.ok) throw Object.assign(Error(`MuAPI ${res.status}: ${JSON.stringify(data).slice(0, 300)}`), { data });
  return data;
}

const uploads = new Map();
/** Host a local image on MuAPI and return its URL. One upload per file and content per server run. */
export async function muapiUpload(file) {
  const bytes = fs.readFileSync(file);
  const key = file + ":" + bytes.length + ":" + fs.statSync(file).mtimeMs;
  if (!uploads.has(key)) {
    const form = new FormData();
    // Named by content: many library images share a file name (scene.webp, still.png), and the name must not decide which one is used.
    form.append("file", new Blob([bytes], { type: file.endsWith(".png") ? "image/png" : "image/webp" }),
      createHash("sha256").update(bytes).digest("hex").slice(0, 32) + path.extname(file));
    uploads.set(key, call(BASE + "/upload_file", { method: "POST", body: form }).then((res) => {
      const url = res.url || res.file_url || res.data?.url;
      if (!url) throw Error("MuAPI upload returned no URL.");
      return url;
    }).catch((e) => { uploads.delete(key); throw e; }));
  }
  return uploads.get(key);
}

/** Run one image or video job and return { bytes, cost }. Polls every 4 s, `polls` times (default about 10 minutes). */
export async function muapiImage(endpoint, body, task = {}, { polls = 150 } = {}) {
  throwIfStopped(task);
  const sub = await call(`${BASE}/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const id = sub.request_id || sub.id;
  if (!id) throw Error("MuAPI did not accept the job: " + JSON.stringify(sub).slice(0, 300));
  const cost = Number(sub.cost?.amount_usd);
  for (let i = 0; i < polls; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    throwIfStopped(task);
    let res;
    // A poll can be retried, unless it answers with the failed job itself (an error status with the job in detail).
    try { res = await call(`${BASE}/predictions/${id}/result`); } catch (e) { if (!e.data?.detail?.status) continue; res = e.data; }
    if (res?.detail && typeof res.detail === "object" && !res.status) res = res.detail;
    const status = String(res.status || "").toLowerCase();
    if (status === "completed") {
      const out = await fetch(res.outputs[0], { signal: AbortSignal.timeout(300000) });
      if (!out.ok) throw Error(`MuAPI output download failed (${out.status}).`);
      return { bytes: Buffer.from(await out.arrayBuffer()), cost: Number.isFinite(cost) ? cost : undefined };
    }
    if (["failed", "cancelled", "canceled", "expired"].includes(status))
      throw Error(`MuAPI job ${id} ${status}: ${String(res.error || "").slice(0, 300)}`);
  }
  throw Error(`MuAPI job ${id} did not finish in time.`);
}
