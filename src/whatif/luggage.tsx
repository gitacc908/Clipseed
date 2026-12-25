import { add, mix, type Production, type Layout, type Point } from "./world";
const path = (pts: Point[]) => "M" + pts.map((p) => p.join(",")).join("L");
const ink = "#271838";
// A convex shell between two rounded profiles. Use a silhouette for the rim so
// there are no internal tessellation lines when the camera passes the centre.
function hull(points: Point[]) {
  const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function edge(list: Point[]) {
    const chain: Point[] = [];
    for (const p of list) {
      while (chain.length >= 2) {
        const [a, b] = chain.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0])) break;
        chain.pop();
      }
      chain.push(p);
    }
    return chain.slice(0, -1);
  }
  return [...edge(sorted), ...edge(sorted.reverse())];
}
export function Luggage({ layout, model }: { layout: Layout; model: Production["assets"]["marks"]["case"] }) {
  const { origin, prop, scale } = layout;
  const s = scale(add(origin, [0, 0, 0.22]));
  const [back, seam, zip, front] = model.contours.map((row) => row.map(prop));
  const decal = model.sticker.map(prop);
  const [a, b, c, d] = decal;
  const face = (x: number, z: number) => prop([x, -0.141, z]);
  const line = (pts: Point[], color: string, width: number) => (
    <path d={path(pts)} fill="none" stroke={color} strokeWidth={width * s} />
  );
  const wheels = model.wheels.map((p, i) => {
    const [x, y] = prop(add(p, [0, 0, 0.037]));
    return (
      <g key={i} transform={`translate(${x} ${y}) scale(${s})`} strokeWidth=".009">
        <path d="M-.018 -.05H.018L.023 0H-.023Z" fill="#6d5480" />
        <circle r=".036" fill="#363057" />
        <circle r=".015" fill="#ffdda0" stroke="#807096" strokeWidth=".006" />
      </g>
    );
  });
  return (
    <g stroke={ink} strokeWidth={s * 0.013} strokeLinejoin="round" strokeLinecap="round">
      {wheels.slice(0, 2)}
      <path d={path(hull([...back, ...front])) + "Z"} fill="#ee6332" />
      <path d={path(hull([...seam, ...front])) + "Z"} fill="url(#case)" strokeWidth={s * 0.009} />
      <path d={path(hull([...zip, ...front])) + "Z"} fill="#ffb443" strokeWidth={s * 0.006} />
      <path d={path(front) + "Z"} fill="url(#case)" strokeWidth={s * 0.009} />
      {line([face(-0.265, 0.354), face(0.265, 0.354)], "#a63a36", 0.006)}
      {line([face(-0.192, 0.432), face(0.187, 0.432)], "#ffe783", 0.013)}
      {[-0.18, -0.08, 0.02, 0.12, 0.19].map((x) => (
        <g key={x}>
          {line([face(x, 0.288), face(x, 0.144)], "#c44435", 0.022)}
          {line([face(x + 0.013, 0.277), face(x + 0.013, 0.149)], "#ffad50", 0.006)}
        </g>
      ))}
      <path
        d={path([face(-0.066, 0.453), face(0.066, 0.453), face(0.066, 0.355), face(-0.066, 0.355)]) + "Z"}
        fill="url(#cuff)"
        strokeWidth={s * 0.008}
      />
      {line([face(0, 0.423), face(0, 0.389)], ink, 0.014)}
      <path d={path(decal) + "Z"} fill="#fff1c7" strokeWidth={s * 0.007} />
      <path
        d={
          path([
            mix(d, a, 0.09),
            mix(mix(a, b, 0.38), d, 0.24),
            mix(b, d, 0.46),
            mix(mix(a, b, 0.8), c, 0.34),
            mix(c, b, 0.09),
          ]) + "Z"
        }
        fill="#147e9c"
        stroke="none"
      />
      {wheels.slice(2)}
      {line(model.handle.map(prop), ink, 0.038)}
      {line(
        model.handle.slice(1, 3).map((p) => prop(add(p, [0, 0, 0.008]))),
        "#795981",
        0.006,
      )}
    </g>
  );
}
