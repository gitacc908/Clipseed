// Cache only complete, silent Pult parts. A changed performance, camera, image,
// player or encoder starts a fresh render. Replay the exact audio/cut markers.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { ROOT, X264_PRESET } from "../config.js";
import { throwIfStopped } from "../operation.js";
import { log } from "../job.js";

const digest = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
export function frameCheckpoint(
  { propsPath, publicDir, P },
  bundleDir,
  root = path.join(ROOT, ".cache", "whatif-frames"),
) {
  const { whatIf, width, height, fps, durationInSeconds, demo } = JSON.parse(fs.readFileSync(propsPath));
  const hash = createHash("sha256").update(
    JSON.stringify({ whatIf, width, height, fps, durationInSeconds, demo, X264_PRESET }),
  );
  // esbuild includes the per-job source filename in a comment.
  hash.update(
    fs.readFileSync(path.join(bundleDir, "app.js"), "utf8").replace(/^\s*\/\/ .*?\/Scene\.tsx$/gm, ""),
  );
  hash.update(fs.readFileSync(path.join(ROOT, "server/pult/render-part.mjs")));
  for (const file of P.whatIf.files)
    hash.update(file).update(fs.readFileSync(path.join(publicDir, "whatif", file)));
  const dir = path.join(root, hash.digest("hex"));
  fs.mkdirSync(dir, { recursive: true });
  const key = (pc) => path.join(dir, pc.a + "-" + pc.b);
  return {
    read(pc) {
      try {
        const stem = key(pc);
        const meta = JSON.parse(fs.readFileSync(stem + ".json", "utf8"));
        if (!Array.isArray(meta.markers) || digest(stem + ".mp4") !== meta.digest) return;
        fs.copyFileSync(stem + ".mp4", pc.file);
        return meta.markers;
      } catch {
        return;
      }
    },
    save(pc, markers) {
      const stem = key(pc),
        tmp = stem + "-" + randomUUID();
      fs.copyFileSync(pc.file, tmp + ".mp4", fs.constants.COPYFILE_FICLONE);
      fs.writeFileSync(tmp + ".json", JSON.stringify({ digest: digest(pc.file), markers }));
      fs.renameSync(tmp + ".mp4", stem + ".mp4");
      fs.renameSync(tmp + ".json", stem + ".json");
    },
    clear() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function runCheckpointed(job, pieces, limit, checkpoint, render, onLine) {
  let index = 0,
    failed = false;
  return Array.from({ length: Math.min(limit, pieces.length) }, async () => {
    try {
      while (index < pieces.length && !failed) {
        throwIfStopped(job);
        const pc = pieces[index++];
        const saved = checkpoint.read(pc);
        if (saved) {
          for (const line of saved) onLine(pc, line);
          const n = pc.b - pc.a + 1;
          onLine(pc, `Рендер ${n}/${n}`);
          log(job, `What If · reused frames ${pc.a}–${pc.b}`);
          continue;
        }
        const markers = [];
        await render(pc, (line) => {
          if (/\[(?:SFX|SHOT|AMB)\]/.test(line)) markers.push(line);
          onLine(pc, line);
        });
        throwIfStopped(job);
        try {
          checkpoint.save(pc, markers);
        } catch (e) {
          log(job, "What If checkpoint: " + e.message);
        }
      }
    } catch (e) {
      failed = true;
      throw e;
    }
  });
}
