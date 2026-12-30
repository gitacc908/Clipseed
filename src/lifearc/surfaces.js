// The plate already describes the distant world. Reflect it into the 3D
// water, then break up highlights with small, independently moving waves.
// The shader stays in world coordinates as the camera follows an actor.
import { THREE, G, M, B, C, O, T, PI, tau, rnd, mat, paint, line, tube } from "../toontales/engine.js";

export const dryLake = (spec, surface) => ["sand", "earth", "stone"].includes(surface) &&
  /\b(salt(?:s|y|pan|bed|flat)?|cracked|parched|dried.up (sea|lake)|mudflat|baked clay)\b/i.test(spec.scenery ?? "");

// A tile of irregular salt polygons. Clip each one by the perpendicular
// bisectors to the nearest neighbouring sites, including across tile edges.
export function crust(floor) {
  const random = rnd(floor), n = 16, cell = 64, size = n * cell;
  const sites = Array.from({ length: n * n }, () => [.1 + .8 * random(), .1 + .8 * random(), random()]);
  const at = (i, j) => {
    const [x, y, l] = sites[(j + n) % n * n + (i + n) % n];
    return [(i + x) * cell, (j + y) * cell, l];
  };
  return paint(size, size, (c) => {
    const color = new THREE.Color(floor);
    const shade = (u) => "#" + color.clone().multiplyScalar(u).getHexString();
    c.fillStyle = shade(.46);
    c.fillRect(0, 0, size, size);
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      const [x, y, l] = at(i, j);
      let poly = [[-128, -128], [128, -128], [128, 128], [-128, 128]];
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        if (!a && !b) continue;
        const [px, py] = at(i + a, j + b), dx = px - x, dy = py - y;
        const dist = ([u, v]) => dx * (u - dx / 2) + dy * (v - dy / 2);
        const clipped = [];
        let prev = poly.at(-1), before = dist(prev);
        for (const point of poly) {
          const now = dist(point);
          if ((now > 0) !== (before > 0)) {
            const t = before / (before - now);
            clipped.push(prev.map((v, k) => v + (point[k] - v) * t));
          }
          if (now <= 0) clipped.push(point);
          before = now;
          prev = point;
        }
        poly = clipped;
      }
      const gradient = c.createLinearGradient(x, y - 35, x, y + 29);
      gradient.addColorStop(0, shade(.99 + .1 * l));
      gradient.addColorStop(1, shade(.85 + .12 * l));
      c.fillStyle = gradient;
      c.beginPath();
      for (const [u, v] of poly) c.lineTo(x + u * .976, y + v * .976);
      c.closePath();
      c.fill();
      c.strokeStyle = "#fffce981";
      c.lineWidth = l * 1.4;
      c.stroke();
    }
    for (let i = 0; i < 11000; i++) {
      c.fillStyle = i % 3 ? "#fffbe784" : "#6a433534";
      c.fillRect(random() * size, random() * size, random() * 2, random() * 1.7);
    }
  }, [9, 6]);
}

// Keep the original obstacle and walking coordinates of incidental shrubs
// when a village kit has been relocated to a barren lake bed.
export function mineral(parent, floor) {
  const random = rnd(floor);
  for (let i = 0; i < 11; i++) {
    const radius = .085 + random() * .115, y = .06 + random() * .36;
    const c = new THREE.Color(floor).lerp(new THREE.Color(0x756684), random() * .55);
    const o = M(parent, new THREE.DodecahedronGeometry(radius), c.getHex(), random() * .74 - .37, .03, random() * .6 - .3);
    o.scale.y = y / radius;
    o.rotation.set(.4 * random(), PI * random(), .44 * random());
  }
  return { box: [.5, .4, .5] };
}

const rippleVertex = `
uniform float lakeTime;
varying vec3 lakePoint;
`;
const waves = `
#include <begin_vertex>
lakePoint = position;
transformed.y += .009*sin(position.x*2.75+position.z*3.3-lakeTime*1.7)
               + .007*sin(position.z*4.5-position.x*.94+lakeTime*2.2);
`;
const rippleFragment = `
uniform sampler2D skyPainting;
uniform float lakeTime;
uniform vec2 footprints[10];
varying vec3 lakePoint;
`;
const rippleColor = `
#include <color_fragment>
vec2 p = lakePoint.xz;
float t = lakeTime;
float w = sin(p.y*5.13+cos(p.x*3.42+t*.86)+t*2.4);
float b = sin(p.y*11.3+sin(p.x*2.1+t*.4)*2.05+cos(p.x*4.4+t*.52)+t*1.82);
float c = sin(p.y*34.6+p.x*2.2-t*2.37+sin(3.1*p.x+t));
float noise = .36*w+.4*b+.24*c;
float ring = 0.;
for (int j=0; j<10; j++) {
 float d = length(footprints[j] - p);
 ring += (1.-smoothstep(.16,.7,d))*smoothstep(.09,.15,d)*sin(d*33.-t*4.);
}
vec3 ray = normalize(lakePoint-cameraPosition);
float heading = atan(ray.x,-ray.z);
float u = abs(mod(.5-heading*.63661977,2.)-1.);
float v = .354 + clamp(-ray.y*.53,0.,.58) + noise*.052+ring*.031;
vec3 sky = texture2D(skyPainting, vec2(clamp(u+b*.008, .001,.999),v)).rgb;
float distanceFade = smoothstep(8.,18.,length(p));
float glint = smoothstep(.69,.93,noise) + max(0.,ring)*.6;
vec3 shade = vec3(.017,.085,.118);
vec3 reflection = mix(sky,shade,.52)*(1.+.23*floor(2.*noise));
reflection += vec3(.3,.53,.63)*glint*.32;
diffuseColor.rgb = reflection*(1.-distanceFade);
totalEmissiveRadiance += mix(reflection*.58,texture2D(skyPainting,vec2(u,.331)).rgb,distanceFade);
`;

function water(parent, k, map, flood) {
  const material = new THREE.MeshStandardMaterial({ roughness: .54, metalness: .02, envMapIntensity: .035 });
  const clock = { value: 0 };
  const feet = Array.from({ length: 10 }, () => new THREE.Vector2(200, 200));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lakeTime = clock;
    shader.uniforms.skyPainting = { value: map };
    shader.uniforms.footprints = { value: feet };
    shader.vertexShader = rippleVertex + shader.vertexShader.replace("#include <begin_vertex>", waves);
    shader.fragmentShader = rippleFragment + shader.fragmentShader.replace("#include <color_fragment>", rippleColor);
  };
  const geometry = new THREE.PlaneGeometry(44, 44, 156, 156);
  geometry.rotateX(-PI / 2);
  const o = M(parent, geometry, material, 0, flood ? .047 : -.135, 0);
  o.userData.keep = true;
  o.castShadow = false;
  return (t) => {
    clock.value = t;
    let n = 0;
    if (flood) {
      for (const a of Object.values(k.actors ?? {})) {
        if (n >= feet.length) break;
        if (!a.mv.length) continue;
        const p = k.where(a.id, t);
        if (a.vis.findLast((v) => v.t <= t)?.on) feet[n++].set(p.x, p.z);
      }
    }
    while (n < feet.length) feet[n++].set(200, 200);
  };
}

export function surfaceOf(spec, base, floor) {
  if (spec.surface) return spec.surface;
  const c = new THREE.Color(floor);
  // Older boards have only a palette. A warm mountain floor is rock or
  // earth. A deep blue coastal floor can be ankle deep in water.
  if (base.back === "sea") return c.b > c.r * 1.4 && c.r < .2 ? "water" : "pier";
  if (base.floor === "snow" && c.r > c.b * 1.5) return "earth";
  return base.floor;
}

export function groundDetail(parent, k, map, surface, base, floor) {
  if (surface === "water" || surface === "pier" || base.back === "sea") {
    return water(parent, k, map, surface === "water");
  }
  if (!["earth", "grass", "sand", "stone", "snow"].includes(surface)) return () => {};
  const r = rnd(floor), root = G(parent);
  const dark = new THREE.Color(floor).lerp(new THREE.Color(0x22182b), .45);
  const light = new THREE.Color(floor).lerp(new THREE.Color(0xffdfb1), .22);
  const edge = [floor, dark.getHex(), light.getHex()];
  for (let i = 0; i < 110; i++) {
    const x = 15 * r() - 7.5, z = 10 * r() - 7;
    const n = .016 + r() ** 3 * (z < -2.6 ? .27 : .075);
    const q = M(root, new THREE.DodecahedronGeometry(n, 0), mat(edge[i % 3], { smooth: true, r: 1 }), x, -.002, z);
    q.scale.set(1.4, .45, 1);
    q.rotation.y = r() * tau;
    q.castShadow = false;
  }
  if (surface === "earth" || surface === "grass") {
    const blades = new THREE.ConeGeometry(.016, .24, 3);
    for (let i = 0; i < 80; i++) {
      const x = 17 * r() - 8.5, z = 5 * r() - 6.7;
      for (let j = 0; j < 7; j++) {
        const b = M(root, blades, [0xb9a669, 0xcbb685, 0x766843][j % 3], x + .13 * r(), .06, z + .05 * r());
        b.rotation.z = -.46 + .86 * r();
        b.scale.y = .6 + r() * .64;
        b.castShadow = false;
      }
    }
  }
  return () => {};
}

// Ground actors in a recognisable place at medium distance. These add
// detail to existing stage furniture without changing its seats or bounds.
export function finishPiece(parent, piece, options) {
  const metal = mat(0xbb8a51, { m: .6, r: .42 }), beam = mat(0x462d2c), trim = mat(0xf1cc8e);
  if (piece === "rowboat") {
    for (const y of [.433, .502]) {
      const rim = T(parent, y < .5 ? beam : trim, 0, y, 0, .8, .022);
      rim.rotation.x = PI / 2;
      rim.scale.set(1.7, .8, 1);
    }
    for (let i = 0; i < 16; i++) {
      const a = tau * i / 16;
      O(parent, metal, Math.sin(a) * 1.37, .46, Math.cos(a) * .64, .017);
    }
    for (const d of [-1, 1]) {
      C(parent, beam, 0, .47, d * .635, .032, .2);
      T(parent, metal, 0, .603, d * .635, .061, .015);
    }
    tube(parent, 0xdac495, [[-.86, .5, .505], [-.26, .312, .615], [.39, .474, .65], [.958, .334, .467]], .012);
  } else if (piece === "door_frame") {
    const slab = parent.children[0];
    const hinge = G(parent, -.5, 0, 0);
    hinge.userData.keep = true;
    const leaf = G(hinge, .5);
    if (slab) leaf.add(slab);
    for (const d of [-1, 1]) B(parent, beam, d * .536, 1.13, 0, .092, 2.31, .19);
    B(parent, beam, 0, 2.247, 0, 1.23, .13, .222);
    for (const d of [-1, 1]) {
      for (const y of [.47, 1.57]) {
        B(leaf, options.color ?? 0x8b5238, 0, y + .04, d * .067, .811, .701, .052);
        B(leaf, beam, -.413, y, d * .108, .243, .07, .048);
        O(leaf, metal, -.348, y, d * .138, .019);
      }
      B(leaf, beam, .36, 1.072, d * .067, .112, .23, .06);
      O(leaf, metal, .36, 1.105, d * .124, .047);
    }
    return (open) => { hinge.rotation.y = -1.57 * open; };
  }
}

// Split a pier at each mooring. From a low camera a hull should meet
// reflective water and from above its seats should line up with the deck.
export function pier(parent, pieces, color) {
  const bounds = pieces.filter(([piece]) => piece === "rowboat").map(([, x, z, yaw = 0]) => {
    const dx = 1.43 * Math.abs(Math.cos(yaw)) + .77 * Math.abs(Math.sin(yaw)) + .09;
    const dz = .74 * Math.abs(Math.cos(yaw)) + 1.44 * Math.abs(Math.sin(yaw));
    return [x - dx, x + dx, z + dz + .08];
  });
  const edges = [...new Set([-10, 10, ...bounds.flatMap(([a, b]) => [a, b])])].sort((a, b) => a - b);
  const beam = 0x4c3229, pin = 0x413a40;
  const rand = rnd(41);
  const planks = [.18, .1, 0, -.07, -.15].map((w) => {
    const c = new THREE.Color(color).lerp(new THREE.Color(w > 0 ? 0xe9b988 : 0x392a36), Math.abs(w));
    return mat(c.getHex(), { r: .8 });
  });
  for (let i = 1; i < edges.length; i++) {
    const left = edges[i - 1], right = edges[i], x = (left + right) * .5, width = right - left;
    if (width < .05) continue;
    const z = Math.max(-2.89, ...bounds.filter(([a, b]) => a < x && b > x).map((b) => b[2]));
    B(parent, beam, x, -.09, z, width, .22, .14);
    const n = Math.max(2, Math.ceil(width / 2.1)), step = width / n;
    for (let k = 0; k <= n; k++) {
      const xx = left + .07 + (width - .14) * k / n;
      C(parent, beam, xx, -.31, z - .14, .108, 1.17);
      for (const y of [.07, .12, .17]) C(parent, 0xbb9165, xx, y, z - .14, .122, .04);
      B(parent, beam, xx, -.11, (z + 6) / 2, .137, .19, 6 - z);
    }
    const count = Math.ceil((6 - z) / .282), depth = (6 - z) / count;
    for (let j = 0; j < count; j++) {
      const zz = z + depth * (.5 + j);
      for (let k = 0; k < n; k++) {
        const xx = left + (k + .5) * step;
        const q = B(parent, planks[Math.floor(rand() * planks.length)], xx, -.048, zz, step - .008, .095, depth - .005, .006);
        q.castShadow = false;
        for (const d of [-1, 1]) {
          const nail = C(parent, pin, xx + d * (step * .5 - .073), -.001, zz, .013, .006, .012, 6);
          nail.castShadow = false;
        }
      }
    }
  }
}
