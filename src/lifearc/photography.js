import { THREE, cl, S } from "../toontales/engine.js";
import { heads } from "./layout.js";
import { graphics } from "./graphics.js";
import { brakeTimes } from "./railway.js";
import { makeStudy } from "./models.js";

const shadow = new THREE.MeshBasicMaterial({ color: 0x120c24 });

// A low, soft fill on the acting area retains the colour of the eyes and
// mouth when a brim, the set or the actor's own hair blocks the key light.
// Falloff and the edge of the cone keep it away from the distant wall.
export function bounce(k, mood, size) {
  if (!k.bounce) {
    const lamp = new THREE.SpotLight(0xffebdf, 0, 0, .54, .95, 0);
    k.scene.add(lamp, lamp.target);
    k.bounce = lamp;
  }
  const light = k.bounce;
  const at = k.aim, eye = k.cam.position;
  const f = Math.max(.4, k.focus);
  light.position.copy(eye);
  const x = (eye.z - at[2]) / f, z = (at[0] - eye.x) / f;
  light.position.x += .215 * f * x;
  light.position.z += .215 * f * z;
  light.position.y += .08 * f;
  light.target.position.set(...at);
  light.angle = Math.max(.45, k.cam.fov * Math.PI / 158);
  light.intensity = ({ night: 1.51, alarm: 1.04, window: .86, dusk: 1.24, pool: .87, morning: .73 }[mood] ??
    (k.place.indoor ? .96 : .6)) * (size === "insert" ? .46 : 1);
  light.distance = f + Math.max(1.65, f * .36);
}
function silhouetted(k) {
  const materials = [];
  for (const a of Object.values(k.actors)) a.root.traverse((o) => {
    if (!o.isMesh || o.userData.ink || o.material.transparent && o !== a.patch) return;
    materials.push([o, o.material]);
    o.material = shadow;
  });
  return () => { for (const [o, m] of materials) o.material = m; };
}

export function photography(E, shots, pose, moments) {
  const film = shots[0].film, studies = new Map(), labels = graphics(E, shots, pose);
  return {
    dispose() {
      for (const draw of studies.values()) draw.dispose();
      studies.clear();
    },
    inspect(v, cut) {
      if (v.study) cut.study = v.of[0];
      if (v.silhouette) cut.silhouette = true;
      const graphic = labels.review(v);
      if (graphic) cut.graphic = graphic;
    },
    render(t, o = {}) {
      const main = pose(t), v = main.view_.v, fx = { ...main.fx, cel: 1, time: t };
      const plan = labels.plan(v);
      if (v.study) {
        const id = v.of[0];
        if (!studies.has(id)) studies.set(id, makeStudy(film.props[id], Object.keys(film.props).indexOf(id) % 4));
        const draw = studies.get(id);
        const u = cl((t - v.from) / (v.to - v.from));
        const image = E.render(1, () => draw(u, t, main.control(id, t), v), { time: t, cel: 1, bloom: .28, fade: fx.fade, grain: .024 });
        return labels.draw(image, plan, v, t, []);
      }

      const list = o.blur === 0 ? [t] : moments(t, Math.min(o.most ?? 4, 4)), faces = [];
      let restore;
      if (v.silhouette) {
        restore = silhouetted(main);
        Object.assign(fx, { tint: [2.5, .64, .47], sat: 1.45, expo: 1.4, vig: .75 });
      }
      let image;
      try {
        image = E.render(list.length, (i) => {
          const k = pose(list[i]);
          if (plan) faces.push(...heads(k));
          const a = k.aimUV?.clone().project(k.cam);
          return {
            scene: k.scene, cam: k.cam, focus: k.focus, ap: k.ap * .74, envI: k.envI,
            fuv: a ? [cl(a.x / 2 + .5), cl(a.y / 2 + .5)] : [.5, .5],
          };
        }, fx);
      } finally { restore?.(); }
      return labels.draw(image, plan, v, t, faces);
    },
  };
}

// Changes are tied to speech and survive reverse shots and camera solves.
// Compute from immutable keys so rendering a piece out of order is safe.
export function controls(shots, events = []) {
  const byId = new Map(), sinceBrake = brakeTimes(shots);
  const add = (cue) => {
    const keys = byId.get(cue.what) ?? [];
    keys.push(cue);
    byId.set(cue.what, keys);
  };
  for (const cue of events) add(cue);
  for (const s of shots) for (const cue of s.effects ?? []) add({ ...cue, time: s.at[cue.on] });
  const fields = ["power", "work", "change", "rise", "angle", "color", "burn", "flame", "slope", "spill", "roll", "sink"];
  const interpolate = (key, t) => {
    const u = key.duration ? S(0, key.duration, t - key.time) : 1;
    if (key.field === "color") return key.from.clone().lerp(key.to, u);
    if (key.field === "angle") return key.from.map((x, i) => x + (key.to[i] - x) * u);
    return key.from + (key.to - key.from) * u;
  };
  const tracks = new Map();
  for (const [id, keys] of byId) {
    keys.sort((a, b) => a.time - b.time);
    const channels = {};
    for (const cue of keys) for (const field of fields) {
      if (cue[field] === undefined) continue;
      const channel = channels[field] ??= [], prev = channel.at(-1);
      const to = field === "color" ? new THREE.Color(cue.color) : cue[field];
      const initial = field === "angle" ? [0, 0, 0] : field === "color" ? to : field === "power" ? 1 : 0;
      // A cue can interrupt an unfinished motion. Freeze the value at that
      // instant so the older key cannot keep changing the new start pose.
      const from = prev ? interpolate(prev, cue.time) : initial;
      channel.push({ field, from, to, time: cue.time, duration: cue.duration });
    }
    tracks.set(id, channels);
  }
  return (id, now) => {
    const channels = tracks.get(id);
    if (!channels) return;
    const out = {};
    const braking = sinceBrake(id, now);
    if (braking !== undefined) out.braking = braking;
    for (const field of fields) {
      const key = channels[field]?.findLast((k) => k.time <= now);
      if (key) out[field] = interpolate(key, now);
    }
    return out;
  };
}
