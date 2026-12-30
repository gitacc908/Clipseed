import { THREE, V, cl, S } from "../toontales/engine.js";

// Intersect a sphere around the recipient (length of the object) with
// the holder's reach. Of the possible grips choose the one nearest the
// wrist pose the director supplied. All coordinates are in world space.
export function gripPoint(shoulder, palm, target, length, reach) {
  const axis = shoulder.clone().sub(target), toward = palm.clone().sub(target);
  const d = axis.length();
  if (d < .001 || length < .001) return palm.clone();
  axis.divideScalar(d);
  const limit = cl((d * d + length * length - reach * reach) / (2 * d * length), -1, 1);
  if (toward.lengthSq() < 1e-6) toward.copy(axis);
  toward.normalize();
  if (toward.dot(axis) < limit) {
    toward.projectOnPlane(axis);
    if (toward.lengthSq() < 1e-6) toward.set(0, -1, 0).projectOnPlane(axis);
    if (toward.lengthSq() < 1e-6) toward.set(1, 0, 0).projectOnPlane(axis);
    toward.setLength(Math.sqrt(Math.max(0, 1 - limit * limit))).addScaledVector(axis, limit);
  }
  const grip = target.clone().addScaledVector(toward, length);
  if (grip.distanceTo(shoulder) > reach) grip.sub(shoulder).setLength(reach).add(shoulder);
  return grip;
}

export function reachCues(shots, items, actors) {
  const cues = [];
  for (const s of shots) {
    for (const e of s.effects ?? []) if (e.touch) {
      cues.push({ what: e.what, who: e.touch, to: e.to, start: s.at[e.on], end: s.at[e.on] + e.duration });
    }
    // An old board may already have the open mouth, close two-subject
    // framing and a key on a bite. Require all three to infer contact.
    for (const v of s.views) {
      if (v.size !== "close" || !/^(bite|bites|bit|clamp|clamps)$/.test(v.on)) continue;
      const what = v.of.find((id) => ["stick", "pole"].includes(items[id]?.grip));
      const who = v.of.find((id) => actors[id]);
      if (!what || !who || s.effects?.some((e) => e.what === what && e.touch) ||
          !s.poses?.some((p) => p.who === who && p.on === v.on && p.open > .25)) continue;
      const start = s.at[v.on], move = s.acts.find((a) => a.who === who && s.at[a.on] > start &&
        ["sit", "run", "go", "stand", "jump"].includes(a.do));
      cues.push({ what, who, to: "chin", start, end: Math.min(s.end, start + 1.25, move ? s.at[move.on] + .09 : Infinity) });
    }
  }
  return cues;
}

const up = V(0, 1, 0);
function align(k, e, t, blend) {
  const item = k.items[e.what], other = k.actors[e.who];
  if (!item?.root.visible || !other?.root.visible || !other.palmR) return;
  const state = item.st.findLast((s) => s.t <= t);
  if (state?.type !== "hand" || state.who === e.who) return;
  const actor = k.actors[state.who];
  if (!actor?.arms || Math.abs(actor.sc.rotation.x) > .1) return;
  const side = state.left ? "L" : "R", arm = actor.arms[state.left ? 0 : 1];
  const shoulder = arm.b[3].getWorldPosition(V());
  const palm = actor["palm" + side].getWorldPosition(V());
  const chin = e.to === "chin";
  const target = chin ? other.head.localToWorld(V(0, -.212, .484))
    : other["palm" + e.to].getWorldPosition(V());
  const length = item.center.y + item.extent.y * .5 - (chin ? .016 : .063);
  if (length < .14) return;
  const reach = .741 * actor.size;
  const grip = gripPoint(shoulder, palm, target, length, reach);
  const goal = palm.lerp(grip, blend);
  actor.pose({ ...actor.now, [side]: { w: goal.toArray(), limit: .775 }, ["curl" + side]: .91 });
  actor.root.updateMatrixWorld(true);
  const hand = actor["palm" + side].getWorldPosition(V());
  const dir = target.clone().sub(hand), distance = dir.length();
  if (distance < .01) return;
  dir.divideScalar(distance);
  // Keep a flat blade parallel to the ground as it meets a chin.
  const normal = up.clone().projectOnPlane(dir);
  if (normal.lengthSq() < .001) normal.set(0, 0, 1).projectOnPlane(dir);
  normal.normalize();
  const mat = new THREE.Matrix4().makeBasis(dir.clone().cross(normal), dir, normal);
  item.root.position.copy(hand).addScaledVector(dir, cl(distance - length, -.085, .085) * blend);
  item.root.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(mat), blend);
  item.tip = item.root.localToWorld(V(0, length, 0));
  other.touching = chin && blend > .04;
}

export function reachMotion(k, shots) {
  const cues = reachCues(shots, k.items, k.actors);
  if (!cues.length) return;
  const act = k.act;
  for (const e of cues) if (k.items[e.what]) (k.items[e.what].touches ??= []).push(e);
  k.act = (t) => {
    act(t);
    for (const e of cues) {
      if (k.actors[e.who]) k.actors[e.who].touching = false;
      if (k.items[e.what]) k.items[e.what].tip = null;
    }
    for (const e of cues) {
      const blend = S(e.start - .69, e.start - .04, t) * S(e.end + .38, e.end, t);
      if (blend) align(k, e, t, blend);
    }
  };
}
