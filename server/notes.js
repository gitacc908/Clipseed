// Замечания по готовому видео (после рендера) для ИИ: пустые кадры, текст поверх персонажей, застывшие куски.
import { spawn } from "child_process";
import { mmss } from "./util.js";
import { ROOT, PYTHON } from "./config.js";
import { throwIfStopped } from "./operation.js";

// ───────────────────────── ПРОВЕРКА ПУСТЫХ КАДРОВ ─────────────────────────

export function frameCheck(video, job = {}) {
  return new Promise((resolve, reject) => {
    throwIfStopped(job);
    const child = spawn(PYTHON, ["scripts/frame_check.py", video, "1"], { cwd: ROOT, windowsHide: true });
    (job.children ??= new Set()).add(child);
    let outS = "", err = "";
    child.stdout.on("data", (d) => (outS += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) => {
      job.children.delete(child);
      try { throwIfStopped(job); } catch (e) { return reject(e); }
      if (code !== 0) return reject(new Error(err.slice(-300) || "frame_check: код " + code));
      try { resolve(JSON.parse(outS.trim().split("\n").pop())); } catch (e) { reject(e); }
    });
  });
}
/** Соседние секунды → отрезки; короткие (переходы между сценами) не считаем. */
export function emptyNotes(fc) {
  const cov = new Map(fc.frames.map((f) => [f.t, f.coverage]));
  const runs = [];
  for (const t of fc.empty) {
    const last = runs[runs.length - 1];
    if (last && t - last.b <= 1.01) last.b = t;
    else runs.push({ a: t, b: t });
  }
  const long = runs.filter((r) => r.b - r.a >= 1 && r.a > 1);
  if (!long.length) return [];
  const list = long.map((r) => {
    const vals = fc.frames.filter((f) => f.t >= r.a && f.t <= r.b).map((f) => cov.get(f.t));
    const avg = Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 100);
    return `${mmss(r.a)}–${mmss(r.b + 1)} (~${avg}% кадра)`;
  });
  return [`Пустые кадры: ${list.join(", ")} — предметы занимают слишком мало места, вокруг голая бумага. Сделай главный предмет крупнее (треть–половина высоты кадра), собери рядом 2–3 предмета в композицию или подложи второй план (документ, карту, газету, фото).`];
}

// ───────────────────────── ТЕКСТ РЯДОМ С ПЕРСОНАЖАМИ ─────────────────────────
// Надпись/число наезжали на персонажа — студия их сдвинула и уменьшила (кадр шлёт «[TEXTFIT] время|процент|текст»).
export function textfitNotes(job) {
  if (!job.textfit?.size) return [];
  const list = [...job.textfit.values()].sort((a, b) => a.t - b.t).slice(0, 6).map((r) => `${mmss(r.t)} «${r.text}» (до ${r.k}%)`);
  return [`Текст пришлось уменьшить, чтобы он не наезжал на персонажей: ${list.join(", ")}. Поставь его туда, где персонажей нет за всё время кадра (герой идёт слева направо — текст слева сверху после того, как он ушёл, или над ним, если он стоит), либо вынеси текст во второй кадр на белый лист.`];
}

// Надпись легла на другую надпись, и студия не смогла её отодвинуть (кадр шлёт «[OVERLAP] время|надпись|на какую»).
export function overlapNotes(job) {
  if (!job.overlap?.size) return [];
  const list = [...job.overlap.values()].sort((a, b) => a.t - b.t).slice(0, 6).map((r) => `${mmss(r.t)} «${r.a}» на «${r.b}»`);
  return [`Надписи легли друг на друга: ${list.join(", ")}. Разведи их: каждой надписи — своё место (разные трети кадра), подписи предметов в ряд — короче (одно слово) или предметы дальше друг от друга; вторую надпись убери до появления первой (until) или вынеси в следующий кадр.`];
}

// Надпись срезана краем кадра (кадр шлёт «[OFFFRAME] время|надпись»): «12 000 YEARS AGO» → «2 000».
export function offframeNotes(job) {
  if (!job.offframe?.size) return [];
  const list = [...job.offframe.values()].sort((a, b) => a.t - b.t).slice(0, 6).map((r) => `${mmss(r.t)} «${r.text}»`);
  return [`Надписи срезаны краем кадра или появились под субтитрами — зритель видит обрывок: ${list.join(", ")}. Сдвинь их к центру (x между W * 0.1 и W * 0.9, y выше H * 0.8; внутри CamPath — туда, где они на экране при этом ключе камеры), уменьши шрифт или раздели длинную надпись на две строки.`];
}

// ───────────────────────── ПЕРЕГРУЖЕННЫЕ КАДРЫ («Тактика») ─────────────────────────
// Кадр шлёт «[CLUTTER] время|ключ выноски|закрытые ключи^…», когда плашка, цитата или рамка портрета легла на подпись,
// войско или другую выноску (useView().mark в src/kit/tactical/base.tsx). Ключ — «вид:текст:время» (у войска —
// «un:подпись:время:x»). Разбор убрали 2026-10-15 вместе с «Тактикой», при возврате стиля забыли — вернули 2026-10-31.
export function noteClutter(job, line) {
  const m = line.replace(/\[[0-9;]*m/g, "").match(/\[CLUTTER\] ([\d.]+)\|([^|]+)\|(\S.*?)\s*$/);
  if (!m) return;
  const t = Number(m[1]);
  const c = (job.clutter ??= new Map());
  const rec = c.get(m[2]) ?? { t, hits: new Set() };
  rec.t = Math.min(rec.t, t);
  for (const h of m[3].split("^")) rec.hits.add(h);
  c.set(m[2], rec);
}
const CLUTTER_KIND = { sp: "плашка", qn: "цитата", pf: "рамка с портретом", ct: "подпись", cl: "подпись", cd: "точка города", pl: "подпись", tl: "подпись", un: "войско" };
const clutterName = (k) => {
  const p = k.split(":");
  return { kind: CLUTTER_KIND[p[0]] ?? "элемент", text: p[0] === "un" ? p[1] : p.slice(1, -1).join(":") };
};
export function clutterNotes(job) {
  if (!job.clutter?.size) return [];
  const list = [...job.clutter.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, 6).map(([k, r]) => {
    const me = clutterName(k);
    const hidden = [...new Set([...r.hits].map((h) => { const o = clutterName(h); return o.kind === "точка города" ? null : `${o.kind === me.kind ? "" : o.kind + " "}«${o.text}»`; }).filter(Boolean))];
    return hidden.length ? `${mmss(r.t)} ${me.kind} «${me.text}» закрывает ${hidden.slice(0, 4).join(", ")}` : null;
  }).filter(Boolean);
  if (!list.length) return [];
  return [`Перегруженные кадры: ${list.join("; ")}. Выноска легла на подпись или войска — поставь её на свободное место рядом (не на подпись места), разнеси плашки по времени (в крупном плане — одна плашка в кадре, следующая после until предыдущей), отъедь камерой или убери лишнее на это время (until).`];
}

// Подпись карты «Тактики» не видна: у края кадра или над субтитрами кит её гасит (кадр шлёт «[MAPHIDE] время|надпись»).
export function mapHideNotes(job) {
  if (!job.maphide?.size) return [];
  const list = [...job.maphide.values()].sort((a, b) => a.t - b.t).slice(0, 6).map((r) => `${mmss(r.t)} «${r.text}»`);
  return [`Подписи карты не видны — место у края кадра или в нижней пятой части (там субтитры), студия их погасила: ${list.join(", ")}. Наведи камеру (map.fit / map.focus) так, чтобы место было в кадре и выше субтитров, или у города поставь подпись на другую сторону (side).`];
}

// ───────────────────────── ПУСТЫЕ КАДРЫ КАРТЫ («Тактика») ─────────────────────────
// Раз в полсекунды кадр карты, где меньше двух живых элементов (подписи, войска, стрелки, зоны, выноски), шлёт
// «[SPARSE] время|имена^…» (LiveProbe в src/kit/core/stage.tsx). Куски подряд дольше 5 с — замечание ИИ.
// Ролик MacArthur (2026-10-31): 15 мест по 5–10 с «карта и одно название», пока голос говорит о важном.
const SPARSE = { STEP: 0.5, MIN: 5 };
export function noteSparse(job, line) {
  const m = line.replace(/\[[0-9;]*m/g, "").match(/\[SPARSE\] ([\d.]+)\|(.*?)\s*$/);
  if (m) (job.sparse ??= new Map()).set(Number(m[1]), m[2] ? m[2].split("^") : []);
}
export function sparseNotes(job) {
  if (!job.sparse?.size) return [];
  const ts = [...job.sparse.keys()].sort((a, b) => a - b);
  const runs = [];
  for (const t of ts) {
    const last = runs[runs.length - 1];
    if (last && t - last.b <= SPARSE.STEP * 1.5) last.b = t;
    else runs.push({ a: t, b: t });
  }
  const long = runs.filter((r) => r.b - r.a + SPARSE.STEP >= SPARSE.MIN);
  if (!long.length) return [];
  const list = long.sort((x, y) => y.b - y.a - (x.b - x.a)).slice(0, 6).sort((x, y) => x.a - y.a).map((r) => {
    const names = new Map();
    for (const t of ts) if (t >= r.a && t <= r.b) for (const n of job.sparse.get(t)) names.set(n, (names.get(n) ?? 0) + 1);
    const top = [...names.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([n]) => n);
    return `${mmss(r.a)}–${mmss(r.b + SPARSE.STEP)} (${top.length ? `в кадре только ${top.join(", ")}` : "одна карта"})`;
  });
  return [`Пустые кадры карты: ${list.join("; ")} — карта и одно название дольше 5 с, зритель скучает. Покажи на слове то, о чём говорит голос: войска (Unit / Front / Swarm), стрелку манёвра (BattleArrow), город, зону, плашку с цифрой (StatPlaque), портрет (PortraitFrame) — в кадре карты всегда хотя бы два живых элемента; или разрежь кусок наездом камеры на место действия.`];
}

// ───────────────────────── МЕЛЬКАНИЕ (ниша «Герой») ─────────────────────────
// Cut короче 3 с шлёт «[CUTSHORT] from|to», картинка или плашка меньше чем за 1.5 с до склейки — «[LATE] at|осталось|имя»
// (src/flat/sets.tsx, core.tsx). Ролик «never got tired» (2026-11-02): куски по 1.2–2 с, плашки за полсекунды до склейки.
export function noteCut(job, line) {
  const s = line.replace(/\[[0-9;]*m/g, "");
  const c = s.match(/\[CUTSHORT\] ([\d.]+)\|([\d.]+)/);
  if (c) (job.cutShort ??= new Map()).set(c[1], Number(c[2]) - Number(c[1]));
  const l = s.match(/\[LATE\] ([\d.]+)\|([\d.]+)\|(.*?)\s*$/);
  if (l) (job.late ??= new Map()).set(l[3] + "@" + l[1], { t: Number(l[1]), left: Number(l[2]), name: l[3] });
}
export function cutNotes(job) {
  const notes = [];
  if (job.cutShort?.size) {
    const list = [...job.cutShort].sort((a, b) => a[0] - b[0]).map(([from, d]) => `${mmss(Number(from))} (${d.toFixed(1)} с)`);
    notes.push(`Куски короче 3 с: ${list.join(", ")} — картинка мелькает, зритель не успевает её рассмотреть. Каждый <Cut> — не меньше 3 с (лучше 3–6): соедини короткий кусок с соседним или передвинь склейку на слово позже.`);
  }
  if (job.late?.size) {
    const list = [...job.late.values()].sort((a, b) => a.t - b.t).slice(0, 8).map((x) => `${x.name} в ${mmss(x.t)} (до склейки ${x.left.toFixed(1)} с)`);
    notes.push(`Появились под самый конец куска: ${list.join("; ")} — их не успевают увидеть. Деталь должна быть в кадре хотя бы 1.5–3 с: ставь её на слово раньше или продли кусок.`);
  }
  return notes;
}

// ───────────────────────── ЗАСТЫВШИЕ КУСКИ ─────────────────────────
// motion — доля картинки, поменявшейся за полсекунды (наезд/панорама камеры вычтены, субтитры не считаются).
// Ниже ACTIVE — в кадре ничего не происходит (только моргание и рот).
const STILL = { ACTIVE: 0.015 };
export function stillNotes(fc, theme, niche = "", intendedHolds = [], onStill) {
  const m = fc.motion ?? [];
  if (m.length < 8) return [];
  const fast = theme === "stickman";
  const notes = [];
  // застывшие куски: подряд нет заметного движения
  // «Хроника»: фото с медленным наездом 5–6 с — нормальный документальный план; «Мистика» — медленный жанр, план до 9 с и растворения
  const minStill = fast ? 3 : theme === "stock" ? (niche === "mystic" ? 14 : niche === "fun" ? 3 : niche === "razbor" ? 6 : 8) : ["lesson", "anime"].includes(theme) ? 8 : 5; // урок: карточка держится, пока диктор её объясняет
  const still = [];
  let a = -1;
  m.forEach(([t, v], k) => {
    const quiet = v < STILL.ACTIVE && !intendedHolds.some(({start,end}) => start <= t && t < end);
    if (quiet && a < 0) a = k;
    if ((!quiet || k === m.length - 1) && a >= 0) {
      const b = quiet ? k : k - 1;
      const from = m[a][0], to = m[b][0] + 0.5;
      if (to - from >= minStill) still.push([from, to]);
      a = -1;
    }
  });
  if (still.length) {
    const list = still.sort((x, y) => y[1] - y[0] - (x[1] - x[0])).slice(0, 6).sort((x, y) => x[0] - y[0]);
    onStill?.(list);
    notes.push(`Застывшие куски: ${list.map(([x, y]) => `${mmss(x)}–${mmss(y)} (${(y - x).toFixed(1)} с)`).join(", ")} — в кадре ничего не происходит, зритель тут уходит. ` +
      (fast
        ? "Дай действие на слове (смена позы/эмоции, шаг, предмет выпрыгивает или зачёркивается, эффект) или разрежь кусок на 2 кадра с другим планом."
        : "Добавь движение на слове (появление, выделение, стрелка, наезд камеры) или раздели сцену."));
  }
  return notes;
}
