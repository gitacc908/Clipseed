// The Atlas Toons engine: the atlas-toons skill's 3D toolkit (prompts/atlastoons/example/redo.js) made reusable. The rigs,
// materials, light and captions are the skill's own; sets and props come from each film's drawing code.
// The same engine draws the storyboard check (stage.ts) and the render (index.tsx).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const FONT = '"Archivo Black","Inter Atlas","Noto Sans CJK SC",sans-serif';
const { sin, cos, tan, abs, sqrt, pow, exp, floor, ceil, round, atan2, hypot, max, min, PI } = Math, tau = PI * 2;
const cl = (x, lo = 0, hi = 1) => min(hi, max(lo, x)), mix = (a, b, u) => a + (b - a) * u, lin = (a, b, x) => cl((x - a) / (b - a || 1e-6));
const S = (a, b, x) => { const k = lin(a, b, x); return k * k * (3 - 2 * k); }, sm = (x) => S(0, 1, x), out = (u) => 1 - (1 - cl(u)) ** 3;
const bell = (x, c, w) => exp(-(((x - c) / w) ** 2)), back = (u) => { const k = cl(u) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
const rnd = (seed) => { let n = (Math.imul(seed | 0, 48271) >>> 0) % 2147483647 || 19; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// Only what a drawing needs: no loaders, so film code cannot reach files or the network.
const T = Object.fromEntries(("Object3D Group Mesh InstancedMesh Points LineSegments Sprite Vector2 Vector3 Matrix4 Quaternion Euler Color Shape Path CatmullRomCurve3 QuadraticBezierCurve3 " +
  "BufferGeometry BufferAttribute Float32BufferAttribute BoxGeometry SphereGeometry CylinderGeometry ConeGeometry TorusGeometry TorusKnotGeometry PlaneGeometry CircleGeometry RingGeometry CapsuleGeometry " +
  "LatheGeometry ExtrudeGeometry ShapeGeometry TubeGeometry IcosahedronGeometry DodecahedronGeometry OctahedronGeometry TetrahedronGeometry EdgesGeometry " +
  "MeshStandardMaterial MeshPhysicalMaterial MeshBasicMaterial MeshLambertMaterial PointsMaterial LineBasicMaterial SpriteMaterial PointLight SpotLight DirectionalLight HemisphereLight AmbientLight " +
  "DoubleSide BackSide FrontSide AdditiveBlending NormalBlending RepeatWrapping ClampToEdgeWrapping MirroredRepeatWrapping").split(" ").map((k) => [k, THREE[k]]));
const INK = 0x201827;
const BALL = new THREE.SphereGeometry(1, 28, 18), CUBE = new THREE.BoxGeometry(), ROD = new THREE.CylinderGeometry(1, 1, 1, 28), CONE = new THREE.ConeGeometry(1, 1, 40), FLAT = new THREE.PlaneGeometry();

function paint(w, h, fn) {
  const a = document.createElement("canvas");
  a.width = w; a.height = h; fn(a.getContext("2d"));
  const map = new THREE.CanvasTexture(a);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
let hazeMap;
const haze = () => (hazeMap ??= paint(128, 128, (g) => { const a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, "white"); a.addColorStop(0.38, "#ffffff4a"); a.addColorStop(1, "#ffffff00"); g.fillStyle = a; g.fillRect(0, 0, 128, 128); }));

/** Everything one scene's code can call. A scene owns its materials: two scenes with different lights must not share them. */
function kit(W, H) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(44, W / H, 0.05, 260), faces = [], flat = [], mats = new Map();
  const clock = { t: 0 };
  const mat = (m = 0xffffff, o) => {
    if (m?.isMaterial) return m;
    if (m?.isTexture) return mat(0xffffff, { map: m, ...o });
    const key = JSON.stringify([m, o ? { ...o, map: o.map?.uuid } : 0]);
    if (!mats.has(key)) {
      const { rough = 0.65, metal = 0, glow: g = 0, opacity = 1, map, flat: plain, both } = o ?? {}, base = { color: m, map: map ?? null, transparent: opacity < 1, opacity, side: both ? THREE.DoubleSide : THREE.FrontSide };
      mats.set(key, plain ? new THREE.MeshBasicMaterial(base) : new THREE.MeshStandardMaterial({ ...base, roughness: rough, metalness: metal, flatShading: false, ...(g ? { emissive: m, emissiveIntensity: g, ...(map ? { emissiveMap: map } : {}) } : {}) }));
    }
    return mats.get(key);
  };
  const obj = (p, g, m, x = 0, y = 0, z = 0, a = 1, b = a, c = a) => { const o = g ? new THREE.Mesh(g, mat(m)) : new THREE.Group(); (p ?? scene).add(o); o.position.set(x, y, z); o.scale.set(a, b, c); o.castShadow = o.receiveShadow = !!g; return o; };
  const group = (p, x = 0, y = 0, z = 0, k = 1) => obj(p, null, 0, x, y, z, k);
  const O = (p, m, x, y, z, ...a) => obj(p, BALL, m, x, y, z, ...a);
  const B = (p, m, x, y, z, w, h, d, r) => (r ? obj(p, new RoundedBoxGeometry(w, h, d, 3, min(r, w / 2, h / 2, d / 2)), m, x, y, z) : obj(p, CUBE, m, x, y, z, w, h, d));
  const C = (p, m, x, y, z, r, h, top) => (top === undefined ? obj(p, ROD, m, x, y, z, r, h, r) : obj(p, new THREE.CylinderGeometry(top, r, h, 32), m, x, y, z));
  const cone = (p, m, x, y, z, r, h) => obj(p, CONE, m, x, y, z, r, h, r);
  const torus = (p, m, x, y, z, R, r, arc = tau) => obj(p, new THREE.TorusGeometry(R, r, 12, 48, arc), m, x, y, z);
  const plane = (p, m, x, y, z, w, h) => obj(p, FLAT, m, x, y, z, w, h, 1);
  const points = (list) => list.map((a) => (a.isVector3 ? a : V(...a)));
  const tube = (p, m, list, r, closed = false) => obj(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points(list), closed), max(12, list.length * 8), r, 10, closed), m);
  const lathe = (p, m, list, x = 0, y = 0, z = 0) => obj(p, new THREE.LatheGeometry(list.map(([a, b]) => new THREE.Vector2(a, b)), 40), m, x, y, z);
  const extrude = (p, m, list, depth, x = 0, y = 0, z = 0, bevel = 0) => { const s = new THREE.Shape(list.map(([a, b]) => new THREE.Vector2(a, b))); return obj(p, new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 }), m, x, y, z); };
  const span = (o, a, b) => { o.position.lerpVectors(a, b, 0.5); o.scale.y = max(1e-4, a.distanceTo(b)); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); return o; };
  const line = (p, m, a, b, r = 0.03) => span(C(p, m, 0, 0, 0, r, 1), ...points([a, b]));
  const edge = (o, k = 1.05, col = 0x190e21) => { const b = new THREE.Mesh(o.geometry, mat(col, { flat: true, outline: true })); b.material.side = THREE.BackSide; o.add(b); b.scale.setScalar(k); return o; };
  const glow = (p, x, y, z, d, color = 0xffb74b, opacity = 0.48) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze(), blending: THREE.AdditiveBlending, color, depthWrite: false, opacity, fog: false })); (p ?? scene).add(o); o.position.set(x, y, z); o.scale.setScalar(d); return o; };
  const shadow = (p, w, d, opacity = 0.68) => { const o = obj(p, FLAT, new THREE.MeshBasicMaterial({ transparent: true, map: haze(), color: 0x1c1021, opacity, depthWrite: false }), 0, 0.009, 0, w, d, 1); o.rotation.x = -PI / 2; o.castShadow = o.receiveShadow = false; return o; };
  const label = (p, str, x, y, z, w, h, col = "#fff2c6", bg = "#352435") => {
    const k = 256 / h, tw = round(min(2048, max(256, w * k)));
    const map = paint(tw, 256, (g) => { g.fillStyle = bg; g.fillRect(0, 0, tw, 256); g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(14, 14, tw - 28, 228); g.font = "142px " + FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = col; g.fillText(str ?? "", tw / 2, 136, tw - 76); });
    return obj(p, FLAT, mat(0xffffff, { map, flat: true }), x, y, z, w, h, 1);
  };
  const face = (o, r, x = 0, y = 0, z = 0) => { faces.push({ o, r, at: V(x, y, z) }); return o; };
  /** Joins a still set into one mesh per material: call it on a group that will not move. */
  const batch = (g) => {
    const sets = new Map(), inverse = new THREE.Matrix4(); g.updateMatrixWorld(true); inverse.copy(g.matrixWorld).invert();
    const gone = [];
    g.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.material.map || o.material.transparent || !o.visible) return; const a = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(a.attributes)) if (!["position", "normal", "uv"].includes(k)) a.deleteAttribute(k); if (!a.attributes.uv || !a.attributes.normal) return; a.applyMatrix4(o.matrixWorld).applyMatrix4(inverse); const key = o.material; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(a); gone.push(o); });
    // A joined mesh keeps its children (a texture or glow parented to it), so it is emptied and not removed.
    for (const o of gone) { o.isMesh = false; o.castShadow = false; }
    for (const [m, a] of sets) { const o = obj(g, mergeGeometries(a), m); if (m.side === THREE.BackSide) o.castShadow = o.receiveShadow = false; a.forEach((x) => x.dispose()); }
    return g;
  };
  const tiled = (p, y, col = "#c7ac94", grout = "#614c47", size = 40, repeat = 6) => {
    const r = rnd(19), map = paint(1024, 1024, (g) => { g.fillStyle = grout; g.fillRect(0, 0, 1024, 1024);
      for (let j = 0; j < 8; j++) for (let i = -1; i <= 8; i++) { const x = i * 128 + (j % 2) * 64; g.fillStyle = col; g.fillRect(x + 1, j * 128 + 1, 126, 126); g.fillStyle = `rgba(30,15,30,${r() * 0.17})`; g.fillRect(x, j * 128, 128, 128); g.fillStyle = "#ffffff55"; g.fillRect(x + 1, j * 128 + 1, 126, 2); }
      for (let n = 0; n < 30000; n++) { g.fillStyle = n % 2 ? "#ffffff22" : "#16090017"; g.fillRect(r() * 1024, r() * 1024, 2, 2); } });
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(repeat, repeat);
    return B(p, mat(0xffffff, { map }), 0, y - 0.085, 0, size, 0.17, size);
  };
  const lights = {};
  /** Sky, fog and the three lights of the skill's sets. Call again in the update to change the time of day. */
  const light = ({ sky = 0x97dafc, fog = sky, density = 0.03, sun = 0xffe4ba, power = 3.3, from = [-4, 7, 4], ambient = 1.74, above = 0xfffaff, ground = 0xc09089, rim = 0xffd591, rimPower = 2.19, rimFrom = [2, 4, -6], area = 8, at = [0, 0, 0] } = {}) => {
    if (!lights.sun) {
      lights.sun = new THREE.DirectionalLight(); lights.sky = new THREE.HemisphereLight(); lights.rim = new THREE.DirectionalLight();
      lights.sun.castShadow = true; lights.sun.shadow.mapSize.set(2048, 2048); lights.sun.shadow.normalBias = 0.022; lights.sun.shadow.bias = -0.00021;
      scene.add(lights.sun, lights.sun.target, lights.sky, lights.rim, lights.rim.target); scene.background = new THREE.Color(); scene.fog = new THREE.FogExp2(0, 0);
    }
    scene.background.set(sky); scene.fog.color.set(fog); scene.fog.density = density;
    lights.sun.color.set(sun); lights.sun.intensity = power; lights.sun.position.set(from[0] + at[0], from[1] + at[1], from[2] + at[2]); lights.sun.target.position.set(...at);
    lights.sky.color.set(above); lights.sky.groundColor.set(ground); lights.sky.intensity = ambient;
    lights.rim.color.set(rim); lights.rim.intensity = rimPower; lights.rim.position.set(rimFrom[0] + at[0], rimFrom[1] + at[1], rimFrom[2] + at[2]); lights.rim.target.position.set(...at);
    const s = lights.sun.shadow.camera;
    if (s.right !== area) { Object.assign(s, { left: -area, right: area, bottom: -area, top: area, near: 0.1, far: hypot(...from) + area * 2.5 }); s.updateProjectionMatrix(); }
    return lights;
  };
  const lamp = (p, x, y, z, color = 0xff8225, power = 5, reach = 4) => { O(p, mat(0xffefae, { flat: true }), x, y, z, 0.157, 0.24, 0.157); const g = glow(p, x, y, z, 2.06), l = new THREE.PointLight(color, power, reach); (p ?? scene).add(l); l.position.set(x, y, z + 0.24); return { light: l, glow: g }; };
  const look = (x, y, z, a, b, c = 0, fov = 44, roll = 0) => { cam.position.set(x, y, z); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.up.set(0, 1, 0); cam.lookAt(a, b, c); if (roll) cam.rotateZ(roll); };
  // Drawn over the picture, for this frame only.
  const text = (str, u = 1, y = 294, size = 52) => { if (str && u > 0.01) flat.push({ kind: "text", str: String(str), u: cl(u), y, size }); };
  const arrow = (at, u = 1, angle = -0.29, color = "#ff3322") => { if (u > 0.01) flat.push({ kind: "arrow", at: at.isVector3 ? at.clone() : V(...at), u: cl(u), angle, color }); };

  // ───────────── the skill's cast ─────────────
  const joint = (arr, a, b, m) => { span(arr[0], a, m); span(arr[1], m, b); arr[2].position.copy(m); arr[3].position.copy(b); };
  /** A ball-headed person about 2 units tall. */
  function person(p, { coat = 0xff6520, trim = 0xac3311, skin = 0xfff8f2, limbs = INK, buttons = 0xffac22, collar = 0xfff6da, badge = trim, moustache = false, hat = "none", hatColor = 0x182c51, band = 0xffac22 } = {}) {
    const root = group(p), body = group(root), head = group(body, 0, 1.23, 0), warm = new THREE.Color(skin).multiplyScalar(0.19);
    shadow(root, 2, 1.1); edge(B(body, coat, 0, 0.34, 0, 0.94, 1.04, 0.68, 0.29));
    B(body, trim, 0, 0.36, 0.344, 0.018, 0.63, 0.018);
    if (buttons !== null) for (let j = 0; j < 4; j++) O(body, buttons, 0.046, 0.12 + j * 0.158, 0.35, 0.032);
    if (collar !== null) for (const d of [-1, 1]) B(body, collar, 0.108 * d, 0.662, 0.34, 0.23, 0.137, 0.036, 0.01).rotation.z = d * 0.6;
    if (badge !== null) B(body, badge, 0.263, 0.455, 0.323, 0.2, 0.066, 0.038);
    edge(O(head, new THREE.MeshStandardMaterial({ color: skin, emissive: warm, roughness: 0.75 }), 0, 0, 0, 0.664, 0.646, 0.639), 1.068);
    const eyes = [], arms = [], legs = [];
    for (const d of [-1, 1]) {
      const eye = group(head, d * 0.204, 0.021, 0.61); eye.rotation.y = d * 0.28;
      const pupil = O(eye, INK, 0, 0, 0.014, 0.064, 0.106, 0.034); O(pupil, 0xffffff, 0.25, 0.42, 0.92, 0.22);
      eyes.push({ eye, pupil, brow: B(head, INK, d * 0.2, 0.173, 0.587, 0.236, 0.048, 0.047, 0.018), d });
      for (const list of [legs, arms]) list.push([C(root, limbs, 0, 0, 0, 0.045, 1), C(root, limbs, 0, 0, 0, 0.045, 1), O(root, limbs, 0, 0, 0, 0.048), list === legs ? O(root, INK, 0, 0, 0, 0.095, 0.064, 0.17) : O(root, limbs, 0, 0, 0, 0.096)]);
    }
    const mouth = O(head, INK, 0, -0.202, 0.614, 0.137, 0.039, 0.027), smile = obj(head, new THREE.TorusGeometry(0.13, 0.023, 8, 22, 2.45), INK, 0, -0.117, 0.622), frown = obj(head, new THREE.TorusGeometry(0.12, 0.023, 8, 22, 2.2), INK, 0, -0.3, 0.6);
    smile.rotation.z = 3.48; frown.rotation.z = 0.47;
    if (moustache) for (const j of [-1, 1]) O(head, INK, j * 0.102, -0.139, 0.65, 0.145, 0.048, 0.03).rotation.z = j * 0.21;
    const crown = group(head, 0, 0.5, 0);
    if (hat === "cap") { edge(C(crown, hatColor, 0, 0.015, 0, 0.65, 0.245)); C(crown, band, 0, -0.063, 0, 0.662, 0.036); O(crown, INK, 0, -0.13, 0.373, 0.583, 0.058, 0.423); O(crown, band, 0, 0.029, 0.653, 0.087, 0.097, 0.026); }
    if (hat === "beret") { edge(O(crown, hatColor, 0.1, 0.04, -0.03, 0.68, 0.18, 0.62)).rotation.z = -0.16; C(crown, hatColor, 0.13, 0.23, -0.03, 0.03, 0.12); }
    if (hat === "beanie") { edge(O(crown, hatColor, 0, -0.1, -0.03, 0.64, 0.38, 0.62)); C(crown, band, 0, -0.13, -0.03, 0.655, 0.13); }
    if (hat === "top") { edge(C(crown, hatColor, 0, 0.32, 0, 0.42, 0.66)); C(crown, hatColor, 0, 0, 0, 0.74, 0.05); C(crown, band, 0, 0.08, 0, 0.43, 0.1); }
    if (hat === "straw") { edge(cone(crown, hatColor, 0, 0.12, 0, 1, 0.524), 1.035); C(crown, band, 0, -0.14, 0, 1, 0.035); }
    if (hat === "helmet") { edge(O(crown, hatColor, 0, -0.12, 0, 0.7, 0.46, 0.7)); C(crown, band, 0, -0.16, 0, 0.82, 0.05); }
    const hold = group(root), holdLeft = group(root);
    face(head, 0.62);
    /** lift/liftLeft raise a hand 0..1; reach/reachLeft place it (x,y,z in the person's own space). Yaw 0 faces the camera, +1.57 the right. */
    const pose = ({ x = 0, y = 0, z = 0, yaw = 0, mood = "happy", lift = 0, liftLeft = 0, reach, reachLeft, walk = 0, duck = 0, lean = 0, turn = 0, nod = 0, talk = 0, eyes: gaze = [0, 0], blink, still = 0 } = {}) => {
      const t = clock.t + (root.id % 7) * 0.31, live = 1 - still, shock = mood === "shock" || mood === "scared";
      root.position.set(x, y, z); root.rotation.set(0, yaw, 0);
      const h = 1.04 + 0.022 * sin(5 * t) * live + 0.056 * abs(sin(walk * PI)) - 0.44 * duck;
      body.position.y = h; body.rotation.set(duck * 0.49 + lean, 0, 0);
      head.rotation.set(-0.056 + 0.054 * sin(t * 4) * live + duck * 0.24 + nod, 0.14 * sin(t * 3.1) * live + lift * 0.12 + turn, 0.063 * sin(4 * t) * live + 0.07 * (lift - liftLeft));
      const shut = blink ?? 0.04 + 0.96 * sm(abs(sin(t * 1.7)) / 0.136);
      eyes.forEach(({ eye, brow, pupil, d }, j) => {
        eye.scale.y = (shock ? 1.52 : mood === "sly" ? 0.72 : mood === "sad" ? 0.9 : 1) * shut; pupil.position.x = 0.03 * sin(t * 4) * live + gaze[0] * 0.07; pupil.position.y = gaze[1] * 0.07;
        brow.rotation.z = d * ({ shock: -0.36, scared: -0.42, sad: -0.4, angry: 0.5, sly: 0.3, flat: 0.02, happy: 0.12 }[mood] ?? 0.1) + 0.05 * sin(t * 6) * live; brow.position.y = shock ? 0.24 : mood === "angry" || mood === "sly" ? 0.145 : 0.178;
        const a = V(0.208 * d, h, 0), q = (((walk + j + 0.5) % 2) + 2) % 2, f = q <= 1 ? 0.5 - q : -0.5 - (q - 1) + 2 * sm(q - 1), b = V(0.233 * d, 0.068 + (q > 1 && walk !== 0 ? 0.228 * sin(PI * (q - 1)) : 0), (walk === 0 ? 0 : f * 0.69) + 0.058);
        joint(legs[j], a, b, a.clone().lerp(b, 0.5).add(V(d * 0.056, 0, 0.115 + duck * 0.31 + (b.y - 0.068) * 0.48)));
        const up = j ? lift : liftLeft, goal = j ? reach : reachLeft, shoulder = V(d * 0.408, h + 0.534 - 0.1 * abs(lean), 0.2 + duck * 0.25 + lean * 0.5);
        const hand = goal ? V(...(goal.isVector3 ? goal.toArray() : goal)) : V(d * (0.49 + 0.25 * up), h + 0.014 + 0.63 * up + (shock && !up ? 0.23 + 0.17 * sin(6 * t) : 0.031) + 0.046 * sin(t * 5 + j) * live, 0.3 + 0.29 * d * sin(walk * PI) + 0.36 * duck);
        const elbow = shoulder.clone().lerp(hand, 0.5).add(goal ? V(d * 0.16, -0.12, 0.02) : V(d * 0.16, 0.02 - 0.1 * (1 - up), -0.16));
        joint(arms[j], shoulder, hand, elbow); (j ? hold : holdLeft).position.copy(hand);
      });
      const open = talk ? 0.04 + 0.075 * abs(sin(t * 11)) * talk : 0;
      smile.visible = (mood === "happy" || mood === "sly") && !open; frown.visible = (mood === "sad" || mood === "angry") && !open; mouth.visible = !smile.visible && !frown.visible;
      mouth.scale.y = open || (shock ? 0.098 + 0.041 * sin(t * 11) * live : 0.023);
      return root;
    };
    pose();
    return { root, body, head, crown, hold, holdLeft, pose };
  }
  /** The skill's rat: a small animal seen from the side, facing +x. */
  function critter(p, { fur = 0x85768f, belly = 0xdbbbab, pink = 0xff968c, tail = 0.038, ears = 1 } = {}) {
    const root = group(p), body = group(root, 0, 0.31, 0), head = group(body, 0.42, 0.02, 0), soft = new THREE.Color(fur).lerp(new THREE.Color(0xffffff), 0.2).getHex();
    shadow(root, 2.16, 1.08); edge(O(body, fur, -0.08, 0.035, 0, 0.557, 0.35, 0.332), 1.036); O(body, belly, -0.03, -0.077, 0, 0.459, 0.223, 0.314);
    edge(O(head, fur, 0, 0, 0, 0.346, 0.293, 0.288), 1.04); O(head, soft, 0.215, -0.071, 0, 0.251, 0.15, 0.21); O(head, pink, 0.45, -0.034, 0, 0.083, 0.067, 0.083);
    const legs = [], eyes = [], tails = [];
    for (const d of [-1, 1]) {
      for (const j of [-1, 1]) legs.push([O(root, pink, 0, 0, 0, 0.144, 0.059, 0.068), d, j]);
      edge(O(head, fur, -0.161, 0.239 * ears, d * 0.184, 0.171 * ears, 0.2 * ears, 0.073)); O(head, pink, -0.154, 0.25 * ears, d * 0.224, 0.127 * ears, 0.14 * ears, 0.048);
      const e = group(head, 0.128, 0.075, d * 0.221); eyes.push(e); O(e, 0xfff6da, 0, 0, 0, 0.103, 0.118, 0.076); O(e, INK, 0.046, 0, 0.041 * d, 0.061, 0.079, 0.057); O(e, 0xffffff, 0.062, 0.032, 0.092 * d, 0.019);
      for (const j of [-1, 0, 1]) line(head, INK, [0.347, -0.08, 0.111 * d], [0.379 + j * 0.079, -0.08 + j * 0.07, 0.39 * d], 0.006);
    }
    if (tail) for (let i = 0; i < 10; i++) tails.push(C(body, pink, 0, 0, 0, tail - i * 0.002, 1));
    face(head, 0.3, 0.12);
    const pose = ({ x = 0, y = 0, z = 0, yaw = 0, k = 1, run = 0, stride = 0 } = {}) => {
      root.position.set(x, y, z); root.scale.setScalar(k); root.rotation.y = yaw;
      const t = clock.t + (root.id % 11) * 0.27, phase = stride * 6.9 / k + t * 2;
      body.position.y = 0.319 + run * 0.054 * sin(phase * 2) + 0.011 * sin(t * 7); body.rotation.z = run * 0.14 * cos(phase * 2); head.rotation.z = -0.09 + 0.112 * sin(t * 5); head.rotation.y = 0.19 * cos(t * 5);
      eyes.forEach((e) => (e.scale.y = 0.16 + 0.84 * sm(abs(sin(2 * t)) / 0.13)));
      for (const [l, d, j] of legs) { const a = phase + (j === d ? PI : 0); l.position.set(0.329 * j + run * 0.17 * sin(a), 0.062 + run * 0.117 * max(0, cos(a)), 0.205 * d); }
      let prev = V(-0.51, 0, 0);
      tails.forEach((o, i) => { const b = V(-0.59 - i * 0.102, -0.144 + 0.099 * cos(i * 0.59 + t * 4), 0.234 * sin(i * 0.53 + t * 4)); span(o, prev, b); o.scale.y += 0.03; prev = b; });
      return root;
    };
    pose();
    return { root, body, head, pose };
  }
  const api = { T, V, group, obj, O, B, C, cone, torus, plane, tube, lathe, extrude, span, line, edge, glow, shadow, label, face, batch, tiled, light, lamp, look, text, arrow, person, critter, mat, paint,
    S, sm, lin, mix, cl, out, back, bell, rnd, sin, cos, tan, abs, sqrt, pow, exp, floor, ceil, round, atan2, hypot, max, min, PI, tau, Math: Object.freeze(Object.fromEntries(Object.getOwnPropertyNames(Math).filter((k) => k !== "random").map((k) => [k, Math[k]]))) };
  return { scene, cam, faces, flat, clock, api };
}
/** The names film code can call: the check lists them, so a missing one is a plain error. */
export const NAMES = Object.keys(kit(9, 16).api);

const LINES = [902, 985, 1050, 812, 250]; // caption heights on the 720×1280 stage, best first
export function createEngine(canvas) {
  const W = canvas.width, H = canvas.height, k = W / 720, c = canvas.getContext("2d");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const gl = renderer.getContext(), vig = c.createRadialGradient(W * 0.5, H * 0.45, W * 0.26, W * 0.5, H * 0.45, H * 0.64);
  vig.addColorStop(0, "#0f052300"); vig.addColorStop(1, "#08052493");
  const compile = (world, draw) => new Function(...NAMES, "scene", "cam", "d", "at", "L", `"use strict";\n${world}\nreturn (function(){\n${draw}\n})();`);

  const free = (b) => { b.scene.traverse((o) => { if (o.geometry && ![BALL, CUBE, ROD, CONE, FLAT].includes(o.geometry)) o.geometry.dispose(); o.shadow?.map?.dispose(); for (const m of [o.material].flat()) if (m) { if (m.map && m.map !== hazeMap) m.map.dispose(); m.dispose(); } }); };
  /** Builds a scene once; its update poses it for a moment. */
  const build = (p) => {
    const b = kit(W, H), d = p.end - p.start;
    b.update = p.make(...NAMES.map((n) => b.api[n]), b.scene, b.cam, d, p.at, p.labels);
    if (typeof b.update !== "function") throw Error("The code must end with return (s,u,n,v)=>{…}, the function that poses the scene for each moment.");
    b.pose = (s) => {
      let n = 0; while (n + 1 < p.cuts.length && s >= p.cuts[n + 1]) n++;
      const a = p.cuts[n], z = p.cuts[n + 1] ?? d;
      b.clock.t = p.start + s; b.flat.length = 0;
      b.update(s, cl(s / d), n, cl((s - a) / (z - a)));
      b.scene.updateMatrixWorld(true); b.cam.updateMatrixWorld(true);
      return n;
    };
    return b;
  };
  const ray = new THREE.Raycaster();
  /** Where the faces are on the 720×1280 stage. A head turned away, hidden or out of the frame has none. */
  const facesOf = (b) => {
    const list = [], eye = b.cam.position, scale = 640 / tan((b.cam.fov * PI) / 360);
    for (const f of b.faces) {
      let on = true; for (let o = f.o; o; o = o.parent) if (!o.visible) on = false;
      if (!on) continue;
      const at = f.o.localToWorld(f.at.clone()), r = f.r * f.o.getWorldScale(V()).x, dist = at.distanceTo(eye), view = at.clone().applyMatrix4(b.cam.matrixWorldInverse);
      if (view.z > -0.05 || dist > 60) continue;
      const q = at.clone().project(b.cam), x = (q.x * 0.5 + 0.5) * 720, y = (0.5 - q.y * 0.5) * 1280, size = (r / -view.z) * scale;
      if (x + size < 0 || x - size > 720 || y + size < 0 || y - size > 1280 || size < 14) continue;
      list.push({ f, at, r, dist, x: x - size * 0.86, y: y - size * 0.72, w: size * 1.72, h: size * 1.5 });
    }
    return list;
  };
  /** A head behind a wall shows no face. Asked only when something would cover it. */
  const seen = (b, f) => { ray.set(b.cam.position, f.at.clone().sub(b.cam.position).normalize()); ray.camera = b.cam; ray.near = b.cam.near; ray.far = max(0.01, f.dist - f.r * 1.25); return !ray.intersectObjects(b.scene.children, true).some((h) => { let o = h.object, own = h.object.isSprite || h.object.material?.transparent; for (; o; o = o.parent) if (!o.visible || o === f.f.o) own = true; return !own; }); };
  const overlap = (a, b) => max(0, min(a.x + a.w, b.x + b.w) - max(a.x, b.x)) * max(0, min(a.y + a.h, b.y + b.h) - max(a.y, b.y));
  const width = (str, size) => { c.font = size + "px " + FONT; return min(640, c.measureText(str).width); };
  const boxOf = (str, y, size) => { const w = width(str, size) + 16; return { x: 360 - w / 2, y: y - size * 0.62, w, h: size * 1.2 }; };
  /** One caption height per view, chosen so that no caption touches a face at any moment of it. */
  const place = (p, b, captions) => {
    const d = p.end - p.start, views = p.cuts.map(() => []), problems = [], warned = new Set();
    for (let s = 0; s <= d; s += 0.1) { const n = b.pose(min(s, d - 1e-3)), said = captions.find((x) => p.start + s >= x.start - 0.05 && p.start + s < x.end + 0.05); views[n].push({ s, said, faces: facesOf(b), texts: b.flat.filter((x) => x.kind === "text") });
      for (const x of b.flat) if (x.kind === "text") for (const f of facesOf(b)) if (!warned.has(x.str) && overlap(boxOf(x.str, x.y, x.size), f) > 0 && seen(b, f)) { warned.add(x.str); problems.push(`The title "${x.str}" covers a face at s=${s.toFixed(1)}: the title is at y ${x.y}, the face at y ${f.y.toFixed(0)}–${(f.y + f.h).toFixed(0)} of 1280. Move the title with its y argument (140 to 420), or move the camera.`); } }
    const heights = views.map((list, n) => {
      const worst = LINES.map((y) => { let bad = 0; for (const m of list) if (m.said) { const box = boxOf(m.said.text, y, 53); for (const x of m.texts) if (overlap(box, boxOf(x.str, x.y, x.size)) > 0) bad++; const hit = m.faces.filter((f) => overlap(box, f) > 0); if (hit.length) { b.pose(min(m.s, d - 1e-3)); if (hit.some((f) => seen(b, f))) bad++; } } return bad; });
      const best = worst.indexOf(min(...worst));
      if (worst[best]) problems.push(`In view n=${n} (s ${p.cuts[n].toFixed(1)}–${(p.cuts[n + 1] ?? d).toFixed(1)}) faces fill every place a caption can go. Keep the lower third of the frame (below y 860 of 1280) free of faces: pull the camera back or aim it lower.`);
      return LINES[best];
    });
    return { heights, problems: [...new Set(problems)] };
  };

  const write = (str, y, size, alpha = 1) => {
    c.save(); c.globalAlpha *= alpha; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.font = size + "px " + FONT; c.lineWidth = 11; c.strokeStyle = "#120d18"; c.fillStyle = "white";
    c.shadowColor = "#100819"; c.shadowBlur = 7 * k; c.shadowOffsetY = 4 * k; c.strokeText(str, 360, y, 640); c.shadowBlur = 0; c.shadowOffsetY = 0; c.fillText(str, 360, y, 640); c.restore();
  };
  const compose = (b, said, y, t) => {
    // Without the two waits an NVIDIA card can copy or reuse a picture it has not finished: parts of bodies vanish.
    gl.finish(); renderer.render(b.scene, b.cam); gl.finish();
    c.drawImage(renderer.domElement, 0, 0); c.fillStyle = vig; c.fillRect(0, 0, W, H);
    c.save(); c.scale(k, k);
    for (const x of b.flat) {
      if (x.kind === "text") write(x.str, x.y, x.size * (0.8 + 0.2 * back(x.u)), min(1, x.u * 2));
      else {
        const q = x.at.project(b.cam); if (q.z > 1) continue;
        c.save(); c.globalAlpha = min(1, x.u * 2); c.translate((q.x * 0.5 + 0.5) * 720, (0.5 - q.y * 0.5) * 1280 - 60 + 7 * sin(t * 7)); c.rotate(x.angle); c.beginPath(); c.moveTo(-15, -83);
        for (const [a, e] of [[15, -83], [15, 0], [42, 0], [0, 53], [-42, 0], [-15, 0]]) c.lineTo(a, e);
        c.closePath(); c.lineWidth = 8; c.strokeStyle = "white"; c.lineJoin = "round"; c.stroke(); c.fillStyle = x.color; c.fill(); c.restore();
      }
    }
    if (said) write(said.text, y, 50 + 3 * max(0, 1 - (t - said.start) * 9));
    c.restore();
  };

  // Building a scene takes a moment, so the current one stays; the one before it goes.
  let held = [];
  const scene = (p, captions) => {
    let h = held.find((x) => x.p === p);
    if (!h) { while (held.length > 1) free(held.shift().b); const b = build(p); h = { p, b, ...place(p, b, captions) }; held.push(h); }
    return h;
  };
  return {
    compile, W, H, scene,
    /** Draws the film at time t. */
    expose(film, captions, t) {
      const i = max(0, film.findLastIndex((p) => p.start <= t)), p = film[i], h = scene(p, captions), n = h.b.pose(min(t, p.end) - p.start);
      compose(h.b, captions.find((x) => t >= x.start && t < x.end), h.heights[n], t);
      return h;
    },
    drop() { for (const h of held) free(h.b); held = []; },
  };
}
