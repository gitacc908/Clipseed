// A soft prop changes shape when it is carried, thrown or laid down.
// Compute the same folds from the surface, the grip and the clock in
// every worker, including when seeking into the middle of the throw.
import { THREE, V, M, G, O, B, mat, tube, lathe, paint, sin, cos, mix, S, cl } from "../toontales/engine.js";

export function fabricCut(id, spec, shots) {
  if (spec.kit !== "blanket") return;
  const story = shots.map((s) => s.story).join(" ");
  if (/\b(?:long bundle|wrapped parcel|bundle wrapped|shrouded form)\b/i.test(story) &&
      /\b(?:wrapped in|swaddled in|bound with|tied round)\b/i.test(story)) return "bundle";
  if (/(?:stack|pile|blankets|towels|linens)$/i.test(id)) return "stack";
  return spec.scale < .8 ? "rag" : "sheet";
}

// The top corners stay in the clips. A gust travels across the loose
// hem after the top, and the fall shortens as the cloth blows outward.
export function peggedCloth(x, v, t, size, result = V()) {
  const curve = 1 - x * x;
  const gust = .43 * sin(4.46 * t - 2.71 * v - 1.13 * x) + .235 * sin(2.7 * t - x + .28);
  const pleat = sin(14.7 * x + 1.4 * v + .25 * sin(3.31 * t + x)) * .028;
  const angle = gust * (.76 + .24 * v);
  const fall = .86 * v;
  return result.set(.435 * x + v * (.051 * sin(3.71 * t - 1.8 * v) - x * .014),
    -.046 * curve - fall * cos(angle) + .029 * v * sin(7 * x - 3.1 * t),
    (pleat + .026 * sin(8.8 * x + 4 * t - v)) * v + fall * sin(angle)).multiplyScalar(size);
}

export function textile(parent, id, spec, shots) {
  const cut = fabricCut(id, spec, shots), base = spec.color || "#ebdec0";
  if (cut === "bundle") return bundle(parent, base, shots);
  if (cut === "stack") {
    const s = G(parent);
    for (let j = -1; j <= 1; j++) {
      const g = G(s, .015 * j, j * .089, 0);
      g.rotation.y = sin(j * 2) * .107;
      const cloth = mat(j ? base : 0xeddcbe, { wool: true, r: 1 });
      B(g, cloth, 0, 0, 0, .473, .087, .296, .041);
      tube(g, 0x754a49, [[-.206, .012, .146], [0, .014, .149], [.207, .012, .146]], .002);
      tube(g, 0xfff0dc, [[-.206, .021, .146], [0, .022, .149], [.207, .021, .146]], .002);
    }
    return parent;
  }
  const small = cut === "rag";
  const weave = paint(384, 384, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let j = 0; j < w; j += 4) {
      g.fillStyle = "#0000000c"; g.fillRect(j, 0, 1, h);
      g.fillStyle = "#ffffff15"; g.fillRect(0, j, w, 1);
    }
    for (const [inset, width] of [[15, 5], [23, 2]]) {
      g.strokeStyle = "#2c5d768c";
      g.lineWidth = width;
      g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }
  });
  const geo = new THREE.PlaneGeometry(1, 1, 38, 32);
  const sheet = M(parent, geo, mat(weave, { r: 1, both: true }));
  sheet.userData.noInk = true;
  sheet.frustumCulled = false;
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const scale = cl(spec.scale ?? 1, .5, 2.2);
  const point = V();
  const animate = (u, t, state, placement) => {
    const top = placement?.cloth;
    const flight = placement?.type === "spread";
    const progress = flight ? cl((t - placement.t) / placement.D) : 1;
    const spread = !top ? 0 : flight ? S(.04, .84, progress) : 1;
    const drop = flight ? S(.55, 1, progress) : 1;
    const resting = !top && ["at", "fall"].includes(placement?.type);
    const rest = !resting ? 0 : placement.type === "at" ? 1 : S(0, .38, t - placement.t);
    for (let i = 0; i < pos.count; i++) {
      const a = uv.getX(i) * 2 - 1, b = uv.getY(i) * 2 - 1;
      if (placement?.line) {
        peggedCloth(a, (1 - b) / 2, t, placement.line, point);
        pos.setXYZ(i, point.x, point.y, point.z);
        continue;
      }
      const fold = sin(12 * a + .96 * b + .4 * sin(t * 1.75));
      const hem = (1 - b) / 2;
      let x = a * ((small ? .098 : .169) + hem * .106);
      let y = .058 - (small ? .45 : .56) * hem + .016 * fold + .05 * a * a;
      let z = .044 * fold + .037 * sin(5 * a - 3 * b) + .11 * hem * (.65 + .33 * sin(4 * t + a));
      if (rest) {
        x = mix(x, a * .31, rest);
        y = mix(y, -.21 + .04 * fold + .054 * cos(4 * b + a), rest);
        z = mix(z, b * .214, rest);
      }
      if (spread) {
        const w = top.w / scale * .5, d = top.d / scale * .5;
        const overhang = Math.min(.33, top.y * .64 / scale);
        const sx = a * (w + .76 * overhang), sz = b * (d + overhang);
        const ox = Math.max(0, Math.abs(sx) - w), oz = Math.max(0, Math.abs(sz) - d);
        const edge = Math.hypot(ox, oz);
        const crease = .009 + .014 * sin(a * 23 + b * 19);
        const fall = drop * S(0, .047, edge);
        // The edges catch on the table and continue down under gravity.
        const lip = .036 + crease + .12 * edge;
        x = mix(x, sx - Math.sign(a) * Math.max(0, ox - lip) * fall, spread);
        z = mix(z, sz - Math.sign(b) * Math.max(0, oz - lip) * fall, spread);
        const air = .077 * sin(11 * b + a - 8 * progress) + .181 * (1 - a * a);
        y = mix(y, mix(air, .023 + crease * .33 - Math.max(0, edge - .043), drop), spread);
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  animate(0, 0);
  animate.fabric = cut;
  animate.hem = (x, t, size) => peggedCloth(x, 1, t, size);
  return animate;
}

// Wrap a bulky object with gathered ends and a tied band. The wrap
// leaves the person or object underneath completely out of sight.
function bundle(parent, base, shots) {
  const cloth = mat(base, { wool: true, r: .98 });
  const g = G(parent);
  g.rotation.z = -Math.PI / 2;
  const skin = lathe(g, cloth, [[0, -.718], [.069, -.685], [.098, -.65], [.119, -.54],
    [.125, -.39], [.132, -.278], [.151, -.095], [.152, -.045], [.142, 0], [.157, .077],
    [.168, .265], [.173, .322], [.159, .4], [.109, .458], [.136, .551], [.112, .633],
    [.082, .673], [0, .695]]);
  const q = skin.geometry.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const a = Math.atan2(q.getZ(i), q.getX(i)), y = q.getY(i);
    const k = 1 + .023 * sin(14 * a - 5 * y) + .014 * cos(7 * a + y * 2);
    q.setXYZ(i, q.getX(i) * k, y, q.getZ(i) * k * 1.21);
  }
  skin.geometry.computeVertexNormals();
  const warm = shots.some((s) => /\borange (?:scarf|ribbon|band)\b/i.test(s.story));
  const ribbon = mat(warm ? 0xd26023 : 0x99553b, { wool: true });
  const sash = lathe(g, ribbon, [[.158, -.058], [.162, -.052], [.154, -.01], [.161, .028], [.17, .056], [.16, .062]]);
  sash.scale.z = 1.22;
  O(g, ribbon, -.122, .01, .121, .046, .039, .04);
  tube(g, ribbon, [[-.126, 0, .13], [-.09, .05, .198], [-.04, .173, .208], [.066, .241, .213]], .024);
  tube(g, ribbon, [[-.123, 0, .13], [-.107, -.04, .157], [-.05, -.115, .189], [.03, -.16, .2]], .026);
  return parent;
}

export function spreadOver(item, from, top, at, duration) {
  const dest = { x: top.x, y: top.y, z: top.z, yaw: top.yaw ?? 0, cloth: top };
  item.where = { x: top.x, y: top.y, z: top.z };
  item.st.push({ ...dest, type: "spread", t: at, D: duration, from },
    { ...dest, type: "at", quick: 1, t: at + duration });
  item.by = null;
}

// Send the cloth forward, open it in the air and settle on the surface.
export function drapeAt(state, t, w, actor) {
  if (state.type === "at") return [V(state.x, state.y, state.z),
    new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), state.yaw)];
  const u = cl((t - state.t) / state.D);
  const arc = 4 * u * (1 - u);
  const e = S(0, 1, u);
  const x = w.x + .38 * sin(w.yaw), z = w.z + .38 * cos(w.yaw);
  const start = w.y + actor.headY - .44 * actor.size;
  const p = V(mix(x, state.x, e), mix(start, state.y, e) + .46 * arc, mix(z, state.z, e));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(.095 * arc, state.yaw + .21 * arc, 0));
  return [p, q];
}

// A prone body has a different contact surface from a table. Build the
// quilt in the lying actor's coordinates so it follows the mattress,
// leaves the head clear and can be thrown back when the actor rises.
export function coverSleeper(actor, shot) {
  if (!actor.sc || actor.pet) return;
  const wrapped = /\b(?:bundle wrapped|wrapped in|swaddled in)\b/i.test(shot.story);
  if (!wrapped && !/\b(?:under|beneath|covered by|covered with) (?:a |the |one )?(?:\w+ )?(?:blanket|sheet|quilt|duvet)\b/i.test(shot.story)) return;
  const top = (actor.headY - actor.headR) / actor.size - (wrapped ? .07 : .245);
  const width = wrapped ? .52 : .613;
  const base = wrapped ? "#efe6d6" : actor.spec.ink?.trim ?? "#9a8898";
  const group = G(actor.sc);
  const geometry = new THREE.PlaneGeometry(1, 1, 42, 38);
  const point = (u, t) => {
    const side = Math.abs(u);
    const y = mix(-.17, top, t);
    const radius = width * (.92 + .106 * S(.34, .82, t));
    const x = radius * sin(1.69 * u);
    const edge = S(.49, 1, side), foot = S(.13, 0, t);
    const crease = .013 * sin(24 * u - 5 * t) + .015 * cos(26 * t + u * 5);
    const height = .326 + .049 * sin(8 * t) + crease;
    return [x, y, mix(height, -.252, Math.max(edge, foot))];
  };
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...point(uv.getX(i) * 2 - 1, uv.getY(i)));
  geometry.computeVertexNormals();
  M(group, geometry, mat(base, { wool: true, r: 1, both: true }));
  const border = wrapped && /\borange scarf\b/i.test(shot.story) ? 0xce5820 : actor.spec.top?.accent ?? 0x436594;
  for (const level of wrapped ? [.52, .57] : [.916, .97]) {
    const points = Array.from({ length: 31 }, (_, i) => point(i / 15 - 1, level));
    tube(group, border, points, wrapped ? .051 : .016);
  }
  return group;
}
