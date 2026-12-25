// Names of the drawn sets and items, read from the renderer's own tables.
import { buildSync } from "esbuild";
import vm from "node:vm";
export function ITEM_NAMES() {
  const { outputFiles } = buildSync({ stdin: { contents: `export {SETS} from "./src/ifyou/sets"; export {ITEM_DEFS} from "./src/ifyou/items";`, resolveDir: process.cwd() },
    bundle: true, write: false, format: "iife", globalName: "out", jsx: "automatic", logLevel: "silent" });
  const context = vm.createContext({ console, process: { env: {} } });
  const out = vm.runInContext(outputFiles[0].text + ";out", context);
  return { sets: Object.keys(out.SETS), items: Object.keys(out.ITEM_DEFS) };
}
