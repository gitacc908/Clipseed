// The page that draws. It runs in a real browser on the graphics card and takes its work from server/toontales-stage.js.
import { createEngine } from "./engine.js";
import { createFilm, gallery, mapSets } from "./film.js";
const J = (u, b) => fetch(u, b === undefined ? {} : { method: "POST", body: b });
const fonts = Promise.all([["Fredoka", "Fredoka"], ["Patrick Hand SC", "PatrickHandSC"], ["Luckiest Guy", "LuckiestGuy"]].map(async ([n, f]) => document.fonts.add(await new FontFace(n, `url(/fonts/${f}.ttf)`, n === "Fredoka" ? { weight: "300 700" } : {}).load())));
(async () => {
  await fonts; let E, film, key; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // The card can drop a page's drawing context: what it draws after that is black. Such work is refused, and this page starts again.
  const tiny = document.createElement("canvas"); tiny.width = 16; tiny.height = 9; const tc = tiny.getContext("2d", { willReadFrequently: true });
  const alive = (im, t, f) => { if (E.ren.getContext().isContextLost()) throw Error("GPU: the drawing context was lost."); if (t !== undefined && t > .5 && t < f.duration - 1.1) { tc.drawImage(im, 0, 0, 16, 9); const d = tc.getImageData(0, 0, 16, 9).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; if (n / (d.length / 4 * 3) < 1.5) throw Error(`GPU: the picture at ${t.toFixed(2)} s is black.`); } return im; };
  const get = async (job, W) => { if (!E || E.W !== W) { E?.ren.dispose(); E?.ren.forceContextLoss(); E = createEngine(W, W * 9 / 16); film = null; } if (!film || key !== job.film) { film = createFilm(null, await (await J("/film?id=" + job.film)).json(), E); key = job.film; } return film; };
  for (;;) {
    const job = await (await J("/job", "")).json().catch(() => ({ idle: true })); if (job.stop) break; if (job.idle) { await wait(120); continue; } const done = (b) => J("/done?id=" + job.id, b);
    try {
      const W = job.W ?? 1920, H = W * 9 / 16, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
      if (job.type === "inspect") { const f = await get(job, W); const r = f.inspect(job.only); alive(); await done(JSON.stringify(r)); }
      if (job.type === "map") await done(JSON.stringify(mapSets(job.data)));
      if (job.type === "gallery") { if (!E || E.W !== W) { E = createEngine(W, H); film = null; } const im = gallery(E, job.data, job.what, job.which); c.drawImage(im, 0, 0); await done(await new Promise((r) => cv.toBlob(r, "image/jpeg", .9))); }
      if (job.type === "sheet") { const f = await get(job, W), w = job.tile, h = w * 9 / 16, p = document.createElement("canvas"); p.width = w * job.cols; p.height = h * Math.ceil(job.at.length / job.cols); const g = p.getContext("2d"); for (let i = 0; i < job.at.length; i++) { const t = job.at[i], x = (i % job.cols) * w, y = Math.floor(i / job.cols) * h; g.drawImage(alive(f.render(t, { most: job.most ?? 4 }), t, f), x, y, w, h); const s = `${t.toFixed(1)}s  ${f.sceneAt(t).k.view_.name}`; g.font = "bold 13px sans-serif"; g.fillStyle = "#000b"; g.fillRect(x, y, g.measureText(s).width + 10, 18); g.fillStyle = "#fff"; g.fillText(s, x + 5, y + 13); } await done(await new Promise((r) => p.toBlob(r, "image/jpeg", .87))); }
      if (job.type === "video") {
        // The card's encoder can be busy or refuse to start. The piece is then tried again, and at last encoded without the card.
        const f = await get(job, W); let chunks, last;
        for (const how of ["prefer-hardware", "prefer-hardware", "prefer-software"]) {
          chunks = []; let err; const enc = new VideoEncoder({ output: (q) => { const b = new Uint8Array(q.byteLength); q.copyTo(b); chunks.push(b); }, error: (e) => (err = e) });
          try {
            enc.configure({ codec: "avc1.640033", width: W, height: H, bitrate: 9e6, framerate: 24, hardwareAcceleration: how, latencyMode: "quality", avc: { format: "annexb" } });
            for (let i = job.from; i < job.to; i++) { c.drawImage((i - job.from) % 6 ? f.render(i / 24) : alive(f.render(i / 24), i / 24, f), 0, 0); const v = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / 24), duration: 41667 }); if (err) { v.close(); throw err; } enc.encode(v, { keyFrame: (i - job.from) % 48 === 0 }); v.close(); while (enc.encodeQueueSize > 6 && !err) await wait(4); if (err) throw err; if ((i - job.from) % 12 === 0) J(`/tick?id=${job.id}&n=${i - job.from + 1}`, ""); }
            await enc.flush(); if (err) throw err; enc.close(); last = null; break;
          } catch (e) { last = e; try { enc.close(); } catch {} if (!/encod/i.test(String(e))) break; await wait(700); }
        }
        if (last) throw last; await done(new Blob(chunks));
      }
    } catch (e) { await J("/fail?id=" + job.id, String(e.stack ?? e)); film = null; if (/^Error: GPU|encod/i.test(String(e))) { location.reload(); return; } }
  }
  window.close();
})();
