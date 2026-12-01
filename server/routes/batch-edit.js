import express from "express";
import { fail } from "../util.js";
import { writes } from "../writer.js";
import { editableBatches, editableBatch, editablePart, startPartEdit, editView, acceptPartEdit, restorePart, startBatchJoin } from "../batch-edit.js";

const router = express.Router();
export default router;
const reply = (fn) => (req, res) => { try { res.json(fn(req)); } catch (e) { fail(res, e, 400); } };
router.get("/api/batches/editable", reply(() => editableBatches()));
router.get("/api/batch/:id/edit", reply((r) => editableBatch(r.params.id)));
router.get("/api/batch/:id/parts/:index", reply((r) => editablePart(r.params.id, r.params.index)));
router.post("/api/batch/:id/parts/:index/render", reply((r) => editView(startPartEdit(r.params.id, r.params.index, r.body?.code, r.body?.revision))));
router.get("/api/batch-edit/:id", reply((r) => editView(writes.get(r.params.id))));
router.post("/api/batch/:id/parts/:index/accept", reply((r) => acceptPartEdit(r.params.id, r.params.index, r.body?.taskId)));
router.post("/api/batch/:id/parts/:index/restore", reply((r) => restorePart(r.params.id, r.params.index, r.body?.revision)));
router.post("/api/batch/:id/rejoin", reply((r) => editView(startBatchJoin(r.params.id))));
