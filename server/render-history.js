// Match published videos to their Studio workspaces for Exports and Cast & shots.
import fs from "node:fs";
import path from "node:path";
import { RENDERS } from "./config.js";
import { RENDER_META } from "./renders.js";
import { jobDir } from "./workspace.js";
import { isBoardReel } from "./board/inspect.js";

const jobId = /^[a-z0-9_-]{1,80}$/i;
const outputName = /^[a-z0-9_-]+\.mp4$/i;
const read = file => JSON.parse(fs.readFileSync(file,"utf8"));
function children(dir) {
  try { return fs.readdirSync(dir); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
}

// Older render metadata predates jobId. Its completed metrics record explicitly
// identifies both the job and the published output, including after a restart.
export function renderIndex() {
  const records = new Map();
  for (const file of children(RENDER_META).filter(n => n.endsWith(".json"))) {
    try {
      const meta = read(path.join(RENDER_META,file)), name = file.slice(0,-5)+".mp4";
      if (isBoardReel(meta.theme) && outputName.test(name) && fs.existsSync(path.join(RENDERS,name)))
        records.set(name,{name,style:meta.theme,jobId:meta.jobId,artMode:meta.artMode,
          // A reel the frame review flagged, or could not check, says so on its export card.
          ...(["flagged","unreviewed"].includes(meta.review?.status) ? {review:{status:meta.review.status,reason:meta.review.reason}} : {})});
    } catch { /* A partial legacy record cannot identify a source. */ }
  }
  if ([...records.values()].some(r => !r.jobId)) {
    const dir = process.env.STUDIO_METRICS || path.join(RENDERS,".metrics");
    for (const file of children(dir).filter(n => n.endsWith(".json"))) {
      try {
        const m = read(path.join(dir,file)), r = records.get(m.context?.output+".mp4");
        if (r && !r.jobId && m.kind==="render" && m.status==="done" && m.context.theme===r.style) r.jobId=m.taskId;
      } catch { /* Unrelated or interrupted render. */ }
    }
  }
  return new Map([...records].filter(([,r]) => jobId.test(r.jobId||"") && fs.existsSync(path.join(jobDir(r.jobId),"props.json"))));
}
