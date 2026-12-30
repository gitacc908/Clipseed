import { reusable, outlineOf } from "./resources.js";
// The Toon Tales picture engine. It started as a copy of the one made for El abuelo (productions/abuelo/engine.js) and
// adds motion blur, a dark outline that can be switched off, light that falls away from the subject, and film grain.
import { paintEyes, paintMouth } from "../lifearc/eyes.js";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
export { THREE };
export const { sin, cos, tan, abs, sqrt, exp, floor, round, atan2, hypot, max, min, PI } = Math, tau = PI * 2;
export const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, u) => a + (b - a) * u, lin = (a, b, x) => cl((x - a) / (b - a || 1e-6));
export const S = (a, b, x) => { const k = lin(a, b, x); return k * k * (3 - 2 * k); };
export const back = (u) => { const k = cl(u) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; }, bell = (x, c, w) => exp(-(((x - c) / w) ** 2)), out = (u) => 1 - (1 - cl(u)) ** 3, inn = (u) => cl(u) ** 2;
export const mixv = (a, b, u) => a.map((v, i) => mix(v, b[i], u));
export const rnd = (seed) => { let n = (Math.imul(seed | 0, 48271) >>> 0) % 2147483647 || 19; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const FONT = '"Fredoka"', HAND = '"Patrick Hand SC"', BIG = '"Luckiest Guy"';

export function paint(w, h, fn, repeat) {
  const a = document.createElement("canvas"); a.width = w; a.height = h; const g = a.getContext("2d"); fn(g, w, h);
  const m = new THREE.CanvasTexture(a); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8;
  if (repeat) { m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.set(...repeat); }
  return m;
}
let _felt, _haze, _knit;
const felt = () => (_felt ??= (() => { const r = rnd(5), m = paint(256, 256, (g) => { g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 14000; i++) { g.fillStyle = r() > .5 ? "#ffffff16" : "#00000016"; const s = 1 + r() * 2; g.fillRect(r() * 256, r() * 256, s, s); } }, [5, 5]); m.colorSpace = THREE.NoColorSpace; return m; })());
const knit = () => (_knit ??= (() => { const m = paint(128, 128, (g) => { g.fillStyle = "#333"; g.fillRect(0, 0, 128, 128); g.lineCap = "round"; for (let y = -1; y < 9; y++) for (let x = 0; x < 8; x++) { g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.moveTo(x * 16 + 2, y * 16); g.lineTo(x * 16 + 8, y * 16 + 11); g.lineTo(x * 16 + 14, y * 16); g.stroke(); } }, [4, 4]); m.colorSpace = THREE.NoColorSpace; return m; })());
export const haze = () => (_haze ??= paint(128, 128, (g) => { const a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, "white"); a.addColorStop(.4, "#ffffff55"); a.addColorStop(1, "#ffffff00"); g.fillStyle = a; g.fillRect(0, 0, 128, 128); }));

const BALL = new THREE.SphereGeometry(1, 40, 28), ROD = new THREE.CylinderGeometry(1, 1, 1, 24), CUBE = new THREE.BoxGeometry(), FLAT = new THREE.PlaneGeometry();
const FACE = new THREE.SphereGeometry(1, 40, 40, PI / 2 - 1.15, 2.3, PI / 2 - 1.0, 2.0);
[BALL, ROD, CUBE, FLAT, FACE].forEach(reusable);
const rb = new Map();
const matCache = new Map(), byTexture = new WeakMap();
/** Shared materials: colour + options → one material for the whole film. */
export function mat(c, o = {}) {
  if (c?.isMaterial) return c;
  if (c?.isTexture) return mat(0xffffff, { map: c, ...o });
  const key = c + "|" + JSON.stringify({ ...o, map: o.map?.uuid });
  let cache = matCache;
  if (o.map) {
    if (!byTexture.has(o.map)) byTexture.set(o.map, new Map());
    cache = byTexture.get(o.map);
  }
  let m = cache.get(key); if (m) return m;
  const { r = .72, m: metal = 0, glow = 0, a = 1, map = null, flat, both, wool, sheen = .35, smooth } = o, base = { color: c, map, transparent: a < 1 || !!o.cut, opacity: a, side: both ? THREE.DoubleSide : THREE.FrontSide };
  if (flat) m = new THREE.MeshBasicMaterial({ ...base, toneMapped: true });
  else {
    m = new THREE.MeshPhysicalMaterial({ ...base, roughness: r, metalness: metal });
    if (!metal && !map && !smooth) { m.bumpMap = wool ? knit() : felt(); m.bumpScale = wool ? 6 : .7; m.sheen = sheen; m.sheenRoughness = .6; m.sheenColor = new THREE.Color(c).lerp(new THREE.Color(0xffffff), .5); }
    if (glow) { m.emissive = new THREE.Color(map ? 0xffffff : c); m.emissiveIntensity = glow; m.emissiveMap = map; }
  }
  cache.set(key, m); return map ? m : reusable(m);
}
// ───────── shapes: parent, material, position, size
export const G = (p, x = 0, y = 0, z = 0, k = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(k); p?.add(g); return g; };
export const M = (p, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat(m)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; if (o.material.isMeshBasicMaterial || o.material.transparent) o.castShadow = false; p?.add(o); return o; };
export const O = (p, m, x, y, z, a, b = a, c = a) => { const o = M(p, BALL, m, x, y, z); o.scale.set(a, b, c); return o; };
export const B = (p, m, x, y, z, w, h, d, r = .03) => { if (!r) { const o = M(p, CUBE, m, x, y, z); o.scale.set(w, h, d); return o; } const k = [w, h, d, r].map((v) => v.toFixed(3)).join(); let g = rb.get(k); if (!g) rb.set(k, g = new RoundedBoxGeometry(w, h, d, 3, min(r, w / 2.01, h / 2.01, d / 2.01))); return M(p, reusable(g), m, x, y, z); };
export const C = (p, m, x, y, z, r, h, top) => { if (top === undefined) { const o = M(p, ROD, m, x, y, z); o.scale.set(r, h, r); return o; } return M(p, new THREE.CylinderGeometry(top, r, h, 32), m, x, y, z); };
export const T = (p, m, x, y, z, R, r, arc = tau) => M(p, new THREE.TorusGeometry(R, r, 12, 40, arc), m, x, y, z);
export const P = (p, m, x, y, z, w, h) => { const o = M(p, FLAT, m, x, y, z); o.scale.set(w, h, 1); return o; };
export const lathe = (p, m, pts, x = 0, y = 0, z = 0) => M(p, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 40), m, x, y, z);
export const tube = (p, m, pts, r, seg = 24) => M(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((a) => V(...a))), seg, r, 10), m);
export const extrude = (p, m, pts, depth, x = 0, y = 0, z = 0, bevel = .02) => M(p, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }), m, x, y, z);
export const span = (o, a, b, r) => { o.position.lerpVectors(a, b, .5); o.scale.set(r ?? o.scale.x, max(1e-4, a.distanceTo(b)), r ?? o.scale.z); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); return o; };
export const line = (p, m, a, b, r = .03) => span(C(p, m, 0, 0, 0, r, 1), V(...a), V(...b), r);
export const glow = (p, x, y, z, d, c = 0xffd9a0, a = .5) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: reusable(haze()), blending: THREE.AdditiveBlending, color: c, depthWrite: false, opacity: a })); o.position.set(x, y, z); o.scale.setScalar(d); p?.add(o); return o; };
export const blob = (p, w, d = w, a = .5) => { const o = M(p, FLAT, new THREE.MeshBasicMaterial({ map: reusable(haze()), color: 0x120a18, transparent: true, opacity: a, depthWrite: false }), 0, .012, 0); o.rotation.x = -PI / 2; o.scale.set(w, d, 1); o.castShadow = o.receiveShadow = false; return o; };
/** A drawn card: signs, pages, screens. */
export const card = (p, w, h, fn, x = 0, y = 0, z = 0, o = {}) => { const k = o.px ?? 512 / max(w, h), t = paint(round(w * k), round(h * k), (g, W, H) => { g.save(); g.scale(k, k); fn(g, w, h); g.restore(); }); const q = P(p, mat(0xffffff, { map: t, r: .8, flat: o.flat, glow: o.glow, both: o.both, cut: o.cut }), x, y, z, w, h); return q; };
export const words = (g, str, x, y, size, col = "#222", font = FONT, align = "center", weight = 700) => { g.font = `${weight} ${size * 100}px ${font}`; g.fillStyle = col; g.textAlign = align; g.textBaseline = "middle"; g.save(); g.translate(x, y); g.scale(.01, .01); g.fillText(str, 0, 0); g.restore(); };

// ───────── the dark cartoon outline, from Atlas Toons. Width is in pixels at 1080p, thinner far away.
const inkU = { cel: { value: 0 }, px: { value: new THREE.Vector2(1 / 1920, 1 / 1080) }, w: { value: 3.2 } }, hull = new WeakMap();
const inkM = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: inkU, vertexShader: "uniform vec2 px; uniform float w, cel; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vec4 c=projectionMatrix*m; float k=w*clamp(3.2/-m.z,.45,1.5); if(cel>0.){ float nib=dot(normalize(n.xy+1e-5),vec2(.46,-.89)); k*=1.+.285*nib+.105*sin(dot(position,vec3(32.,27.,41.))); } c.xy+=normalize(n.xy+1e-5)*k*2.*px*c.w; gl_Position=c; }", fragmentShader: "void main(){ gl_FragColor=vec4(.012,.006,.014,1.); }" });
reusable(inkM);
/** Adds the outline to everything solid in a group. Tiny parts are left alone, so buttons do not turn into blots. */
export function outline(root, least = .05) { const list = []; root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && !o.material.isMeshBasicMaterial && !o.userData.noInk) list.push(o); });
  for (const o of list) { o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); const s = o.getWorldScale(new THREE.Vector3()); if (o.geometry.boundingSphere.radius * max(s.x, s.y, s.z) < least) continue;
    let g = hull.get(o.geometry); if (!g) { g = new THREE.BufferGeometry(); g.setAttribute("position", o.geometry.attributes.position.clone()); if (o.geometry.index) g.setIndex(o.geometry.index.clone()); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); hull.set(o.geometry, outlineOf(o.geometry, g)); }
    const q = new THREE.Mesh(g, inkM); q.userData.ink = true; o.add(q); } return root; }
export const showInk = (scene, on) => scene.traverse((o) => { if (o.userData.ink) o.visible = on; });

// ───────── faces, painted in 2D on a patch in front of the head
const DEG = 512 / 131.8; // canvas pixels per degree
export function drawFace(g, f) {
  const { mood = "happy", open = 0, shut = 0, look = [0, 0], ink = "#1b1620", brow = ink, my = 0, blush = 0, hideMouth, bruise, browW = 1, wrinkle, lash } = f, K = DEG;
  const q = g.canvas.width / 512; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, 512, 512); g.translate(256, 256); g.lineCap = g.lineJoin = "round"; g.scale(1, 1.15);
  const E = 19 * K, ey = -2 * K, cfg = { happy: [.12, 0, 1], laugh: [.18, -3, 1], shout: [-.45, 3, 1.05], angry: [-.42, 3.5, .92], sly: [-.22, 2.5, .68], flat: [0, 1, .95], shock: [.24, -5, 1.18], scared: [.4, -3, 1.15], sad: [.42, -1, .92], think: [.05, -1, .95], proud: [.15, -2, 1], soft: [.22, -1, .95], grit: [.3, 1, 0], sleepy: [.1, 1, .4] }[mood] ?? [.1, 0, 1];
  const [tilt, up, tall] = cfg;
  if (f.life) paintEyes(g, f);
  else {
  if (blush) { g.fillStyle = `rgba(240,90,90,${.35 * blush})`; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * 27 * K, 13 * K, 8 * K, 5 * K, 0, 0, tau); g.fill(); } }
  if (bruise) { g.fillStyle = "rgba(110,60,150,.45)"; g.beginPath(); g.ellipse(E, ey + K, 10 * K, 12 * K, 0, 0, tau); g.fill(); }
  for (const d of [-1, 1]) {
    const x = d * E + look[0] * 5 * K, y = ey - look[1] * 5 * K, closed = mood === "laugh" || mood === "proud" || mood === "grit";
    g.strokeStyle = ink; g.fillStyle = f.glowingEyes ? "#28e4ff" : ink;
    if (closed) { g.lineWidth = 2.3 * K; g.beginPath(); if (mood === "grit") { g.moveTo(x - 6 * K, y - 2 * K * d * 0); g.lineTo(x + 6 * K, y); } else g.arc(x, y + 4 * K, 6.5 * K, PI * 1.12, PI * 1.88); g.stroke(); }
    else {
      const h = 9.6 * K * tall * (1 - shut) + .9 * K, w = 5 * K * (mood === "shock" || mood === "scared" ? 1.08 : 1);
      { g.beginPath(); g.ellipse(x, y, w, h, 0, 0, tau); g.fill(); }
      if (shut < .5) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x + 1.4 * K, y - h * .36, 1.35 * K, 1.9 * K, 0, 0, tau); g.fill(); }
      if (mood === "sly" || mood === "sleepy") { g.lineWidth = 1.7 * K; g.beginPath(); g.moveTo(x - 6.5 * K, y - h + (d < 0 ? 0 : 0)); g.lineTo(x + 6.5 * K, y - h); g.stroke(); }
      if (lash) { g.lineWidth = 1.2 * K; g.beginPath(); g.moveTo(x + d * 4 * K, y - h * .7); g.lineTo(x + d * 8 * K, y - h * 1.05); g.stroke(); }
    }
    g.strokeStyle = brow; g.lineWidth = 2.7 * K * browW; const by = -19.5 * K + up * K, bx = d * 19 * K + look[0] * 2 * K, r = -tilt * d * -1;
    g.save(); g.translate(bx, by); g.rotate(d * tilt); g.beginPath(); g.moveTo(-6.4 * K, .8 * K); g.quadraticCurveTo(0, -1.8 * K, 6.4 * K, .8 * K); g.stroke(); g.restore();
  }
  }
  if (hideMouth) return;
  const human = f.life?.species === "person";
  g.translate(look[0] * 3 * K, (human ? f.life.young ? 24 : 26 : 17) * K + my * K);
  if (human) return paintMouth(g, f);
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 2 * K;
  const hole = (w, h, top = .25) => { const pth = new Path2D(); pth.moveTo(-w, -h * top); pth.quadraticCurveTo(0, -h * top * 1.7, w, -h * top); pth.bezierCurveTo(w * 1.05, h * .9, w * .45, h, 0, h); pth.bezierCurveTo(-w * .45, h, -w * 1.05, h * .9, -w, -h * top); pth.closePath(); g.save(); g.fillStyle = "#3a0f16"; g.fill(pth); g.clip(pth); g.fillStyle = "#e2574f"; g.beginPath(); g.ellipse(0, h * 1.02, w * .72, h * .55, 0, 0, tau); g.fill(); g.restore(); g.stroke(pth); };
  const o = open;
  if (mood === "laugh") return hole(11 * K, (9 + 4 * o) * K);
  if (mood === "shout") return hole((7.5 + 2 * o) * K, (9 + 6 * o) * K, .7);
  if (mood === "shock" && o < .12) { g.beginPath(); g.ellipse(0, 1.5 * K, 4 * K, 5.8 * K, 0, 0, tau); g.fillStyle = "#3a0f16"; g.fill(); g.stroke(); return; }
  if (o > .1) return hole((5.6 + 2.6 * (mood === "happy" ? 1 : .4) + 1.2 * sin(o * 9)) * K, (2.2 + 8 * o) * K, mood === "happy" || mood === "proud" ? .15 : .6);
  g.beginPath();
  if (mood === "grit") { g.fillStyle = "#fff"; g.rect(-9 * K, -3 * K, 18 * K, 6.5 * K); g.fill(); g.lineWidth = 1.2 * K; for (let i = -2; i <= 2; i++) { g.moveTo(i * 3.4 * K, -3 * K); g.lineTo(i * 3.4 * K, 3.5 * K); } g.moveTo(-9 * K, .3 * K); g.lineTo(9 * K, .3 * K); g.stroke(); return; }
  if (mood === "sad" || mood === "angry" || mood === "scared") g.arc(0, 8 * K, 8 * K, PI * 1.22, PI * 1.78);
  else if (mood === "flat" || mood === "sleepy") { g.moveTo(-5 * K, 1 * K); g.lineTo(5 * K, 1 * K); }
  else if (mood === "think") { g.moveTo(-4 * K, 2 * K); g.quadraticCurveTo(1 * K, -1 * K, 6 * K, 1.5 * K); }
  else if (mood === "sly") { g.moveTo(-7 * K, 1 * K); g.quadraticCurveTo(2 * K, 7 * K, 9 * K, -2.5 * K); }
  else g.arc(0, -5 * K, 9 * K, PI * .2, PI * .8);
  g.stroke();
}

// ───────── screen passes
const quadV = "varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }";
const common = "varying vec2 v; uniform sampler2D tC, tD; uniform vec2 px; uniform float near, far, tf; float Z(vec2 u){ float d=texture2D(tD,u).x; return near*far/(far-d*(far-near)); } float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }\n";
const aoF = common + `uniform float asp; vec3 pos(vec2 u){ float z=Z(u); return vec3((u*2.-1.)*vec2(asp,1.)*tf*z,-z); }
void main(){ vec3 p=pos(v); if(-p.z>60.){ gl_FragColor=vec4(1.); return; }
 vec3 a=pos(v+vec2(px.x,0.))-p, b=p-pos(v-vec2(px.x,0.)); vec3 dx=abs(a.z)<abs(b.z)?a:b; a=pos(v+vec2(0.,px.y))-p; b=p-pos(v-vec2(0.,px.y)); vec3 dy=abs(a.z)<abs(b.z)?a:b; vec3 n=normalize(cross(dx,dy));
 vec2 cell=mod(floor(gl_FragCoord.xy),4.); float occ=0., ph=(cell.x+cell.y*4.)/16.*6.283, R=.34; float sr=clamp(R/(tf*-p.z)*.5,.004,.12);
 for(int i=0;i<22;i++){ float f=(float(i)+.5)/22.; float an=ph+float(i)*2.39996; vec2 o=vec2(cos(an),sin(an)*asp)*sr*sqrt(f); vec3 q=pos(v+o)-p; float l=length(q)+1e-4; occ+=max(0.,dot(q/l,n)-.12)*smoothstep(R*1.6,0.,l); }
 gl_FragColor=vec4(vec3(clamp(1.-occ/22.*1.9,0.,1.)),1.); }`;
// Composite contact shadows in linear colour, before blur. A near
// silhouette also picks up a fine line wherever the far side of the
// edge is separated in depth. Never draw a contour on the sky itself.
const mixF = common + `uniform sampler2D tA;
uniform float cel;
void main(){ float z=Z(v), s=0., w=0.; for(int x=-3;x<=4;x++)for(int y=-3;y<=4;y++){ vec2 u=v+(vec2(float(x),float(y))-.5)*px; float k=1./(1.+abs(Z(u)-z)*18./max(z,.2)); s+=texture2D(tA,u).x*k; w+=k; } float ao=s/w; vec3 c=texture2D(tC,v).rgb; c*=mix(vec3(.30,.22,.34),vec3(1.),ao);
 if(cel>0. && z < 48.) {
   vec2 d = px * clamp(.00142/px.y, .95, 2.75);
   float edge=0.;
   for(int i=0;i<6;i++) {
     float a=1.04719755*float(i);
     float dz=Z(v+d*vec2(cos(a),sin(a)))-z;
     edge+=smoothstep(.018,.058,dz/max(z,.31));
   }
   float pen=.67*smoothstep(.15,3.3,edge);
   c*=mix(vec3(.61,.51,.72),vec3(1.),ao*ao);
   c=mix(c,vec3(.009,.004,.017),pen);
 }
 gl_FragColor=vec4(c,1.); }`;
const dofF = common + `uniform float focus, ap; float coc(float z){ return clamp(ap*(1./focus-1./z)*focus,-1.,1.); }
void main(){ float z=Z(v), c0=coc(z), m=ap>0.?19.*px.y*1080./1080.:0.; vec3 sum=texture2D(tC,v).rgb; float w=1., ph=ign(gl_FragCoord.xy)*.4; float asp=px.x/px.y;
 if(ap>0.) for(int i=1;i<130;i++){ float f=sqrt(float(i)/130.), an=ph+float(i)*2.39996; vec2 u=v+vec2(cos(an)*asp,sin(an))*f*m; float zs=Z(u), cs=coc(zs); float r=abs(cs); if(zs>z) r=min(r,abs(c0)); float k=smoothstep(f-.12,f+.06,r); vec3 t=texture2D(tC,u).rgb; k*=1.+min(3.,dot(t,vec3(.33)))*.5; sum+=t*k; w+=k; }
 gl_FragColor=vec4(sum/w,1.); }`;
const brF = "varying vec2 v; uniform sampler2D tC; uniform vec2 dir; uniform float cut; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-8;i<=8;i++){ float k=exp(-float(i*i)/28.); vec3 c=min(texture2D(tC,v+dir*float(i)).rgb,vec3(6.)); if(cut>0.) c*=smoothstep(cut,cut+1.2,max(c.r,max(c.g,c.b))); s+=c*k; w+=k; } gl_FragColor=vec4(s/w,1.); }";
const outF = `varying vec2 v; uniform sampler2D tC, tB; uniform float bloom, expo, sepia, vig, fade, time, sat, asp, edge, rad, grain, cel; uniform vec3 tint; uniform vec2 fuv;
vec3 neutral(vec3 c){ float s=.8-.04, d=.15; float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<s) return c; float q=1.-s; float n=1.-q*q/(p+q-s); c*=n/p; float g=1.-1./(d*(p-n)+1.); return mix(c,vec3(n),g); }
void main(){ vec3 c=texture2D(tC,v).rgb+texture2D(tB,v).rgb*bloom; c=neutral(c*expo*tint); float l=dot(c,vec3(.3,.59,.11)); if(cel>0.){
   float f=sqrt(max(l,.0))*6.;
   float band=(floor(f)+smoothstep(.35,.67,fract(f)))/6.;
   float k=clamp((band*band+.035)/(l+.035),.66,1.4);
   c*=mix(1.,k,cel*.69);
   c*=mix(vec3(.77,.83,1.13),vec3(1.09,1.01,.93),smoothstep(.04,.7,l));
   c+=vec3(.009,.004,.018)*(1.-smoothstep(.02,.22,l));
   l=dot(c,vec3(.3,.59,.11));
 } c=mix(vec3(l),c,sat); c=mix(c,vec3(l)*vec3(1.12,.95,.72)+vec3(.03,.02,0.),sepia);
 c*=mix(1.,edge,smoothstep(rad*.55,rad*2.1,length((v-fuv)*vec2(asp,1.)*vec2(.82,1.)))); vec2 q=(v-.5)*vec2(1.,.9); c*=1.-vig*smoothstep(.18,.75,dot(q,q)*2.2); c*=fade; c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
 vec3 h=fract(vec3(gl_FragCoord.xyx)*.1031+time*.137); h+=dot(h,h.yzx+33.33); float n=fract((h.x+h.y)*h.z)-.5; gl_FragColor=vec4(c+n*grain,1.); }`;

export function createEngine(W, H) {
  const ren = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  ren.setPixelRatio(1); ren.setSize(W, H, false); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.outputColorSpace = THREE.LinearSRGBColorSpace; ren.toneMapping = THREE.NoToneMapping;
  const pm = new THREE.PMREMGenerator(ren), env = pm.fromScene(new RoomEnvironment(), .04).texture;
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, ...o });
  const main = rt(W, H, { samples: 4, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }), ao = rt(W, H), a = rt(W, H), b = rt(W, H), s1 = rt(W / 4, H / 4), s2 = rt(W / 4, H / 4);
  const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
  const px = new THREE.Vector2(1 / W, 1 / H), U = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const base = { tC: null, tD: main.depthTexture, px, near: .05, far: 200, tf: 1 };
  const sh = (f, u) => new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: f, uniforms: U(u), depthTest: false, depthWrite: false });
  const mAO = sh(aoF, { ...base, asp: W / H }), mMix = sh(mixF, { ...base, tA: null, cel: 0 }), mDof = sh(dofF, { ...base, focus: 4, ap: 1 }), mBr = sh(brF, { tC: null, dir: new THREE.Vector2(), cut: 0 }), mOut = sh(outF, { tC: null, tB: null, cel: 0, bloom: .3, expo: 1, sepia: 0, vig: .5, fade: 1, time: 0, sat: 1.08, asp: W / H, edge: 1, rad: .3, grain: .02, fuv: new THREE.Vector2(.5, .5), tint: new THREE.Vector3(1, 1, 1) });
  const mAdd = new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: "varying vec2 v; uniform sampler2D tC; uniform float k; void main(){ gl_FragColor=vec4(texture2D(tC,v).rgb*k,1.); }", uniforms: U({ tC: null, k: 1 }), depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), acc = rt(W, H, { depthBuffer: false }); inkU.px.value.set(1 / W, 1 / H); inkU.w.value = 3.2 * H / 1080;
  const pass = (m, u, target) => { for (const k in u) m.uniforms[k].value = u[k]; quad.material = m; ren.setRenderTarget(target); ren.render(qs, qc); };
  return {
    ren, env, W, H,
    /** One frame. step(i) poses the scene for the i-th of n moments while the shutter is open; more moments, softer blur. */
    render(n, step, o) {
      inkU.cel.value = o.cel ?? 0;
      inkU.w.value = (o.cel ? 2.24 : 3.2) * H / 1080;
      ren.setRenderTarget(acc); ren.setClearColor(0, 1); ren.clear(); let last;
      for (let i = 0; i < n; i++) {
        const { scene, cam, focus, ap, envI } = (last = step(i)), c = { near: cam.near, far: cam.far, tf: tan((cam.fov * PI) / 360) };
        scene.environment = env; scene.environmentIntensity = envI ?? .35;
        ren.setRenderTarget(main); ren.render(scene, cam);
        pass(mAO, c, ao); pass(mMix, { ...c, cel: o.cel ?? 0, tC: main.texture, tA: ao.texture }, a);
        pass(mDof, { ...c, tC: a.texture, focus, ap }, b);
        ren.autoClear = false; pass(mAdd, { tC: b.texture, k: 1 / n }, acc); ren.autoClear = true;
      }
      pass(mBr, { tC: acc.texture, dir: new THREE.Vector2(3 / W, 0), cut: .95 }, s1); pass(mBr, { tC: s1.texture, dir: new THREE.Vector2(0, 5 / H), cut: 0 }, s2); pass(mBr, { tC: s2.texture, dir: new THREE.Vector2(8 / W, 0), cut: 0 }, s1); pass(mBr, { tC: s1.texture, dir: new THREE.Vector2(0, 10 / H), cut: 0 }, s2);
      const f = last.fuv ?? [.5, .5]; pass(mOut, { tC: acc.texture, tB: s2.texture, cel: o.cel ?? 0, bloom: o.bloom ?? .35, expo: o.expo ?? 1, sepia: o.sepia ?? 0, vig: o.vig ?? .45, fade: o.fade ?? 1, time: (o.time * 24) % 97, sat: o.sat ?? 1.1, edge: o.edge ?? 1, rad: o.rad ?? .3, grain: o.grain ?? .022, fuv: new THREE.Vector2(f[0], f[1]), tint: V(...(o.tint ?? [1, 1, 1])) }, null);
      return ren.domElement;
    },
  };
}
