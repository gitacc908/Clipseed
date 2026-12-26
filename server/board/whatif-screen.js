// Read the performed pose and the camera actually in use on every frame.
// Positions are checked in the plane shared with props and again on screen.
import { footwork } from "../../shared/whatif-ensemble.ts";
import { framing } from "../../src/whatif/ensemble/camera.ts";
import {
  behindCast,
  tipPoint,
  prop,
  carPosition,
  glassPoint,
  letterPoint,
  badgePoint,
} from "../../src/whatif/ensemble/sampler.ts";
import {
  floor,
  rugEdge,
  caseHeight,
  wheel,
  radius,
  handle,
  hookHeight,
} from "../../src/whatif/ensemble/blocking.ts";

const physical = new Set([
  ...footwork,
  "tap",
  "setDown",
  "tip",
  "stall",
  "zip",
  "enter",
  "exit",
  "tremble",
  "reassure",
  "sit",
  "stand",
  "walk",
  "run",
  "read",
  "leaveNote",
  "stow",
  "blackout",
  "restore",
  "ring",
  "fumble",
  "polish",
  "present",
  "squeeze",
  "scramble",
  "pick",
  "put",
  "raise",
  "hug",
  "greet",
  "touch",
  "collide",
  "light",
  "dim",
  "throw",
  "give",
  "offer",
  "pass",
  "hook",
  "topple",
  "grip",
  "strain",
  "drop",
  "lower",
  "lift",
  "peel",
  "catch",
  "turn",
  "wind",
  "loseGrip",
  "kickback",
  "dock",
  "sugar",
  "crank",
  "serve",
  "balance",
  "spill",
  "jump",
  "slip",
  "recover",
  "arrive",
  "leave",
  "unzip",
  "taste",
  "push",
  "pull",
  "carry",
]);
const fullBody = [
  ...footwork,
  "walk",
  "run",
  "enter",
  "exit",
  "sit",
  "stand",
  "hug",
  "greet",
  "collide",
  "turn",
  "recover",
  "slip",
  "jump",
  "topple",
];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inFrame = ([x, y], edge = 0) =>
  x >= edge && x < 1280 - edge && y >= edge && y < 720 - edge;

function evidence(f, lead) {
  const { s, screen, angle } = f,
    { w, e } = s;
  const m = e.action;
  if (m === "dock") {
    const exterior = angle === "cable";
    const { x, y, scale } = carPosition(s, exterior);
    const cabin = [x, y + 165 * scale];
    return exterior ? cabin : screen(cabin);
  }
  if (m === "blackout" || m === "restore") return [640, 360];
  if (["coast", "vista", "cable", "ceiling"].includes(angle))
    return [-500, -500];
  if (["steady", "highFive", "helpUp", "floorFive"].includes(m))
    return screen(lead.hands[1].point);
  if (m === "relayFall")
    return screen(f.cast.find((a) => a.side !== lead.side).hip);
  if (m === "stamp") return screen(lead.feet[lead.dir > 0 ? 1 : 0].point);
  if (fullBody.includes(m)) return screen(lead.hip);
  if (m === "arrive" || m === "leave") return screen([328, 466]);
  if (m === "peel") return screen(badgePoint(w.bag, lead.head, lead.scale));
  if (m === "serve") return screen(glassPoint(s));
  if (m === "read" || m === "leaveNote" || m === "stow")
    return screen(letterPoint(s));
  if (m === "sugar" || m === "stall") return screen([486, 327]);
  if (m === "tap") return screen(lead.hands[1].point);
  if (m === "tip") return screen(tipPoint(s));
  if (
    [
      "touch",
      "loseGrip",
      "kickback",
      "wind",
      "crank",
      "taste",
      "ring",
    ].includes(m)
  )
    return screen(lead.hands[1].point);
  if (m === "spill" || m === "balance") return screen(prop(s));
  if (m === "reassure" && w.scene.kit === "open")
    return screen(lead.hands[1].point);
  return screen(prop(s));
}
export function inspectScreen(tracks, count = tracks.length) {
  let visibleFaces = 0,
    grips = 0,
    drift = 0,
    minClearance = Infinity;
  const closed = new Map();
  let wheelSamples = 0,
    wheelSlip = 0;
  const issues = [],
    observations = [],
    review = [];
  const flag = (list, frame, reason) => {
    if (!list.some((x) => x.reason === reason) && list.length < 60)
      list.push({ frame, reason });
  };
  // An eventual hand contact can be perfect even when the person has
  // spent the end of the preceding line suspended above the floor.
  // Check both the response time and the grip during the entire hold.
  for (const [i, trip] of tracks.events.entries()) {
    if (!trip.catchPending) continue;
    const next = tracks.events[i + 1];
    if (
      !next?.support ||
      next.action !== "steady" ||
      next.subject !== trip.subject ||
      next.start !== trip.end ||
      next.frame <= trip.frame ||
      next.frame - trip.frame > 0.68 * tracks.fps
    )
      flag(issues, trip.frame, trip.id + " catch arrives after the fall");
  }
  const moves = new Map();
  const edges = new Set(
    tracks.events.flatMap((e, i) =>
      e.action === "stumble" && tracks.events[i - 1]?.approachEdge
        ? [e.id]
        : [],
    ),
  );
  for (let frame = 0; frame < count; frame++) {
    const f = framing(tracks, frame),
      { s, cast, angle } = f,
      { w, e } = s;
    const m = e.action,
      kit = w.scene.kit;
    const fail = (why) => flag(issues, frame, e.id + " " + why),
      warn = (why) => flag(review, frame, e.id + " " + why);
    const lead = cast.find((a) => a.side === e.subject);
    if (!lead) {
      fail("missing performer");
      continue;
    }
    const outside = ["coast", "vista", "cable", "ceiling"].includes(angle);
    const castOnStage = cast.filter((a) => !a.a.gone);
    const drawn = outside ? [] : f.actors;
    if (
      [
        "face",
        "listener",
        "pov",
        "shoulder",
        "low",
        "wide",
        "two",
        "track",
      ].includes(angle) &&
      !["enter", "exit"].includes(m)
    ) {
      for (const h of f.heads) {
        if (
          !["low", "wide", "two", "track"].includes(angle) &&
          h.side !== (angle === "listener" ? f.listener : f.lead).side
        )
          continue;
        const border = Math.min(
          h.left * f.zoom + f.dx,
          h.top * f.zoom + f.dy,
          1280 - h.right * f.zoom - f.dx,
          720 - h.bottom * f.zoom - f.dy,
        );
        if (border < -3) warn("check headroom for " + h.side);
      }
    }
    const held = ["lantern", "bell", "parcel"].includes(kit);
    const objective = prop(s);
    let supporting = 0;
    for (const a of castOnStage) {
      if (!Number.isFinite(a.head[0] + a.head[1])) fail("invalid pose");
      const onScreen = drawn.includes(a) && inFrame(f.screen(a.head), -90);
      if (onScreen) {
        visibleFaces++;
        const avoid = (gap, what) => {
          minClearance = Math.min(minClearance, gap);
          if (gap < 0) fail(what);
        };
        if (f.near && a === f.lead) {
          const edge =
            dist(f.screen(a.head), [f.near.x, f.near.y]) -
            f.zoom * a.scale * 134 -
            132 * f.listener.scale * f.near.scale;
          avoid(edge, "foreground blocks a face");
        }
        for (const b of drawn) {
          if (a !== b)
            avoid(
              dist(a.head, b.head) - (a.scale + b.scale) * 130,
              "faces intersect",
            );
          for (const h of b.hands)
            avoid(
              dist(a.head, h.point) - a.scale * 118 - b.scale * 29,
              "hand enters face",
            );
        }
        if (held && f.loadInFrame && !behindCast(w)) {
          const center =
            kit === "lantern" ? [objective[0], objective[1] + 50] : objective;
          avoid(
            dist(a.head, center) -
              a.scale * 124 -
              (kit === "bell" ? 44 : w.scene.design?.object ? 70 : 59),
            "object crosses face",
          );
        }
        if (kit === "winch") {
          const { x, y, scale } = carPosition(s);
          avoid(
            dist([x, y + 170 * scale], a.head) - a.scale * 128 - 69 * scale,
            "passenger blocked",
          );
        }
      }
      for (const [index, h] of a.hands.entries()) {
        // A radial check alone lets a hand slide along a moving rim.
        // Compare the gripped points in the wheel's material coordinates.
        if (kit === "winch" && a.a.rim > 0.999 && h.grip > 0.999) {
          const key = a.side + index;
          const angle =
            Math.atan2(h.point[1] - wheel[1], h.point[0] - wheel[0]) - w.wheel;
          const last = closed.get(key);
          if (last?.frame === frame - 1 && last.period === w.scene.period) {
            const slip =
              2 * radius * Math.abs(Math.sin((angle - last.angle) * 0.5));
            wheelSamples++;
            wheelSlip = Math.max(wheelSlip, slip);
            if (slip > 2) fail("hand slides around the wheel");
          }
          closed.set(key, { angle, frame, period: w.scene.period });
        }
        const reach = dist(h.shoulder, h.point) / a.scale;
        if (reach > 254) fail("arm overextended");
        else if (reach > 235) warn("check reach");
        if (held && h.grip > 0.58 && dist(h.point, objective) <= 42) {
          grips++;
          supporting++;
        }
        if (h.grip < 0.999) continue;
        const gap =
          a.a.rim > 0.999
            ? Math.abs(dist(h.point, wheel) - radius)
            : a.a.grip > 0.999
              ? Math.max(
                  0,
                  Math.abs(h.point[0] - w.bag.x) - 43,
                  Math.abs(h.point[1] - w.bag.y) - 5,
                )
              : a.a.crank > 0.999
                ? Math.max(0, dist(h.point, handle(w.churn)) - 15)
                : 0;
        grips++;
        drift = Math.max(drift, gap);
        if (gap > 2) fail("grip left its target");
      }
    }
    if (
      held &&
      w.onTable < 0.999 &&
      !supporting &&
      !(m === "throw" && w.receiver > 0 && w.receiver < 1) &&
      !(m === "scramble" && w.dropped > 0 && w.flight)
    ) {
      const offstage = w.receiver === 1 && w.partner.gone && objective[0] < 0;
      if (!offstage) fail("no hand supports the " + kit);
    }
    if (kit === "winch" && w.brake > 0.9) {
      if (
        Math.abs(w.bag.y - hookHeight(w.brake)) > 3 ||
        Math.abs(w.bag.x - 1038) > 4
      )
        fail("hook misses the handle");
      if (floor - (w.bag.y + caseHeight) < 28)
        fail("weight appears supported by floor");
    }
    if (w.bag.y > floor - caseHeight + 5) fail("load passed through floor");
    if (
      w.bag.y < floor - caseHeight - 5 &&
      !w.hero.grip &&
      !w.partner.grip &&
      !w.brake
    )
      fail("unsupported load");
    if (!physical.has(m) || frame < e.start || frame > e.end) continue;
    const row = moves.get(e.id) ?? {
      action: m,
      id: e.id,
      first: frame,
      contact: e.frame,
      seen: 0,
      change: 0,
      views: new Set(),
      duration: e.end - e.start,
    };
    if (edges.has(e.id)) {
      // A valid fall on empty floor still fails the gag. Check the moving
      // shoe in the room and the actual view of the fold before the recoil.
      row.caughtEdge ??= false;
      if (
        s.p <= 0.69 &&
        drawn.includes(lead) &&
        inFrame(f.screen([rugEdge, floor]), 4) &&
        lead.feet.some(
          (foot) =>
            Math.abs(foot.point[0] - rugEdge) < 52 &&
            Math.abs(foot.point[1] - floor) < 69 &&
            inFrame(f.screen(foot.point), 4),
        )
      )
        row.caughtEdge = true;
    }
    if (
      !f.loadInFrame &&
      [
        "throw",
        "give",
        "pick",
        "put",
        "light",
        "dim",
        "squeeze",
        "present",
        "scramble",
        "ring",
      ].includes(m) &&
      Math.abs(frame - e.frame) < 2
    )
      fail("essential object outside the camera");
    const point = evidence(f, lead);
    const contact = Math.abs(frame - e.frame) <= Math.ceil(0.1 * tracks.fps);
    if (contact && inFrame(point, 8)) row.seen++;
    if (e.support && frame >= e.frame && frame <= e.support.recover) {
      const peer = castOnStage.find((a) => a !== lead);
      if (!peer || dist(lead.hands[1].point, peer.hands[1].point) > 22)
        fail("support released before balance returned");
    }
    if (contact && ["steady", "helpUp", "highFive", "floorFive"].includes(m)) {
      const peer = castOnStage.find((a) => a !== lead);
      if (!peer || outside || !drawn.includes(peer))
        fail("missing physical partner");
      else if (frame === e.frame) {
        if (dist(lead.hands[1].point, peer.hands[1].point) > 22)
          fail("disconnected hands");
        else grips++;
      }
    }
    if (contact && angle === "face" && m !== "turn")
      warn("check cut at contact");
    // Displacement is measured before camera motion. A crop cannot stand in for a lift.
    const worldPoint =
      m === "tip"
        ? tipPoint(s)
        : // The actor on the floor can hold still with an offered palm.
          // It is the standing partner who has to move into the slap.
          m === "floorFive"
          ? (cast.find((a) => a !== lead)?.hands[1].point ??
            lead.hands[1].point)
          : [
                "offerHand",
                "waitFive",
                "nurse",
                "spin",
                "stamp",
                "highFive",
              ].includes(m)
            ? lead.hands[m === "nurse" ? 0 : 1].point
            : m === "relayFall" || m === "helpUp"
              ? (cast.find((a) => a !== lead)?.hip ?? lead.hip)
              : fullBody.includes(m)
                ? lead.hip
                : prop(s);
    row.origin ??= worldPoint;
    row.change = Math.max(row.change, dist(worldPoint, row.origin));
    if (["walk", "run", "together", "limp", "enter", "exit"].includes(m)) {
      row.shoes ??= lead.feet.map((foot) => foot.point);
      for (const [i, foot] of lead.feet.entries())
        row.change = Math.max(row.change, dist(foot.point, row.shoes[i]));
    }
    row.views.add(angle);
    moves.set(e.id, row);
  }
  for (const { origin, shoes, views, ...r } of moves.values()) {
    const issue = (reason) => flag(issues, r.contact, r.id + " " + reason);
    if (!r.seen) issue("essential action outside frame at contact");
    if (r.caughtEdge === false) issue("shoe misses the visible rug edge");
    if (r.duration < Math.ceil(tracks.fps * 0.32))
      issue("too little time to play");
    if (
      [
        ...footwork,
        "run",
        "walk",
        "enter",
        "exit",
        "tip",
        "setDown",
        "throw",
        "give",
        "offer",
        "lift",
        "lower",
        "drop",
        "hook",
        "topple",
        "slip",
        "jump",
        "recover",
        "carry",
        "push",
        "pull",
      ].includes(r.action) &&
      r.change < 19
    )
      issue("no readable displacement");
    observations.push({ ...r, views: [...views] });
  }
  return {
    visibleFaces,
    grips,
    drift,
    wheelSamples,
    wheelSlip,
    minClearance,
    issues,
    observations,
    review,
  };
}
