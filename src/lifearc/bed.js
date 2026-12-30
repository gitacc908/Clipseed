import { cl, sin, cos, mix, S, PI } from "../toontales/engine.js";

// A performer sitting on the side of a bunk can turn onto their knees
// without stepping down. Move towards the centre across the mattress
// while keeping the same station along its length, even in a turned set.
export function mattressMark(seat, bed) {
  const c = cos(bed.yaw), s = sin(bed.yaw);
  const side = (seat.x - bed.x) * c - (seat.z - bed.z) * s;
  const shift = side - cl(side, -.11, .11);
  return { x: seat.x - c * shift, z: seat.z + s * shift };
}

export function tuckLegs(actor, seat, u) {
  const { size, leg } = actor;
  const floor = seat.y / size;
  const high = floor > leg + .06;
  const hip = seat.y + mix(.02, (.49 * leg + .1) * size, S(.12, .88, u));
  const feet = [-1, 1].map((d) => {
    // Pull the heels up in front of the edge before folding either
    // shin back under the body. The second knee takes the weight last.
    const t = cl((u - (d > 0 ? .09 : 0)) / .91);
    const y = mix(high ? floor + .02 / size - .8 * leg : .1, floor + .105, S(0, .44, t));
    const z = mix(high ? .34 : .46 * leg + .04, -.46 * leg, S(.36, 1, t));
    return [d * .19, y + .1 * sin(t * PI), z];
  });
  return { hip, feet };
}

// The near edge of the mattress and the pillow belong to the same
// piece of furniture. Pivot on the hips, bring the feet above the edge
// and turn on the mattress. Position the head on the pillow at rest.
export function recline(actor, seat, bed, progress) {
  const u = cl(progress), { size, leg, headY } = actor;
  const turn = S(.18, .84, u), back = headY - actor.hip;
  const delta = Math.atan2(sin(bed.yaw - seat.yaw), cos(bed.yaw - seat.yaw));
  const yaw = seat.yaw + delta * turn;
  const amount = S(.14, 1, u), angle = PI * .5 * amount, s = sin(angle), c = cos(angle);
  const move = S(.06, .85, u), up = S(0, .51, u);
  const hipX = mix(seat.x, bed.x + sin(bed.yaw) * back, move);
  const hipZ = mix(seat.z, bed.z + cos(bed.yaw) * back, move);
  const hipY = mix(seat.y + .02, bed.y + .3 * size, up);
  const hip = mix(seat.y + .02, actor.hip, amount);
  const x = hipX - sin(yaw) * back * s, z = hipZ - cos(yaw) * back * s;
  // Place the ankles relative to the moving hip, then undo the torso
  // rotation. Both heels come off the floor before the legs turn in.
  const high = seat.y / size > leg + .06;
  const feet = [-1, 1].map((d) => {
    const take = S(d < 0 ? 0 : .072, .44, u), arc = sin(PI * u);
    const y = mix(high ? -.8 * leg : .1 - (seat.y + .02) / size, 0, take) + .175 * arc;
    const z = mix(high ? .34 : .46 * leg + .04, leg - .05, S(.21, 1, u)) - .091 * arc;
    return [mix(.19, .17, amount) * d, hip / size + y * c - z * s, y * s + z * c];
  });
  return {
    x, y: 0, z, yaw, rest: {
      amount, hip, feet, lift: hipY - hip * c, slide: headY * s,
      head: hipY + (headY - actor.hip) * c,
    },
  };
}
