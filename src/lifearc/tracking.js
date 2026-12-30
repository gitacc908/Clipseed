// Plan the camera against the performed action. For example, a raised
// lantern can travel a metre above the generic chest-height grip. Recording
// world positions once keeps every candidate angle on exactly the same path.
import { groupAt } from "./multiples.js";
import { V, mix, cl } from "../toontales/engine.js";

export function trackAction(k) {
  const actors = Object.values(k.actors);
  const items = Object.values(k.items);
  if (!actors.length && !items.length) return;
  const carriages = new Map(), changes = new Map(), faults = new Map(), tips = new Map();
  const heads = new Map(), props = new Map(), controls = new Map(), rate = 24;
  const count = Math.max(2, 1 + Math.ceil((k.T1 - k.T0) * rate));
  function record(track, id, t, point) {
    if (!track) return;
    if (point && !point.every(Number.isFinite))
      throw new Error(`Invalid position for ${id} at ${t.toFixed(2)} s`);
    track.push(point);
  }
  for (const a of actors) heads.set(a.id, []);
  for (const p of items) props.set(p.id, []);
  for (const p of items) if (p.platform && p.anim?.detail) {
    carriages.set(p.id, []);
    changes.set(p.id, []);
    if (p.anim.fault) faults.set(p.id, []);
  }
  for (const p of items) if (p.touches) tips.set(p.id, []);
  for (const p of items) if (p.mounted && p.anim.contact) controls.set(p.id, []);
  const prev = k.quick;
  k.quick = true;
  try {
    for (let i = 0; i < count; i++) {
      const t = Math.min(k.T1, k.T0 + i / rate);
      k.act(t);
      for (const a of actors) {
        record(heads.get(a.id), a.id, t, a.root.visible ? V().setFromMatrixPosition(a.head.matrixWorld).toArray() : null);
      }
      for (const p of items) {
        record(props.get(p.id), p.id, t, p.root.visible ? p.root.localToWorld(p.center.clone()).toArray() : p.worn?.toArray() ?? null);
        if (carriages.has(p.id)) {
          record(carriages.get(p.id), p.id, t, p.anim.detail(false).toArray());
          record(changes.get(p.id), p.id, t, p.anim.detail(true).toArray());
          if (faults.has(p.id)) record(faults.get(p.id), p.id, t, p.anim.fault.center().toArray());
        }
        if (tips.has(p.id)) record(tips.get(p.id), p.id, t, p.tip?.toArray() ?? null);
        if (controls.has(p.id)) record(controls.get(p.id), p.id, t, p.anim.contact().toArray());
      }
    }
  } finally { k.quick = prev; }
  // Keep the director's analytic paths for offstage actors and props. The
  // underlying animation still runs at the exact shutter time, without a
  // dependency between the camera and the actor looking at its subject.
  const sample = (tracks, fallback) => (id, t) => {
    const path = tracks.get(id);
    if (!path) return fallback(id, t);
    const n = cl((t - k.T0) * rate, 0, count - 1);
    const i = Math.min(count - 2, Math.floor(n)), a = path[i], b = path[i + 1];
    if (!a || !b) return (a ?? b)?.slice() ?? fallback(id, t);
    return [mix(a[0], b[0], n - i), mix(a[1], b[1], n - i), mix(a[2], b[2], n - i)];
  };
  k.headAt = sample(heads, k.headAt);
  k.itemAt = sample(props, k.itemAt);
  if (carriages.size) {
    k.travelAt = sample(carriages, k.itemAt);
    k.changeAt = sample(changes, k.itemAt);
    k.faultAt = sample(faults, k.itemAt);
  }
  if (tips.size) k.tipAt = sample(tips, k.itemAt);
  if (controls.size) k.gripAt = sample(controls, k.itemAt);
}

// For action inserts the lever is the subject. Keep framing the complete
// machine on an establishing shot, even if it is named before the cast.
export function propFrame(k, id, t, size, feature) {
  const p = k.items[id], detail = size === "insert";
  const place = feature === "table" && groupAt(p, t);
  if (place) return [place.center, place.width * .259];
  if (feature === "rotor" && p.rotor)
    return [p.rotor.at, p.rotor.r * ({ insert: .31, face: .66, close: .97 }[size] ?? 1.14)];
  if (p.platform && p.anim?.detail && feature && k.travelAt) {
    if (feature === "fault") return [k.faultAt(id, t), Math.max(.169, p.r * .144)];
    const follow = feature === "change" ? k.changeAt : k.travelAt;
    return [follow(id, t), Math.max(.156, p.r * (detail ? .121 : .216))];
  }
  if (p.platform && !detail) return [k.itemAt(id, t), Math.max(.4, p.r * (size === "wide" ? .95 : .68))];
  // A shallow body of liquid needs enough pixels to distinguish a high
  // meniscus from the lip. Its width, not its diagonal, sets the framing.
  if (detail && p.suspended) return [k.itemAt(id, t),
    p.suspended === "line" ? p.r * 1.12 : Math.max(.113, p.extent.y * .33)];
  if (detail && (p.skid || p.shoe)) return [k.itemAt(id, t), p.shoe ? .33 : .34];
  if (size === "close" && p.touches?.some((e) => t >= e.start - .62 && t <= e.end + .33))
    return [k.tipAt(id, t), .145];
  if (detail && p.cord) return [k.itemAt(id, t), .108];
  if (detail && p.dish) return [k.itemAt(id, t), Math.max(.07, p.extent.x * .29)];
  if (detail && p.bowl) return [k.itemAt(id, t), Math.max(.054, p.extent.x * .274)];
  if (detail && p.platform) return [k.itemAt(id, t), Math.max(.25, p.r * .47)];
  if (detail && p.window) return [k.itemAt(id, t), Math.max(.34, p.r * .94)];
  if (detail && p.document)
    return [k.itemAt(id, t), Math.max(.16, p.extent.y * .57, p.extent.x * .37)];
  if (detail && k.gripAt && p.mounted && p.anim.contact)
    return [k.gripAt(id, t), cl(p.r * .21, .165, .365)];
  return [k.itemAt(id, t), Math.max(p.r * (detail ? 1.15 : 1.1), detail ? .21 : .14)];
}

// For a performance below a work surface the lens has to fit inside the
// opening. Aim from just below the lip, where knees, chairs and the top
// can't all be in front of the performers' eyes. Elevation controls the
// setback. Use a wider lens for a pair and reserve the cut on standing up.
export function belowSurface(k, v, c, t, progress) {
  const heights = c.Q.who.map((id) => k.headAt(id, t));
  const radius = Math.max(...c.Q.who.map((id) => k.actors[id].headR));
  const mid = [0, 1, 2].map((i) => heights.reduce((sum, h) => sum + h[i], 0) / heights.length);
  const dy = Math.max(.1, c.under.height - .128 - mid[1]);
  const push = v.move === "push" ? -.067 : v.move === "pull" ? .08 : -.018;
  const span = Math.max(...heights.map((h) => Math.hypot(h[0] - mid[0], h[2] - mid[2])));
  const distance = Math.max(span ? .48 : .37, dy / Math.tan(c.el)) + push * progress;
  const p = [mid[0] + Math.sin(c.az) * distance, mid[1] + dy, mid[2] + Math.cos(c.az) * distance];
  const width = Math.max(radius * (v.size === "close" ? 2.27 : 2.52), span + radius * 2.32);
  const fov = 360 / Math.PI * Math.atan(width * 9 / 16 / Math.max(.18, Math.hypot(distance, dy) - radius * .62));
  mid[1] += .028;
  return { p, at: mid, fov: cl(fov * (1 + push * progress), 29, 89), roll: 0 };
}
