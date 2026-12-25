// The Assets window by style (server/style-assets.js): list a style's artwork, show it, remove and restore it, add to its packs.
import express from "express";
import fs from "fs";
import { fail } from "../util.js";
import { assetStyles, styleAssets, styleAssetFile, thumbnail, removeStyleAsset, removedAssetFile, restoreStyleAsset, eraseRemoved,
  drawStyleAsset, uploadStyleAsset } from "../style-assets.js";

const router = express.Router();
export default router;

router.get("/api/style-assets", (_req, res) => res.json({ styles: assetStyles() }));
router.get("/api/style-assets/:style", (req, res) => {
  try { res.set("Cache-Control", "no-store").json(styleAssets(req.params.style)); } catch (e) { fail(res, e, 404); }
});

// thumb — a small copy for the grid; image — the picture itself; video — a clip
async function send(res, kind, { file, frames }) {
  if (!file || !fs.existsSync(file)) return res.sendStatus(404);
  let out = file;
  if (kind === "thumb") { try { out = await thumbnail(file, frames); } catch { /* no small copy: the picture itself */ } }
  res.set("Cache-Control", "max-age=86400").sendFile(out);
}
router.get("/api/style-assets/:style/file/:group/:item/:kind(thumb|image|video)", async (req, res) => {
  try { await send(res, req.params.kind, styleAssetFile(req.params.style, req.params.group, req.params.item, req.params.kind)); }
  catch { res.sendStatus(404); }
});
router.get("/api/style-assets/:style/removed/:id/:kind(thumb|image|video)", async (req, res) => {
  try { await send(res, req.params.kind, removedAssetFile(req.params.style, req.params.id, req.params.kind)); }
  catch { res.sendStatus(404); }
});

router.delete("/api/style-assets/:style/items/:group/:item", (req, res) => {
  try { res.json({ status: "ok", removed: removeStyleAsset(req.params.style, req.params.group, req.params.item) }); } catch (e) { fail(res, e); }
});
router.post("/api/style-assets/:style/removed/:id/restore", (req, res) => {
  try { restoreStyleAsset(req.params.style, req.params.id); res.json({ status: "ok" }); } catch (e) { fail(res, e); }
});
router.delete("/api/style-assets/:style/removed/:id?", (req, res) => {
  try { eraseRemoved(req.params.style, req.params.id); res.json({ status: "ok" }); } catch (e) { fail(res, e); }
});

// A new picture for a pack: the request body is the image itself (?id=&description=&ext=), or JSON to draw from.
router.post("/api/style-assets/:style/upload/:group", express.raw({ type: () => true, limit: "40mb" }), async (req, res) => {
  try {
    const { id, description, ext } = req.query;
    res.json({ status: "ok", ...(await uploadStyleAsset(req.params.style, req.params.group, { id, description, bytes: req.body, ext: String(ext || "").toLowerCase() })) });
  } catch (e) { fail(res, e); }
});
router.post("/api/style-assets/:style/draw/:group", async (req, res) => {
  try { res.json({ status: "ok", ...(await drawStyleAsset(req.params.style, req.params.group, req.body || {})) }); } catch (e) { fail(res, e); }
});
