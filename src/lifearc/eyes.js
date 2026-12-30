// Painted at twice the resolution of the face chart. The chart follows a
// spherical patch on the skull. Eye direction moves the iris inside the lid.
const tau = 2 * Math.PI;
const clamp = (n, limit) => Math.max(-limit, Math.min(n, limit));
const moods = {
  happy: [.07, 0, .92], laugh: [.17, -9, .08], shout: [-.51, 4, .94],
  angry: [-.48, 6, .65], sly: [-.28, 6, .56], flat: [0, 6, .72],
  shock: [.21, -13, 1.15], scared: [.46, -10, 1.07], sad: [.38, 3, .8],
  think: [.04, 3, .84], proud: [.17, -5, .71], soft: [.2, 3, .88],
  grit: [-.31, 9, .49], sleepy: [.07, 11, .36],
};

export function paintEyes(g, f) {
  const { mood = "happy", look = [0, 0], shut = 0, life, lash } = f;
  const { young, iris, trim, species } = life, human = species === "person";
  const age = life.age ?? 22, senior = human && age >= 55;
  const [tilt, lift, tall] = moods[mood] ?? moods.happy;
  const dark = "#211427", cream = "#fffcf5";
  const w = human ? young ? 44 : senior ? 35 : 37 : young ? 51 : 45;
  const h = w * (human ? young ? .91 : senior ? .51 : .619 : young ? 1.1 : .97);
  const ball = (x, y, rx, ry, color) => {
    g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, tau); g.fill();
  };
  if (life.muzzle) {
    g.fillStyle = trim;
    g.beginPath();
    g.moveTo(0, 34);
    for (const d of [-1, 1]) {
      g.save(); g.scale(d, 1);
      g.moveTo(0, 34); g.bezierCurveTo(45, 34, 104, 65, 171, 28);
      g.lineTo(155, 49); g.lineTo(178, 44);
      g.bezierCurveTo(136, 111, 95, 157, -3, 153);
      g.lineTo(-3, 34); g.fill(); g.restore();
    }
  }
  for (const d of [-1, 1]) {
    const x = d * (human ? 70 : 79), y = human ? young ? 5 : -7 : -16;
    if (human) {
      const rose = g.createRadialGradient(x, 34, 0, x, 34, 49);
      rose.addColorStop(0, young ? "#e557493d" : "#ba4f4632");
      rose.addColorStop(1, "#db644800");
      ball(x, 34, 55, 38, rose);
      if (life.freckles) {
        for (const [u, v] of [[31, 36], [47, 32], [60, 45], [94, 41], [81, 49], [108, 31]])
          ball(u * d, v, 2.4, 2.1, "#753926a6");
      }
      if (!young) {
        // The socket under the upper lid and a small reflected highlight
        // give the eye volume as the character looks away from the key.
        const socket = g.createRadialGradient(x, y - 12, 1, x, y - 8, 51);
        socket.addColorStop(0, senior ? "#5217299e" : "#54172e62");
        socket.addColorStop(1, "#54172e00");
        ball(x, y - 7, 58, 43, socket);
      }
      if (age > 33) {
        g.save();
        g.scale(d, 1);
        g.strokeStyle = age < 50 ? "#6635406c" : senior ? "#46172aaf" : "#61303f8c";
        g.lineWidth = age < 50 ? 2.2 : senior ? 4 : 3;
        g.beginPath();
        g.moveTo(51, 19);
        g.quadraticCurveTo(77, 37, 101, 14);
        if (senior) {
          g.moveTo(106, -4); g.quadraticCurveTo(120, -4, 130, 4);
          g.moveTo(111, -12); g.lineTo(128, -16);
          g.moveTo(106, 5); g.lineTo(121, 15);
          g.moveTo(41, 48); g.bezierCurveTo(55, 57, 59, 85, 56, 94);
          g.moveTo(19, -45); g.quadraticCurveTo(18, -58, 24, -64);
          g.moveTo(4, -91); g.quadraticCurveTo(32, -88, 57, -94);
          g.moveTo(69, 36); g.quadraticCurveTo(85, 40, 97, 29);
        }
        g.stroke();
        if (senior) {
          g.strokeStyle = "#ffcb8e96";
          g.lineWidth = 2.5;
          g.beginPath();
          g.moveTo(51, 23); g.quadraticCurveTo(76, 41, 103, 17);
          g.moveTo(48, 51); g.quadraticCurveTo(63, 66, 62, 89);
          g.stroke();
        }
        g.restore();
      }
    }
    if (f.blush) {
      g.save(); g.globalAlpha = .4 * f.blush;
      ball(x * 1.35, y + h + 25, 29, 14, "#fb795f"); g.restore();
    }
    g.save(); g.translate(x, y);
    if (life.mask) ball(6 * d, -5, w * 1.48, h * 1.62, life.mask);
    const angle = tilt * d * (mood === "angry" || mood === "shout" ? .83 : .46);
    g.rotate(angle);
    const H = Math.max(1, h * tall * (1 - shut));
    const cap = new Path2D();
    const k = human && !young ? .79 : .98;
    cap.moveTo(-w, 0);
    cap.bezierCurveTo(-w * k, -H * 1.46, w * k, -H * 1.46, w, 0);
    const lid = new Path2D(cap);
    lid.bezierCurveTo(w * k, H * 1.26, -w * k, H * 1.26, -w, 0);
    lid.closePath();
    if (H > 4) {
      g.save(); g.clip(lid);
      g.fillStyle = cream; g.fillRect(-w, -2 * H, w * 2, H * 4);
      const r = w * (human ? young ? .78 : .6 : .88) * (mood === "shock" ? .79 : 1);
      const cx = clamp(look[0], 1) * w * .47 - d * w * .095;
      const cy = -clamp(look[1], 1) * h * .51 - h * .02;
      const gem = g.createLinearGradient(0, cy - r, 0, cy + r);
      gem.addColorStop(0, "#170f26"); gem.addColorStop(.64, iris); gem.addColorStop(1, "#fff1be");
      ball(cx, cy, r, r * 1.05, gem);
      g.strokeStyle = dark; g.lineWidth = 4; g.stroke();
      g.save();
      g.translate(cx, cy); g.strokeStyle = "#fff9c577"; g.lineWidth = 1.2;
      for (let i = 0; i < 30; i++) {
        g.rotate(tau / 30); g.beginPath(); g.moveTo(0, r * (.61 + (i % 3) * .045));
        g.lineTo(0, r * .89); g.stroke();
      }
      g.restore();
      const pupil = r * (mood === "shock" || mood === "angry" ? .48 : .69);
      ball(cx, cy, pupil, pupil * 1.12, "#18132b");
      g.strokeStyle = "#180f265e"; g.lineWidth = 22; g.stroke(cap);
      ball(cx - r * .26, cy - r * .38, r * .24, r * .25, "#ffffff");
      ball(cx + r * .36, cy + r * .21, r * .11, r * .11, "#f9fff9");
      g.restore();
      g.strokeStyle = dark; g.lineWidth = 3.9; g.stroke(lid);
      g.lineWidth = 6.4; g.stroke(cap);
      if (lash) {
        g.beginPath(); g.moveTo(d * (w - 6), -H * .54); g.lineTo(d * (w + 9), -H * .79); g.stroke();
      }
    } else {
      g.strokeStyle = dark; g.lineWidth = 7; g.beginPath(); g.moveTo(-w, 3);
      g.quadraticCurveTo(0, mood === "laugh" ? -23 : 11, w, 3); g.stroke();
    }
    g.restore();
    g.save();
    g.translate(x + 5 * look[0], y - h - 19 + lift + (f.emphasis ?? 0) + (mood === "think" ? d * 10 : 0));
    g.rotate(tilt * d);
    g.scale(d, 1);
    g.fillStyle = f.brow ?? dark;
    if (human && !young) g.scale(1.04, lash ? .74 : 1.15);
    g.beginPath(); g.moveTo(-w * .81, -3);
    g.quadraticCurveTo(w * .15, -21, w * .92, 3);
    g.quadraticCurveTo(w * .19, -6, -w * .72, 7);
    g.quadraticCurveTo(-w, 8, -w * .81, -3);
    if (senior) { g.strokeStyle = "#31192c"; g.lineWidth = 4.5; g.stroke(); }
    g.fill(); g.restore();
    if (life.muzzle) {
      for (const [dx, dy] of [[49, 57], [67, 62], [57, 71]]) ball(dx * d, dy, 2.6, 2.5, "#35132775");
    }
  }
}

// The upper lip keeps the mouth anchored under the nose. The lower arc
// describes a smile or a frown even as the jaw opens on a vowel.
export function paintMouth(g, { mood = "happy", open = 0, life }) {
  const loud = mood === "laugh" || mood === "shout";
  const happy = ["laugh", "happy", "proud", "soft"].includes(mood);
  const shock = mood === "shock";
  const hurt = ["scared", "angry", "sad", "shout"].includes(mood);
  const grit = mood === "grit";
  const w = shock ? 16 : loud ? 44 : grit ? 39 : happy ? 33 : 30;
  const h = loud ? 32 + open * 14 : shock ? 30 + open * 8 : grit ? 18 :
    open < .085 ? 0 : 6 + 28 * open;
  const y = hurt ? 8 : happy ? -9 : 1;
  const pull = mood === "think" ? 6 : mood === "sly" ? -7 : 0;
  const lips = new Path2D();
  lips.moveTo(-w, y - pull);
  lips.bezierCurveTo(-w * .56, -y * .34 - h * .48, w * .57, -y * .34 - h * .48, w, y + pull);
  if (h) {
    lips.bezierCurveTo(w * .77, y * -.48 + h * 1.25, -w * .77, -y * .48 + h * 1.25, -w, y - pull);
    lips.closePath();
    g.save();
    g.fillStyle = "#381126";
    g.fill(lips);
    g.clip(lips);
    if (grit || loud || (open > .35 && !shock)) {
      g.fillStyle = "#fff2ce";
      g.fillRect(-w, -h, 2 * w, grit ? 3 * h : h * .92 + 2);
      if (grit) {
        g.strokeStyle = "#95515b";
        g.lineWidth = 2.3;
        g.beginPath(); g.moveTo(-w, 4); g.quadraticCurveTo(0, 9, w, 4); g.stroke();
      }
    }
    if (!grit) {
      g.fillStyle = "#de6c69";
      g.beginPath(); g.ellipse(1, h + 2, .7 * w, Math.max(4, .46 * h), 0, 0, tau); g.fill();
    }
    g.restore();
  }
  g.strokeStyle = "#321526";
  g.lineWidth = h ? 3.6 : 5.4;
  g.stroke(lips);
  if (life.young) return;
  const y2 = h + 10;
  g.lineWidth = 4.6;
  g.strokeStyle = "#67203c85";
  g.beginPath(); g.moveTo(-14, y2); g.quadraticCurveTo(0, y2 + 5, 14, y2); g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = "#ffd1a6b2";
  g.beginPath(); g.moveTo(-11, y2 - 4); g.lineTo(4, y2 - 4); g.stroke();
}
