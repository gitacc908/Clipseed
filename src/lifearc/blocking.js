import { THREE, V, cl, mix, S } from "../toontales/engine.js";
import { over } from "../toontales/acting.js";
import { HAND } from "../toontales/cast.js";

// The hip solver already accounts for seat height. Keep the actor's root
// on the floor while sitting and find a way back to an actual aisle.
export const onSeat = (seat) => ({ ...seat, y: 0 });

// A new arrival has no direction of travel yet. Prefer open space on
// either side of the person or object the director used as a mark.
export function adjacentMark(anchor, distance, available) {
  for (const radius of [distance, distance + .45, distance + .9]) {
    for (const angle of [0, Math.PI, -.8, -2.34, .8, 2.34, -Math.PI / 2, Math.PI / 2]) {
      const x = anchor.x + radius * Math.cos(angle), z = anchor.z + radius * Math.sin(angle);
      if (available(x, z)) return { x, z, yaw: 0 };
    }
  }
}

export function stepFrom(seat, forward, free) {
  if (free(forward.x, forward.z)) return forward;
  for (const r of [.59, .76, .93]) {
    for (const angle of [1.33, -1.33, Math.PI / 2, -Math.PI / 2, 1.92, -1.92, 2.36, -2.36]) {
      const x = seat.x + Math.sin(seat.yaw + angle) * r, z = seat.z + Math.cos(seat.yaw + angle) * r;
      if (free(x, z)) return { x, z };
    }
  }
  return forward;
}

// Adjacent furniture can occupy the usual mark behind a desk or in front
// of a chair. Search laterally first, keeping the same side of the desk.
export function clearMark(mark, free) {
  if (mark.y || mark.out || free(mark.x, mark.z, .12)) return mark;
  for (let step = 1; step <= 9; step++) {
    for (const delta of [Math.PI / 2, -Math.PI / 2, 0, Math.PI, 2.13, -2.13, .97, -.97]) {
      const angle = (mark.yaw ?? 0) + delta;
      const x = mark.x + Math.sin(angle) * step * .115, z = mark.z + Math.cos(angle) * step * .115;
      if (free(x, z, .18)) return { ...mark, x, z };
    }
  }
  return mark;
}

export function performance(shots) {
  const tracks = new Map();
  for (const s of shots) for (const { on, after, who, hold, ...pose } of s.poses ?? []) {
    const at = s.at[on] + after;
    const list = tracks.get(who) ?? [];
    const { look, turn, nod, tilt, ...body } = pose;
    const head = Object.fromEntries(Object.entries({ turn, nod, tilt }).filter(([, v]) => v != null));
    list.push({ at, hold, body, head, eyes: look && { look } });
    tracks.set(who, list);
  }
  for (const list of tracks.values()) list.sort((a, b) => a.at - b.at);
  return (id, t, body) => {
    for (const { at, hold, body: move, head, eyes } of tracks.get(id) ?? []) {
      const inTime = t - at, outTime = inTime - hold;
      if (inTime < -.33 || outTime > .39) continue;
      // Lead the change of focus with the pupils. Arrive with the hands
      // on the word, then let the neck settle just after the shoulders.
      body = over(body, eyes, S(-.33, -.21, inTime) * S(.2, 0, outTime));
      body = over(body, head, S(-.29, -.04, inTime) * S(.39, .035, outTime));
      body = over(body, move, S(-.26, 0, inTime) * S(.33, 0, outTime));
    }
    return body;
  };
}

/** A moving floor is registered as a real spot before walk planning. Its
 * normal and the riders' feet use the same clock, including on a seek. */
export function platformOf(shot, place, items, controls) {
  const spec = shot.props?.find((p) => p.platform);
  if (!spec) return;
  const { what, platform } = spec, item = items[what];
  const loc = place.spots[spec.at] ?? place.spots.center;
  const box = new THREE.Box3().setFromObject(item.inner, true);
  const size = box.getSize(V()), wide = size.x > size.z;
  const scale = platform / Math.max(size.x, size.z, .03), center = box.getCenter(V());
  item.inner.rotation.y = wide ? 0 : Math.PI / 2;
  item.inner.scale.multiplyScalar(scale);
  center.applyAxisAngle(V(0, 1, 0), item.inner.rotation.y).multiplyScalar(-scale);
  item.inner.position.set(center.x, -box.min.y * scale, center.z);
  item.r = platform / 2;
  item.center = V(0, size.y * scale * .5, 0);
  const depth = Math.min(size.x, size.z) * scale, height = Math.min(.36, size.y * scale);
  const riders = shot.cast?.filter((a) => a.at === what).map((a) => a.who) ?? [];
  place.spots[what] = { x: loc.x, z: loc.z, yaw: 0 };
  const land = !riders.length && item.anim?.ground != null;
  if (land) item.inner.position.y = -item.anim.ground * scale + .004;
  const roll = (t) => land ? 0 : .052 * Math.sin(t * 2.6 + .3);
  const level = (t) => land ? cl(controls(what, t)?.rise ?? 0, -.26, .035) : .048 + .023 * Math.sin(t * 1.94) + (controls(what, t)?.rise ?? 0);
  const p = {
    what,
    spot(id) {
      const dx = riders.length < 2 ? 0 : platform * .42 * (riders.indexOf(id) / (riders.length - 1) - .5);
      return { x: loc.x + dx, z: loc.z, yaw: 0 };
    },
    floor(x, z, t) {
      const dx = x - loc.x, dz = z - loc.z;
      const on = S(-.14, .14, platform / 2 - Math.abs(dx)) * S(-.14, .14, depth / 2 - Math.abs(dz));
      return on * (level(t) + height * .67 + Math.sin(roll(t)) * dx);
    },
    pose(t) {
      item.root.visible = true;
      item.root.position.set(loc.x, level(t), loc.z);
      item.root.rotation.set(0, land ? item.anim.facing ?? 0 : 0, roll(t));
      item.anim?.(0, t, controls(what, t));
    },
  };
  item.platform = p;
  return p;
}

// Solve a pass on one side of the other actor for the whole encounter.
// A per-frame push along the line of centres would swap sides abruptly
// when two people walk through the same point in opposite directions.
function passEachOther(a, b, count, distance) {
  const gap = (i) => {
    const p = a[i], q = b[i];
    return p && q ? Math.hypot(p.x - q.x, p.z - q.z) : Infinity;
  };
  for (let n = 0; n < count; n++) {
    if (gap(n) > distance * 1.2) continue;
    let best = n, end = n;
    while (end + 1 < count && gap(end + 1) <= distance * 1.2) {
      end++;
      if (gap(end) < gap(best)) best = end;
    }
    if (gap(best) < distance) {
      const dx = (i) => a[i].x - b[i].x, dz = (i) => a[i].z - b[i].z;
      const vx = dx(end) - dx(n), vz = dz(end) - dz(n);
      const speed = Math.hypot(vx, vz);
      const crossing = speed > .1 && (dx(end) * dx(n) + dz(end) * dz(n) < 0 || gap(best) < .06);
      let x = dx(best), z = dz(best);
      if (crossing) {
        const sign = x * vz - z * vx < 0 ? -1 : 1;
        x = sign * vz / speed;
        z = -sign * vx / speed;
      } else if (gap(best) > .001) {
        x /= gap(best); z /= gap(best);
      } else x = 1;
      const travel = (path) => Math.hypot(path[end].x - path[n].x, path[end].z - path[n].z);
      const da = travel(a), db = travel(b);
      const weight = da + db < .04 ? .5 : cl(da / (da + db), .08, .92);
      for (let i = n; i <= end; i++) {
        if (gap(i) >= distance) continue;
        const tangent = z * dx(i) - x * dz(i);
        const needed = Math.sqrt(Math.max(0, distance ** 2 - tangent ** 2)) - x * dx(i) - z * dz(i);
        a[i].x += x * needed * weight; a[i].z += z * needed * weight;
        b[i].x -= x * needed * (1 - weight); b[i].z -= z * needed * (1 - weight);
      }
    }
    n = end;
  }
}

// Precompute once. A symmetric filter is independent of frame-rendering
// order and preserves the same pass even on a jump straight to the middle.
export function walkPaths(actors, base, start, end, platform) {
  const list = Object.values(actors);
  if (list.length < 2 && !platform) return base;
  const step = 1 / 24, count = Math.max(2, Math.ceil((end - start) / step) + 1);
  const paths = list.map((actor) => Array.from({ length: count }, (_, i) => {
    const t = start + i * step;
    if (!actor.vis.findLast((v) => v.t <= t)?.on) return;
    const { x, z } = base(actor.id, t);
    return { x, z, x0: x, z0: z };
  }));
  for (let pass = 0; pass < (list.length > 2 ? 4 : 1); pass++) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      passEachOther(paths[i], paths[j], count, (list[i].headR + list[j].headR) * .99);
    }
  }
  const offsets = new Map();
  list.forEach(({ id }, j) => {
    const path = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      if (!paths[j][i]) continue;
      let weight = 0;
      for (let d = -3; d <= 3; d++) {
        const p = paths[j][cl(i + d, 0, count - 1)];
        if (!p) continue;
        const w = 4 - Math.abs(d);
        path[2 * i] += (p.x - p.x0) * w;
        path[2 * i + 1] += (p.z - p.z0) * w;
        weight += w;
      }
      path[2 * i] /= weight;
      path[2 * i + 1] /= weight;
    }
    offsets.set(id, path);
  });
  return (id, t) => {
    const p = base(id, t), path = offsets.get(id);
    const n = cl((t - start) / step, 0, count - 1), i = Math.min(count - 2, Math.floor(n));
    p.x += mix(path[i * 2], path[i * 2 + 2], n - i);
    p.z += mix(path[i * 2 + 1], path[i * 2 + 3], n - i);
    if (platform) p.y += platform.floor(p.x, p.z, t);
    return p;
  };
}

// A long object points where the performer presents it. Its origin stays at
// the palm. Explicit wrist rotations take priority over the reach heuristic.
export function wristRotation(rot, grip, pose, angle, left = false) {
  if (angle) {
    rot.x += angle[0] * Math.PI / 180;
    rot.y += angle[1] * Math.PI / 180;
    rot.z += angle[2] * Math.PI / 180;
    return;
  }
  if (grip !== "stick" && grip !== "pole") return;
  // A stock gesture such as a laugh can take over from the directed
  // coordinates mid-shot. Resolve its named pose before reading depth.
  const hand = left ? pose.L : pose.R;
  const target = typeof hand === "string" ? HAND[hand] : hand;
  const extend = S(.46, .69, target?.[2] ?? 0) * S(.03, .25, pose.lean ?? 0);
  rot.z = (left ? -1 : 1) * mix(-.31, .12, extend);
  rot.x = mix(rot.x, 1.41, extend);
}

// A technical miniature is allowed to exist solely in the cutaway.
// Stage directions sometimes also park these at the edge of the set.
export function studyOnly(shots) {
  const cutaways = new Set(), used = new Set();
  for (const s of shots) {
    for (const v of s.views) for (const id of v.of ?? []) (v.study ? cutaways : used).add(id);
    for (const a of s.acts) { used.add(a.what); used.add(a.to); }
    for (const c of s.cast ?? []) { used.add(c.holds); used.add(c.at); }
    for (const p of s.props ?? []) if (p.platform) used.add(p.what);
  }
  return new Set([...cutaways].filter((id) => !used.has(id)));
}

// A fall rotates about the root. A child with a large head must land on
// the actual floor rather than having its back and eyes go through it.
export function headRoom(actors) {
  const standing = [];
  for (const a of Object.values(actors)) {
    if (!a.root.visible || a.pet || !a.sc) continue;
    const p = V().setFromMatrixPosition(a.head.matrixWorld);
    if (a.sc.rotation.x < -.31) {
      const floor = a.root.position.y + a.headR * 1.02;
      if (p.y < floor) {
        a.sc.position.y += floor - p.y;
        a.root.updateMatrixWorld(true);
      }
      continue;
    }
    standing.push({ a, p });
  }
  // The path solver keeps feet apart. A kneel, lean or hug can still
  // bring two heads together. Ease their torsos apart over the planted feet.
  for (let i = 0; i < standing.length; i++) for (let j = i + 1; j < standing.length; j++) {
    const { a, p } = standing[i], { a: b, p: q } = standing[j];
    const space = a.headR + b.headR, distance = p.distanceTo(q);
    if (distance >= space) continue;
    const dx = p.x - q.x, dz = p.z - q.z;
    const axis = Math.max(.09, Math.hypot(dx, dz));
    const push = Math.min(.19, (space - distance) * .59);
    for (const [actor, pos, sign] of [[a, p, 1], [b, q, -1]]) {
      const body = actor.now, c = Math.cos(body.yaw), s = Math.sin(body.yaw);
      const offset = sign * push / (axis * actor.size);
      body.lean = (body.lean ?? 0) + (s * dx + c * dz) * offset;
      body.side = (body.side ?? 0) - (c * dx - s * dz) * offset;
      actor.pose(body);
      actor.root.updateMatrixWorld(true);
      pos.setFromMatrixPosition(actor.head.matrixWorld);
    }
  }
}

// Mounted models use the same mechanism as their close-ups. Ask the model
// for its actual extents so its floor contact, operating spot and obstacle
// agree even if the artist put the handle away from its centre.
export function mountModels(specs, place, items, control, start, shadow) {
  for (const { what, x, z, span, turn = 0 } of specs ?? []) {
    const it = items[what];
    const box = new THREE.Box3().setFromObject(it.inner, true);
    const size = box.getSize(V()), center = box.getCenter(V());
    const scale = span / Math.max(size.x, size.y, size.z, .01);
    it.inner.scale.multiplyScalar(scale);
    it.inner.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    size.multiplyScalar(scale);
    shadow?.(it.root, size.x * 1.76, size.z * 1.76, .56);
    it.center.set(0, size.y / 2, 0);
    it.r = span / 2;
    it.where = { x, z, y: size.y / 2 };
    it.st.push({ t: start, type: "at", x, z, y: 0, yaw: turn });
    it.root.rotation.y = turn;
    it.root.position.set(x, 0, z);
    it.rotor = it.anim.rotor?.();
    const c = Math.cos(turn), s = Math.sin(turn), reach = size.z / 2 + .54;
    const w = (Math.abs(c * size.x) + Math.abs(s * size.z)) * .5;
    const d = (Math.abs(c * size.z) + Math.abs(s * size.x)) * .5;
    place.boxes.push({ alias: what, x0: x - w, x1: x + w, z0: z - d, z1: z + d, h: size.y });
    const spot = { x: x + s * reach, z: z + c * reach, yaw: turn + Math.PI,
      cx: x, cz: z, piece: 1, h: size.y, w, contact: [x + s * size.z * .5, Math.min(1.3, size.y * .62), z + c * size.z * .5] };
    if (it.anim.contact) {
      // Stand the working shoulder opposite the middle of the handle's
      // arc. A lever can extend far beyond a pedestal at full travel.
      const samples = [0, .5, 1].map((work) => {
        it.anim(work, start, { work });
        const p = it.anim.contact();
        return { x: c * (p.x - x) - s * (p.z - z), z: s * (p.x - x) + c * (p.z - z) };
      });
      it.anim(0, start, control(what, start));
      const mid = samples.reduce((v, p) => v + p.x / samples.length, .104);
      const front = Math.max(size.z / 2 + .177, ...samples.map((p) => p.z + .296));
      spot.x = x + c * mid + s * front;
      spot.z = z - s * mid + c * front;
      spot.contact = it.anim.contact().toArray();
    }
    place.spots[what] = spot;
    let use = 0;
    place.uses[what] = (u) => { use = u; };
    it.mounted = (t) => {
      it.root.visible = true;
      it.anim(use, t, control(what, t));
    };
  }
}

// World-space reach on the moving handle. Blend back to the keyed
// performance when released, keeping an occupied hand on its prop.
export function operate(actor, body, t, holding) {
  for (const { at, until, target } of actor.operations ?? []) {
    const weight = S(at - .39, at, t) * S(until + .32, until, t);
    if (!weight || body.walk !== undefined) continue;
    const side = holding ? "L" : "R";
    const p = target(0, body).toArray();
    const low = cl((actor.hip * 1.14 - p[1]) / actor.size);
    const grip = {
      [side]: { w: p, k: 1, limit: .79, b: "chest" },
      ["curl" + side]: .16 + .72 * S(at - .09, at + .04, t) * S(until + .14, until, t),
      lean: .112 + low * .48,
      crouch: Math.max(body.crouch ?? 0, low * .94),
    };
    body = over(body, grip, weight);
  }
  return body;
}

// Some performances key both arms through the operation, without a generic
// use action. Attach only a reaching, closing hand, only at the machine
// where its owner is stationed, and only in a take that operates it.
export function keyedGrip(shots, items) {
  const marks = new Map(), tracks = new Map();
  for (const s of shots) {
    for (const c of s.cast ?? []) marks.set(c.who, c.at);
    const driven = new Set((s.effects ?? []).filter((e) => e.work !== undefined).map((e) => e.what));
    for (const pose of s.poses ?? []) {
      const id = marks.get(pose.who), it = items[id];
      if (!driven.has(id) || !it?.mounted || !it.anim.contact) continue;
      const at = s.at[pose.on] + pose.after, end = at + pose.hold;
      const hands = ["L", "R"].filter((key) => pose[key]?.[2] > .43 && pose["curl" + key] > .69);
      if (!hands.length) continue;
      const keys = tracks.get(pose.who) ?? [];
      for (const hand of hands) {
        const prev = keys.findLast((k) => k.hand === hand);
        if (prev && prev.it === it && at - prev.end <= .38) prev.end = Math.max(prev.end, end);
        else keys.push({ it, hand, at, end });
      }
      tracks.set(pose.who, keys);
    }
  }
  if (!tracks.size) return;
  return (actor, body, t, held, leftBusy) => {
    for (const { it, hand, at, end } of tracks.get(actor.id) ?? []) {
      if (t < at - .27 || t > end + .29 || (hand === "L" ? leftBusy : held && !held.cord)) continue;
      const d = hand === "R" ? 1 : -1;
      const p = it.anim.contact(d * .052 * actor.size, body);
      const range = Math.hypot(body.x - p.x, body.z - p.z) / actor.size;
      const weight = S(at - .27, at, t) * S(end + .29, end, t) * S(1.24, .96, range);
      if (!weight) continue;
      // When pulling above the shoulder, keep the weight on the planted
      // feet and let the actor lean back as the handle comes down.
      const high = S(.34, .65, (p.y - actor.hip) / actor.size);
      const lean = Math.max(body.lean ?? 0, -.22 + .173 * high);
      const crouch = Math.min(body.crouch ?? 0, .62 - .54 * high);
      body = over(body, { [hand]: { w: p.toArray(), k: 1, limit: .8, b: "chest" }, lean, crouch }, weight);
    }
    return body;
  };
}

// A performer lying at a table needs a mark for the shoulders, not
// for the feet. Leave room for the central pedestal and a neighbouring
// performer, then move out past the lip before sitting up.
export function sharingCover(shot) {
  return /\b(?:shoulder to shoulder|side by side|both (?:lie |crawl |hide )?under)\b/i.test(shot.story);
}

export function underTable(shot, cast, top, actor) {
  if (!top || top.y < actor.headR * 2 + .17 || !/\b(underside|below|beneath|under|between the [^.]{0,24}legs)\b/i.test(shot.story)) return;
  const together = sharingCover(shot);
  const line = shot.cast.filter((a) => a.pose === "lie" && (a.at === cast.at || together));
  const i = line.indexOf(cast);
  if (i < 0 || line.length > 2) return;
  const side = (i ? 1 : -1) * Math.max(.279, actor.headR + .048);
  const depth = Math.max(.28, top.d / 2);
  const along = actor.headY + (line.length > 1 ? depth * .97 : Math.min(.205, depth * .51));
  const c = Math.cos(top.yaw), s = Math.sin(top.yaw);
  return {
    x: top.x + c * side + s * (along + depth + .23),
    z: top.z - s * side + c * (along + depth + .23),
    yaw: top.yaw, side, height: top.y, offset: depth + .23, top,
  };
}

// Pathfinding normally steers around standing marks. A person lying
// under a surface also occupies the space from the lip to their feet.
export function floorSpace(paths, pose, actors, except) {
  for (const [id, p] of Object.entries(pose)) {
    if (!p?.under || id === except) continue;
    const { x, z, yaw, offset } = p.under;
    const length = actors[id].headY + offset;
    for (let d = .32; d < length; d += .24)
      paths.push([x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, .455]);
  }
}

export function pronePose(actor, body, under, amount) {
  const lift = Math.min(.32, (under.height - .145) / actor.size - .31);
  const q = { ...body };
  const wt = S(.41, .94, amount);
  q.nod = mix(q.nod || 0, cl((q.nod || 0) * .46 + .65, .39, .78), wt);
  q.lean = mix(q.lean || 0, 0, wt);
  q.turn = mix(q.turn || 0, (q.turn || 0) * .56 - under.side * .76, wt);
  q.crouch = (q.crouch || 0) * (1 - wt);
  q.yaw += Math.atan2(Math.sin(under.yaw - q.yaw), Math.cos(under.yaw - q.yaw)) * wt;
  for (const side of ["L", "R"]) if (Array.isArray(q[side])) {
    const [x, y, z] = q[side];
    q[side] = [x, mix(y, Math.min(y, .29), wt), mix(z, Math.min(z, lift), wt)];
  }
  return q;
}

// Putting something away has different continuity from setting it down.
// Keep both the owner and the pocket in the track so a later pickup starts
// on the same moving coat, even when the renderer seeks backwards.
export function freeHands(shot, items) {
  // Keep the face clear even when direction puts a loose sheet in the
  // mouth to free both hands. Tuck it under the collar on that word.
  if (!/\b(?:between|in) (?:her |his |their |the )?teeth\b/i.test(shot.story) ||
      !/\bboth hands\b/i.test(shot.story)) return [];
  const release = [];
  for (const { who, holds } of shot.cast ?? []) {
    if (!items[holds]?.document || shot.acts.some((a) => a.who === who && a.what === holds && a.do !== "read")) continue;
    const use = shot.acts.find((a) => a.who === who && a.do === "use" && items[a.what]?.mounted);
    if (!use) continue;
    const at = shot.at.teeth ?? Math.max(shot.start, shot.at[use.on] - .56);
    release.push({ on: "start", after: at - shot.start, who, do: "put", what: holds, to: who, collar: true });
  }
  return release;
}

export function stow(item, actor, t, collar = false) {
  const left = !!item.st.at(-1)?.left;
  item.st.push({ type: "pocket", who: actor.id, left, t, collar });
  (actor.pockets ??= []).push({ t, left, collar });
  if (!left) actor.hold.push({ t, what: null });
  item.pocket = actor.id;
  item.where = item.by = null;
}

export function reachPocket(actor, body, t) {
  for (const mark of actor.pockets) {
    const dt = t - mark.t;
    if (dt < -.32 || dt > .43) continue;
    const side = mark.left ? "L" : "R";
    const w = S(-.32, 0, dt) * (1 - S(.19, .43, dt));
    const slip = mark.take ? S(.19, -.03, dt) : S(-.03, .19, dt);
    body = over(body, { [side]: mark.collar ? [.018, .695 - slip * .131, .36 - slip * .143] : [-.064, .432 - slip * .133, .285 - slip * .072],
      ["curl" + side]: .77 - .37 * slip, nod: .23, look: [mark.left ? .5 : -.5, -.7] }, w);
  }
  return body;
}

export function pocketPosition(actor, state) {
  const anchor = actor.torso;
  return [anchor.localToWorld(V(state.left ? .092 : -.092, state.collar ? .472 : .292, .1)),
    anchor.getWorldQuaternion(new THREE.Quaternion())];
}

// A visitor kneeling at the head of a bed must be close enough to take
// something without making the sleeper walk to the foot of the bed.
export function bedside(bed, free) {
  const s = Math.sin(bed.yaw), c = Math.cos(bed.yaw);
  for (const along of [.49, .68, .35]) for (const sign of [1, -1]) {
    const x = bed.x + sign * c * .91 + s * along;
    const z = bed.z - sign * s * .91 + c * along;
    if (free(x, z, .18)) return { x, z, yaw: bed.yaw - sign * Math.PI / 2 };
  }
}

export function exchangeAtBed(patient, visitor, bed, near, t, source, target) {
  const s = Math.sin(bed.yaw), c = Math.cos(bed.yaw);
  const side = Math.sign((near.x - bed.x) * c - (near.z - bed.z) * s) || 1;
  // Bring the shared object clear of the folded edge of the covers.
  // Both actors can reach it just in front of the visitor's shoulder.
  const elevation = .735 * Math.min(1, patient.size ?? 1, visitor.size ?? 1);
  const center = V(bed.x + c * side * .37 + s * .66, bed.y + elevation, bed.z - s * side * .37 + c * .66);
  const transfer = (actor, patientSide) => {
    const giving = actor.id === source.who;
    const hand = (giving ? source : target).left ? "L" : "R";
    const mark = center.clone();
    mark.y += giving ? .035 : -.035;
    (actor.bedside ??= []).push({ t, mark, hand, giving, patientSide, side, bed });
  };
  transfer(patient, true);
  transfer(visitor, false);
}

export function bedsidePose(actor, body, t, onBed) {
  const event = actor.bedside.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a);
  const { t: at, mark, hand, giving, patientSide, side, bed } = event;
  if (patientSide && !onBed || !patientSide && Math.hypot(body.x - bed.x, body.z - bed.z) > 1.45) return body;
  if (!patientSide && body.crouch > 0) {
    // Lean towards the pillow. The lower bound for the hands is the
    // surface of the covers, even after an authored kneel and reach.
    body.crouch = Math.min(body.crouch, .74);
    body.lean = cl((body.lean ?? 0) * .34, -.07, .107);
    body.nod = cl((body.nod ?? 0) * .5 + .16, .06, .4);
    const c = Math.cos(bed.yaw), s = Math.sin(bed.yaw);
    const rest = (h, along, y) => {
      const x = bed.x + side * c * .535 + along * s;
      const z = bed.z - side * s * .535 + along * c;
      body[h] = { w: [x, bed.y + y, z], limit: .775, k: 1, b: "chest" };
    };
    rest("L", .27, .158);
    rest("R", .756, !giving ? mix(.134, .31, S(at, at + .45, t)) : .134);
  }
  {
    const dt = t - at;
    const wt = S(-.5, -.055, dt) * S(1.17, .64, dt);
    if (wt) {
      const reach = { w: mark.toArray(), limit: .775, k: 1, b: [.21, .45, .4] };
      const rest = body[hand]?.w;
      body = over(body, { [hand]: reach, ["curl" + hand]: giving ? mix(.75, .28, S(-.2, .18, dt))
        : mix(.16, .92, S(.04, .68, dt)) }, wt);
      if (rest) body[hand] = { ...reach, w: rest.map((x, i) => mix(x, reach.w[i], wt)) };
    }
    if (patientSide) {
      body.turn = cl((body.turn ?? 0) * .47 + side * .47, -.86, .86);
      body.nod = cl((body.nod ?? 0) * .62 + .39, .08, .68);
    }
  }
  return body;
}

// Convert a world-space hand target to the arm solver's upright space.
// Mirror the rotation and offset that will be applied to the whole rig.
export function localReach(body, amount, lift, slide) {
  const origin = V(body.x, (body.y ?? 0) + (body.hop ?? 0), body.z);
  for (const side of ["R", "L"]) {
    const target = body[side];
    if (!target?.w) continue;
    const p = V(...target.w).sub(origin).applyAxisAngle(V(0, 1, 0), -body.yaw);
    p.y -= lift;
    p.z -= slide;
    p.applyAxisAngle(V(1, 0, 0), amount * Math.PI / 2).applyAxisAngle(V(0, 1, 0), body.yaw).add(origin);
    body[side] = { ...target, w: p.toArray() };
  }
  return body;
}
