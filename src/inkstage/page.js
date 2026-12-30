// A bare page that draws single frames: used to look at pictures before a film is rendered.
import { draw, prepare } from "./stage.js";
let film; window.setup = (d) => { film = prepare(d.shots, d.segments, d.fps, d.seconds); return film.views.map(({ frame0, frame1, passage, index }) => ({ frame0, frame1, passage, index })); };
window.ready = (async () => { const f = new FontFace("Patrick Hand SC", `url(${window.FONT})`); await f.load(); document.fonts.add(f); return true; })();
window.frame = (f, w = 960, q = .85) => { const c = (window.cv ??= document.createElement("canvas")); if (c.width !== w) { c.width = w; c.height = w * 9 / 16; } const g = c.getContext("2d"), k = w / 1920; g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; draw(g, film, f); return c.toDataURL("image/jpeg", q).slice(23); };
