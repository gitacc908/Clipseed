import { V, abs, max, tan, PI } from "../toontales/engine.js";

// The three framing samples used to rank candidate cameras can miss
// a jump, a foreground head or a hand crossing the eyes. Recheck the
// strongest angles for the whole take before accepting a compromise.
export function faceCoverage(k, v, c, t, ids, result, height) {
  let cropped = 0, covered = 0, missing = 0, detail = 0, shown = 0;
  for (const id of ids) {
    const actor = k.actors[id], f = result.faces[id];
    if (!actor.root.visible || !f) continue;
    const h = V(...k.headAt(id, t)), p = h.clone().project(k.cam);
    const top = h.clone().add(V(0, c.under ? actor.headR : actor.tall - actor.headY - .05, 0)).project(k.cam);
    if (abs(p.x) > .98 || abs(p.y) > .98 || p.z > 1 ||
        top.y > 1.04 && !["face", "over"].includes(v.size)) cropped++;
    if (f.own > 14 && f.share < .93 && !v.s.gag) covered += 1 - f.share;
    if (f.own <= 8 && !v.s.gag) missing++;
    const size = actor.headR / h.distanceTo(k.cam.position) / tan(k.cam.fov * PI / 360);
    const expected = max(8, (size * height / 2) ** 2 * 2.1);
    detail += max(0, .56 - f.seen / expected);
    shown += f.seen > 8 ? 1 : 0;
  }
  return { cropped, covered, missing, detail, shown };
}

export function coverageCost(frames) {
  let out = 0, hidden = 0, unseen = 0, loss = 0;
  for (const f of frames) {
    if (f.cropped) out++;
    if (f.covered > .12) hidden++;
    if (!f.shown) unseen++;
    loss += f.detail + 2 * f.missing + 5 * f.covered + 3 * f.cropped + 2 * max(0, .95 - f.depth);
  }
  // A brief overlap during a crossing is different from cutting
  // through the middle of an entire performance.
  return loss / frames.length + (out > 2 ? 6 : 0) + (hidden > 2 ? 6 : 0) +
    (unseen > 2 && unseen > .4 * frames.length ? 9 : 0);
}

export function adjustCoverage({ k, v, make, ranked, measure, away }) {
  const trials = ranked.slice(0, 8);
  for (const c of ranked.slice(0, 4)) {
    if (away) for (const dist of [1.14, 1.29]) trials.push(make(c.az0, c.el, dist));
    for (const delta of [-.24, .24]) {
      trials.push(make(c.az0 + delta, c.el, away ? 1.16 : 1));
      trials.push(make(c.az0 + delta, c.el + (c.el > .58 ? -.19 : .25), away ? 1.16 : 1));
    }
  }
  const samples = trials.map(() => []);
  for (let t = v.from + .02; t < v.to; t += .125) {
    k.act(t);
    trials.forEach((c, i) => samples[i].push(measure(c, t)));
  }
  const scores = samples.map((s, i) => coverageCost(s) + (i ? .125 : 0) + .55 * abs(trials[i].dk - 1));
  return trials[scores.indexOf(Math.min(...scores))];
}
