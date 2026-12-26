import express from "express";
import { build } from "esbuild";
import path from "node:path";
import { PUBLIC, ROOT } from "../config.js";
import { registeredInsert } from "../whatif-art.js";
import { normalize } from "../params.js";
import { splitText } from "../pipeline/segments.js";
import { recordedTracks,estimates } from "../board/whatif-ensemble.js";

const router = express.Router();
export default router;

// Only data crosses this boundary. Never bundle a user's scene code in the browser preview.
router.use("/public/whatif/v2", express.static(path.join(PUBLIC, "whatif", "v2")));
router.get("/public/whatif/:id.webp", (req, res) => {
  const file = registeredInsert(req.params.id);
  if (!file) return res.sendStatus(404);
  res.sendFile(file);
});
router.get("/whatif-stage.js", async (req, res, next) => {
  try {
    const result = await build({
      entryPoints: [path.join(ROOT, "src/whatif/preview.tsx")],
      write: false,
      format: "esm",
      bundle: true,
      minify: true,
      jsx: "automatic",
      alias: { remotion: path.join(ROOT, "src/pult/remotion.tsx") },
    });
    res.type("application/javascript").send(result.outputFiles[0].text);
  } catch (e) {
    next(e);
  }
});
router.post("/api/whatif/preview", (req, res) => {
  try {
    const { text, code } = req.body;
    const { whatIf } = normalize({ theme: "whatif", text, code, voiceMode: "silent" });
    if (!whatIf?.board) throw Error("Preview needs a version 2 storyboard.");
    let duration = 0;
    const segments = whatIf.assets.production==="ensemble" ? estimates(whatIf.board,splitText(text,true)) : splitText(text, true).map((text) => {
      const start = duration;
      duration += Math.max(3, text.length / 15) + 0.85;
      return { start, end: duration, text };
    });
    duration=segments.at(-1).end;
    const tracks = recordedTracks(whatIf.board, segments, 24);
    const focus =
      ["hook","hug","catch","throw","give","topple","spill","sugar","handoff", "lower", "open", "float", "grip"]
        .map((action) => tracks.events.find((e) => e.action === action))
        .find(Boolean) ?? tracks.events[0];
    if (!focus) throw Error("This storyboard contains only still inserts.");
    res.json({
      event: focus.id,
      totalFrames: Math.floor(duration * 24),
      places: [...new Set(whatIf.board.map((s) => s.place))],
      assets: whatIf.assets,
      tracks,
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
