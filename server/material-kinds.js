// Общий реестр окна, API и Python-архива; пути — только простые имена папок проекта.
import fs from "node:fs";
export const MATERIAL_KINDS = JSON.parse(fs.readFileSync(new URL("../shared/material-kinds.json", import.meta.url), "utf8"));
if (!Array.isArray(MATERIAL_KINDS) || MATERIAL_KINDS.some((k) => !/^[a-z]+$/.test(k.id)) || new Set(MATERIAL_KINDS.map((k) => k.id)).size !== MATERIAL_KINDS.length) throw new Error("Повреждён реестр материалов");
