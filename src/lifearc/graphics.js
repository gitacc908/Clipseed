import { S, cl } from "../toontales/engine.js";
import { heads, frameTimes, placeLabel, leader, clear } from "./layout.js";

const ink = "#20121e", cream = "#fff5d8", gold = "#ffce63";
const roman = (n) => {
  let s = "";
  for (const [i, c] of [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]])
    while (n >= i) { s += c; n -= i; }
  return s;
};
const measure = (g, str, size) => {
  g.font = size + 'px "Archivo Black", "Dela Gothic One", sans-serif';
  return g.measureText(str).width;
};

function letters(g, text, x, y, size, color, width, stroke = 0, align = "center") {
  measure(g, text, size);
  g.textAlign = align; g.textBaseline = "middle";
  if (stroke) {
    g.lineWidth = stroke;
    g.strokeStyle = ink;
    g.strokeText(text, x, y + 4, width);
    g.strokeText(text, x, y, width);
  }
  g.fillStyle = color;
  g.fillText(text, x, y, width);
}
function print(g, q, w, h, elapsed, d) {
  const middle = h / 2, center = w / 2;
  if (q.kind === "name") {
    letters(g, q.text.toUpperCase(), center, middle - (q.sub ? 32 : 8), 99, cream, w - 42, 13);
    const u = S(.05, .43, elapsed);
    g.fillStyle = "#c55833";
    g.fillRect(18, middle + (q.sub ? 20 : 40), (w - 36) * u, 7);
    if (q.sub) letters(g, q.sub, center, middle + 55, 34, gold, w - 48, 7);
  } else if (q.kind === "count") {
    const n = Math.round(q.from + (q.to - q.from) * S(.08, Math.min(1.1, d * .65), elapsed));
    letters(g, q.text.toUpperCase(), center, 49, 46, cream, w - 38, 9);
    letters(g, String(n), center, 138, 121, gold, w - 49, 12);
  } else if (q.kind === "chapter") {
    g.save(); g.translate(30, 41); g.rotate(Math.PI / 4);
    g.fillStyle = "#e2612e"; g.strokeStyle = ink; g.lineWidth = 5;
    g.strokeRect(-11, -11, 22, 22); g.fillRect(-11, -11, 22, 22); g.restore();
    letters(g, roman(q.index), 62, 42, 34, gold, w - 84, 7, "left");
    const title = q.lines ?? [q.text];
    title.forEach((line, i) => letters(g, line.toUpperCase(), 12, 111 + i * 86, 83, cream, w - 32, 12, "left"));
  } else {
    g.beginPath();
    g.roundRect(10, 10, w - 20, h - 25, q.kind === "quote" ? 42 : 6);
    g.fillStyle = ink; g.fill(); g.strokeStyle = ink; g.lineWidth = 10; g.stroke();
    g.beginPath(); g.roundRect(10, 6, w - 20, h - 25, q.kind === "quote" ? 42 : 6);
    g.fillStyle = cream; g.fill();
    const lines = q.lines;
    lines.forEach((s, i) => letters(g, s, center, middle + (i * 2 - lines.length + 1) * 33, 51, ink, w - 76));
  }
}

function wrapLine(text) {
  const spaces = [...text.matchAll(/\s/g)].map((m) => m.index);
  const at = spaces.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  if (at) return [text.slice(0, at), text.slice(at + 1)];
  if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u.test(text)) {
    const glyphs = Array.from(text), mid = Math.ceil(glyphs.length / 2);
    return [glyphs.slice(0, mid).join(""), glyphs.slice(mid).join("")];
  }
  return [text];
}

function dimensions(g, q, study) {
  const label = (s, n) => measure(g, s.toUpperCase(), n);
  switch (q.kind) {
    case "name": return [cl(Math.max(label(q.text, 99), measure(g, q.sub ?? "", 34)) + 56, 280, 735), 184];
    case "chapter": {
      q.lines = study && label(q.text, 83) > 575 ? wrapLine(q.text) : [q.text];
      return [cl(Math.max(...q.lines.map((line) => label(line, 83))) + 42, 305, study ? 675 : 943), 183 + 86 * (q.lines.length - 1)];
    }
    case "count": return [cl(Math.max(label(q.text, 46), ...[q.from, q.to].map((x) => measure(g, String(x), 121))) + 62, 283, 719), 225];
    default: {
      const text = q.kind === "quote" ? "“" + q.text + "”" : q.text;
      q.lines = [text];
      if (measure(g, text, 51) > 840) {
        q.lines = wrapLine(text);
      }
      return [cl(Math.max(...q.lines.map((s) => measure(g, s, 51))) + 99, 275, 967), q.lines.length > 1 ? 211 : 140];
    }
  }
}

export function graphics(E, shots, pose) {
  const cv = document.createElement("canvas"); cv.width = E.W; cv.height = E.H;
  const g = cv.getContext("2d"), plans = new WeakMap();
  function plan(v) {
    if (plans.has(v)) return plans.get(v);
    const chapter = v.s.chapter && v.first;
    if (!chapter && !v.graphic) return;
    const spec = chapter ? {
      kind: "chapter", text: v.s.chapter, index: shots.slice(0, v.s.i + 1).filter((s) => s.chapter).length,
    } : { ...v.graphic };
    const [w, h] = dimensions(g, spec, v.study), to = Math.min(v.to, v.from + (chapter ? 2.6 : 4.5));
    const times = frameTimes(v.from, to), faces = [];
    if (!v.study) {
      const k = pose(v.from), quick = k.quick;
      k.quick = true;
      try { for (const t of times) faces.push(...heads(pose(t))); }
      finally { k.quick = quick; }
    }
    // The operating model in a study also needs an uncluttered centre.
    if (v.study) faces.push({ x: 519, y: 100, w: 882, h: 880 });
    const box = to - v.from >= .79 && placeLabel(spec.kind, w, h, faces);
    const p = { spec, w, h, to, box, report: { kind: spec.kind, text: spec.text, box: box || null, frames: times.length / 3 } };
    plans.set(v, p);
    return p;
  }
  return {
    review: (v) => plan(v)?.report,
    plan,
    draw(image, p, v, t, faces) {
      if (!p || t >= p.to || !clear(p.box, faces)) return image;
      const { box, spec, w, h } = p, elapsed = t - v.from, d = p.to - v.from;
      const a = S(0, .15, elapsed) * S(0, .15, d - elapsed);
      g.save(); g.drawImage(image, 0, 0);
      g.scale(cv.width / 1920, cv.height / 1080);
      g.lineJoin = "round"; g.globalAlpha = a;
      if (spec.kind === "name" && spec.who) {
        const arrow = leader(box, faces.find((r) => r.id === spec.who), faces);
        if (arrow && elapsed > .17) {
          const { x, y, ex, ey } = arrow;
          g.save(); g.translate(x, y); g.rotate(Math.atan2(ey - y, ex - x));
          const l = Math.hypot(ey - y, ex - x) * S(.17, .48, elapsed);
          if (l > 26) {
            g.beginPath(); g.moveTo(0, -4); g.lineTo(l - 23, -4); g.lineTo(l - 23, -12);
            g.lineTo(l, 0); g.lineTo(l - 23, 12); g.lineTo(l - 23, 4); g.lineTo(0, 4);
            g.closePath(); g.strokeStyle = ink; g.lineWidth = 7; g.stroke(); g.fillStyle = cream; g.fill();
          }
          g.restore();
        }
      }
      // A final clip and a new test against every rendered shutter sample
      // keep font fallback, accents and overshoot inside the reserved area.
      g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip();
      const scale = .91 + .09 * S(0, .2, elapsed);
      g.translate(box.x + box.w / 2, box.y + box.h / 2);
      g.scale(scale * box.w / w, scale * box.h / h);
      g.translate(-w / 2, -h / 2);
      print(g, spec, w, h, elapsed, d);
      g.restore();
      return cv;
    },
  };
}
