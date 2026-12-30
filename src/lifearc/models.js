import { baseLevel, railRig, finishCarriage, followModel } from "./miniatures.js";
import { reusable, releaseDrawing } from "../toontales/resources.js";
import { brakeRig, fractureRig } from "./railway.js";
// The actor, the insert camera and the cutaway operate the same assembly.
// Every motion is evaluated from its rest pose. A seek, replay or new worker
// must produce exactly the same model at a given spoken word.
import { THREE, G, B, C, M, O, T, P, V, line, mat, paint, S, cl, outline, tau } from "../toontales/engine.js";

const finishes = {
  brass: { r: .31, m: .62, smooth: true },
  iron: { r: .46, m: .55, smooth: true },
  glass: { r: .17, m: .18, a: .28, smooth: true, both: true },
  wood: { r: .86, sheen: .06 },
  enamel: { r: .42, m: .05, smooth: true },
  light: { r: .25, glow: 1.7, smooth: true },
};
const gem = reusable(new THREE.IcosahedronGeometry(1, 0));
const solid = (parent, material, { shape, size, at, end }) => {
  switch (shape) {
    case "oval": return O(parent, material, 0, 0, 0, ...size);
    case "box": return B(parent, material, 0, 0, 0, ...size, Math.min(...size) * .15);
    case "cylinder": return C(parent, material, 0, 0, 0, ...size);
    case "ring": return T(parent, material, 0, 0, 0, ...size);
    case "gem": {
      const m = M(parent, gem, material);
      m.scale.setScalar(size[0]);
      return m;
    }
    case "bar": {
      const half = end.map((v, i) => (v - at[i]) / 2);
      return line(parent, material, half.map((v) => -v), half, size[0]);
    }
  }
};

export function sculpt(parent, spec, study = false) {
  const root = G(parent), assembly = G(root), operators = [];
  const mounts = new Map(), transforms = new Map(), railway = railRig(spec);
  for (const [id, joint] of Object.entries(spec.joints ?? {})) {
    const { origin, channel, turn, shift, scale, window = [0, 1] } = joint;
    const axis = G(assembly, ...origin);
    mounts.set(id, G(axis, ...origin.map((v) => -v)));
    operators.push((u, t, state) => {
      const f = S(window[0], window[1], channel === "change" ? state?.change ?? 0 : u);
      if (turn) axis.rotation.set(...turn.map((q) => f * q * Math.PI / 180));
      if (shift) axis.position.set(...shift.map((q, i) => origin[i] + f * q));
      if (scale) axis.scale.set(...scale.map((q) => 1 + (q - 1) * f));
    });
  }
  if (railway) for (const id of railway.coupled) {
    const axis = mounts.get(id).parent;
    mounts.get(railway.drive).add(axis);
  }
  let key, lit = 0, grip, along, radius, best = -Infinity;
  for (const p of spec.parts) {
    const mid = p.shape === "bar" ? p.at.map((v, i) => (v + p.end[i]) * .5) : p.at;
    const pivot = G(mounts.get(p.joint) ?? assembly, ...mid);
    if (p.rotate) pivot.rotation.set(...p.rotate.map((x) => x * Math.PI / 180));
    const local = G(pivot), emitter = p.finish === "light" || p.motion === "pulse";
    let material = mat(p.color, finishes[p.finish]);
    if (emitter || p.finish === "glass") material = material.clone();
    if (p.finish === "glass") material.depthWrite = false;
    solid(local, material, p);
    if (railway) {
      transforms.set(p, local);
      if (railway.cars.includes(p)) finishCarriage(local, p);
    }
    // Use a marked grip, or infer the outermost part of a lever on
    // older models. The point belongs to the *moving* assembly.
    const joint = spec.joints?.[p.joint];
    if (!study && (p.grip || joint?.channel === "work" &&
        /lever|handle|grip|crank|knob|trigger|button|latch|^pin$/i.test(p.joint))) {
      const score = p.grip ? Infinity : V(...mid).distanceTo(V(...joint.origin)) + .23 * mid[2];
      if (score > best) {
        best = score;
        grip = local;
        along = p.shape === "bar" ? V(...p.end).sub(V(...p.at)).normalize() : V(0, 1, 0);
        radius = p.shape === "bar" || p.shape === "cylinder" ? p.size[0] :
          p.shape === "box" ? p.size[2] * .5 : Math.min(...p.size);
      }
    }
    const color = new THREE.Color(p.color);
    if (emitter && !lit++) {
      key = new THREE.PointLight(color, 0, study ? 4.5 : 1.9, 1.45);
      local.add(key);
    }
    const source = emitter && lit === 1 ? key : undefined;
    if (!emitter && !p.motion) continue;
    operators.push((u, t, state) => {
      switch (p.motion) {
        case "spin": local.rotation.z = -tau * u * (p.joint === railway?.drive && railway ? railway.wheelTurns : 1); break;
        case "wheel": local.rotation.y = tau * u; break;
        case "turn": local.rotation.y = tau * u * .25; break;
        case "swing": {
          const r = (p.size[2] ?? p.size[0]) * .46;
          const angle = -1.55 * u;
          local.rotation.x = angle;
          local.position.set(0, -Math.sin(angle) * r, (Math.cos(angle) - 1) * r);
          break;
        }
        case "lift": local.position.y = .32 * u; break;
        case "slide": local.position.x = .45 * u; break;
      }
      if (emitter) {
        const pulse = p.motion === "pulse" ? .88 + .12 * Math.sin(t * 6.5) + u * 1.1 : 1;
        const power = (state?.power ?? 1) * pulse;
        const c = state?.color ?? color;
        material.color.copy(c).multiplyScalar(.07 + .93 * Math.min(1, power));
        material.emissive.copy(c);
        material.emissiveIntensity = 2.1 * power;
        if (source) {
          source.color.copy(c);
          source.intensity = (study ? 1.6 : .22) * power;
        }
      }
    });
  }
  const box = new THREE.Box3().setFromObject(assembly, true);
  const span = Math.max(...box.getSize(V()).toArray(), .01);
  if (study) {
    assembly.position.copy(box.getCenter(V())).negate();
    root.scale.setScalar(2 / span);
  } else root.scale.setScalar(2 * (spec.size ?? .22) / span);
  const act = (u, t, state) => {
    for (const apply of operators) apply(cl(state?.work ?? u), t, state);
  };
  // Expose a moving point on the artist's mechanism without transferring
  // the rotation or scale of the arm to an object hanging from it.
  if (!study) act.pin = (id, local) => {
    const mount = mounts.get(id);
    if (mount) return () => mount.localToWorld(local.clone());
  };
  // The axis itself is stable through rotation. On a large fan, wheel
  // or dial use the actual rotating part for the camera's tighter view.
  const rotor = Object.entries(spec.joints ?? {}).find(([, j]) =>
    j.channel === "work" && Math.abs(j.turn?.[2] ?? 0) >= 180 && !j.shift && !j.scale);
  if (!study && rotor) {
    const [id, { origin }] = rotor;
    const at = V(...origin);
    const reach = Math.max(...spec.parts.filter((p) => p.joint === id).map((p) =>
      p.shape === "bar" ? Math.max(at.distanceTo(V(...p.at)), at.distanceTo(V(...p.end))) :
      at.distanceTo(V(...p.at)) + (p.shape === "box" ? .5 : 1) * Math.max(...p.size)));
    if (reach > .16 * span) act.rotor = () => {
      const hub = assembly.localToWorld(at.clone());
      return { at: hub.toArray(), r: reach * assembly.matrixWorld.getMaxScaleOnAxis() };
    };
  }
  const floor = baseLevel(spec);
  if (floor != null) act.ground = floor * root.scale.y;
  if (railway) {
    const brake = brakeRig(mounts.get(railway.drive), railway.wheels, railway.cars.map((p) => transforms.get(p)));
    operators.push((_u, _t, state) => brake(state?.braking));
    if (floor != null) {
      const joint = spec.joints[railway.drive];
      const axis = G(assembly, ...joint.origin);
      axis.rotation.y = railway.angle * Math.PI / 180;
      const deck = G(axis, ...joint.origin.map((v) => -v));
      const fault = fractureRig(deck, spec, floor, transforms);
      if (fault) {
        act.fault = fault;
        operators.push((_u, _t, state) => fault.pose(state?.change ?? 0));
      }
    }
    act.detail = followModel(railway, transforms, parent);
    act.facing = -railway.angle * Math.PI / 180;
  }
  if (grip) {
    act.handle = grip;
    act.contact = (offset = 0, operator) => {
      const point = grip.getWorldPosition(V());
      if (!offset && !operator) return point;
      const axis = along.clone().transformDirection(grip.matrixWorld);
      point.addScaledVector(axis, offset);
      if (Number.isFinite(operator?.x) && Number.isFinite(operator?.z)) {
        // Wrap the fingers around the near side, even on a rotated or
        // inclined handle. Keep the camera aimed at the central axis.
        const normal = V(operator.x - point.x, 0, operator.z - point.z).projectOnPlane(axis);
        const reach = Math.min(.092, radius * grip.matrixWorld.getMaxScaleOnAxis() * .91);
        point.addScaledVector(normal.normalize(), reach);
      }
      return point;
    };
  }
  act(0, 0);
  return act;
}

function draftingPaper(tone) {
  return paint(2048, 1152, (c, w, h) => {
    const fill = c.createRadialGradient(.48 * w, .43 * h, 0, .5 * w, .5 * h, .59 * w);
    const stops = [
      ["#317389", "#193955", "#091322"], ["#905b43", "#542932", "#1f1421"],
      ["#785692", "#353562", "#140f28"], ["#34837b", "#123d45", "#081726"],
    ][tone];
    fill.addColorStop(0, stops[0]);
    fill.addColorStop(.53, stops[1]);
    fill.addColorStop(1, stops[2]);
    c.fillStyle = fill;
    c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    for (let i = -32; i <= 32; i++) {
      c.strokeStyle = i % 4 ? "#aadbee20" : "#c4ffff42";
      c.lineWidth = i % 4 ? 1 : 2;
      c.beginPath();
      c.moveTo(i * 36, -h); c.lineTo(i * 36, h);
      c.moveTo(-w, i * 36); c.lineTo(w, i * 36);
      c.stroke();
    }
    for (const r of [354, 412, 427]) {
      c.strokeStyle = "#b4e4ee6b";
      c.lineWidth = 2;
      c.setLineDash(r === 354 ? [4, 9] : []);
      c.beginPath(); c.arc(0, 0, r, 0, tau); c.stroke();
    }
    for (let i = 0; i < 120; i++) {
      c.rotate(tau / 120);
      c.fillStyle = i % 10 ? "#c8eeff91" : "#ffd781";
      c.fillRect(-1, 412, i % 10 ? 2 : 4, i % 10 ? 9 : 27);
    }
    for (const d of [-1, 1]) {
      c.save(); c.scale(d, 1);
      for (const y of [-210, 140]) {
        c.beginPath(); c.moveTo(265, y); c.lineTo(462, y * 1.45); c.lineTo(696, y * 1.45);
        c.strokeStyle = "#bce8ffc9"; c.stroke();
        c.fillStyle = "#ffd27b";
        c.beginPath(); c.arc(265, y, 5, 0, tau); c.fill();
        for (let i = 0; i <= 10; i++) c.fillRect(481 + i * 21, y * 1.45 - (i % 5 ? 8 : 17), 2, i % 5 ? 8 : 17);
      }
      c.restore();
    }
  });
}

// A separate camera is important here. It can see inside a device without
// moving the one in a character's hand or changing the next camera solve.
export function makeStudy(spec, tone = 0) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 16 / 9, .05, 60);
  const mount = G(scene), act = sculpt(mount, spec, true);
  outline(mount, .035);
  scene.add(new THREE.HemisphereLight(0xfff4eb, 0x8397e2, 1.2));
  for (const [color, power, x, y, z] of [[0xffd5ac, 3, -3, 4, 4], [0x83fbff, 3.5, 2, 2, -3]]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const paper = P(scene, mat(draftingPaper(tone), { flat: true }), 0, 0, -2, 7.4, 4.1625);
  paper.receiveShadow = false;
  const draw = (u, time, state, view = {}) => {
    const { angle, move } = view;
    const ease = S(0, move === "snap" ? .32 : 1, u);
    const yaw = { front: 0, left: .66, right: -.66, side: -1.27, behind: 3.14 }[angle] ?? -.13;
    const pitch = { top: 1.45, high: .92, low: -.28, front: .06 }[angle] ?? .32;
    const travel = move === "still" ? .09 : move === "orbit" || !move ? 1.27 : .45;
    const lift = (move === "rise" ? .87 : move === "sink" ? -.87 : .19) * (ease - .5);
    const zoom = move === "pull" ? 1 - ease : move === "still" ? .52 : ease;
    act(S(.12, .88, u), time, state);
    mount.rotation.set(pitch + lift, yaw + (ease - .5) * travel, -.046 + ease * .092, "XYZ");
    cam.position.set(0, 0, 4.81 - (move === "push" || move === "pull" ? .86 : .48) * zoom);
    cam.lookAt(0, 0, 0);
    return { scene, cam, focus: cam.position.z, ap: .1, envI: .61 };
  };
  draw.dispose = () => releaseDrawing(scene);
  return draw;
}

// Same camera for each pose, so the operator can distinguish the mechanism
// from a camera move. The second half demonstrates the lasting change.
export function mechanismState(spec, frame) {
  const change = Object.values(spec.joints ?? {}).some((j) => j.channel === "change");
  return change
    ? { work: cl(frame / 7), change: cl((frame - 7) / 8) }
    : { work: cl(frame / 15), change: 0 };
}

export function mechanismSheet(E, canvas, spec) {
  const draw = makeStudy(spec), w = E.W / 4, h = E.H / 4;
  try {
    for (let i = 0; i < 16; i++) {
      const state = mechanismState(spec, i);
      const image = E.render(1, () => draw(.5, i / 8, state, { move: "still" }), { time: 0, cel: 1, grain: .021 });
      canvas.drawImage(image, (i % 4) * w, Math.floor(i / 4) * h, w, h);
    }
  } finally { draw.dispose(); }
}
