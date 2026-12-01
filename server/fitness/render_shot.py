# Стиль «Фитнес» на Blender: описание ролика (JSON) → кадры PNG + точки мышц для выносок.
# Запуск (делает run_probe.mjs):
#   blender -b <персонаж.blend> --python render_shot.py -- <описание.json> <библиотека.json> <папка> [--check]
# --check — только проверить описание и посчитать камеру/точки, без рендера.
# Файл персонажа не сохраняется: все правки живут только в памяти этого процесса.
#
# Описание v1 (время — в секундах от начала ролика):
#   "moves":  [{"move": "start_plank"}, {"move": "plank", "hold": 6}, {"move": "end_plank"}]
#             движения подряд; переход — своей длины, удержание — на hold секунд
#   "glow":   [{"muscle": "abs", "from": 5.2, "to": 9, "fade": 0.4}]   «to» можно опустить — до конца;
#             яркость «дышит» 0,7–1 (pulse: false — ровно)
#   "camera": [{"at": 0, "view": "full"}, {"at": 5, "view": "side", "move": 1.5}, {"at": 8, "view": "core", "cut": true}]
#             ракурс из библиотеки для позы в этот момент; move — плавный переезд за N секунд, cut — склейка;
#             {"at": 8, "focus": "glutes", "cut": true} — ракурс подбирается сам: где мышца лучше видна
#   "dof":    true — глубина резкости (фон мягко размыт), "fstop" — 2.8; "blur": true — размытие движения
#   "drift":  0.05 — лёгкий наезд внутри каждого плана (доля расстояния до цели), 0 — камера стоит
#   "draft":  true — черновик в 25 % разрешения
#   "duration": секунды (по умолчанию — длина движений); удержание без hold/until тянется до конца ролика
#   удержание: {"move": "plank", "hold": 6} или {"move": "plank", "until": 9.3} — держать до 9,3 с
# Слова-метки («from": "core") сервер заменяет на секунды заранее (server/fitness.js) — сюда приходят только числа.
import bpy, sys, json, os, time, math
from mathutils import Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

BLEND_FRAMES = 4  # кадров плавного перехода между движениями


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def die(errors):
    for e in errors:
        print("[SHOT-ERROR] " + e, flush=True)
    sys.exit(2)


raw = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
check_only = "--check" in raw
raw = [a for a in raw if a != "--check"]
if len(raw) < 3:
    die(["нужно: -- <описание.json> <библиотека.json> <папка> [--check]"])
shot_path, lib_path, out_dir = raw[:3]
with open(shot_path, encoding="utf-8") as fh:
    shot = json.load(fh)
with open(lib_path, encoding="utf-8") as fh:
    lib = json.load(fh)
os.makedirs(out_dir, exist_ok=True)

sc = bpy.context.scene
fps = int(lib.get("fps", 30))
fr = lambda s: 1 + int(round(float(s) * fps))   # секунды → номер кадра (кадры с 1)

for o in list(bpy.context.view_layer.objects):   # в режиме редактирования скелет не двигает тело
    if o.mode != 'OBJECT':
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='OBJECT')
ch = lib["character"]
arm, body = bpy.data.objects.get(ch["armature"]), bpy.data.objects.get(ch["body"])
if not arm or not body:
    die(["в файле персонажа нет скелета «%s» или тела «%s»" % (ch["armature"], ch["body"])])

errors = []
# ---------- движения: проверка поз и раскладка по времени ----------
pose = lib.get("startPose", "stand")
timeline = []   # (кадр начала, кадр конца, имя, поза_до, поза_после)
cursor = 1
for i, m in enumerate(shot.get("moves") or []):
    name = m.get("move")
    spec = lib["moves"].get(name)
    act = bpy.data.actions.get(name or "")
    if not spec or not act:
        errors.append("движение «%s»: нет в библиотеке; есть %s" % (name, ", ".join(lib["moves"])))
        continue
    length = int(act.frame_range[1] - act.frame_range[0])
    if spec["kind"] == "transition":
        if spec["from"] != pose:
            errors.append("движение «%s» начинается из позы «%s», а персонаж сейчас в «%s»" % (name, spec["from"], pose))
        frames, after = length, spec["to"]
    else:
        if spec["pose"] != pose:
            errors.append("удержание «%s» — в позе «%s», а персонаж сейчас в «%s»" % (name, spec["pose"], pose))
        start_guess = cursor if i == 0 else cursor - BLEND_FRAMES
        rest = [x for x in (shot.get("moves") or [])[i + 1:]]
        if m.get("hold"):
            frames = int(round(float(m["hold"]) * fps))
        elif m.get("until") is not None:            # держать до этого времени (сервер подставляет время слова)
            frames = fr(m["until"]) - start_guess
            if frames < fps // 2:
                errors.append("удержание «%s»: until (%.1f с) раньше, чем персонаж успевает встать в позу" % (name, float(m["until"])))
        elif shot.get("duration"):                  # без hold/until — до конца ролика минус переходы после него
            after_len = sum(int(bpy.data.actions[x["move"]].frame_range[1] - bpy.data.actions[x["move"]].frame_range[0])
                            for x in rest if lib["moves"].get(x.get("move"), {}).get("kind") == "transition" and bpy.data.actions.get(x.get("move", "")))
            frames = fr(shot["duration"]) - start_guess - after_len
            if frames < fps // 2:
                errors.append("удержание «%s»: ролик слишком короткий для переходов после него" % name)
        else:
            errors.append("удержание «%s»: укажите hold (секунды) или until (до какого слова)" % name)
            frames = fps
        frames, after = max(1, frames), pose
    start = cursor if i == 0 else cursor - BLEND_FRAMES
    timeline.append((start, start + frames, name, pose, after, act, length))
    cursor = start + frames
    pose = after
if not timeline and not errors:
    errors.append("нет ни одного движения (moves)")
# ролик не короче движений: персонаж не обрывается посреди перехода (сервер удлинит видео до timeline.json)
end_frame = max(fr(shot["duration"]), cursor) if shot.get("duration") else (cursor if timeline else 1)


def poses_at(f):
    for (a, b, _n, p0, p1, _act, _l) in timeline:
        if a <= f < b:
            return {p0, p1}
    return {timeline[-1][4]} if timeline else {lib.get("startPose", "stand")}


# ---------- ракурсы ----------
views = {}
for p, names in lib.get("views", {}).items():
    for v in names:
        cam = bpy.data.objects.get("view_%s_%s" % (p, v))
        if cam is None or cam.type != 'CAMERA':
            errors.append("в файле персонажа нет камеры view_%s_%s" % (p, v))
        else:
            views[(p, v)] = cam
cams = sorted(shot.get("camera") or [{"at": 0, "view": lib["views"][lib.get("startPose", "stand")][0]}], key=lambda c: c.get("at", 0))
if cams and float(cams[0].get("at", 0)) > 0:
    errors.append("первый ракурс камеры должен быть с at: 0")
resolved = []   # (кадр, камера ракурса или None — подобрать по мышце, запись)
for c in cams:
    f = fr(c.get("at", 0))
    if c.get("focus") and not c.get("view"):
        # «focus»: ракурс подберётся после раскладки движений — тот, где мышца лучше видна
        if c["focus"] not in lib["muscles"] or ("mask_" + c["focus"]) not in body.data.attributes:
            errors.append("камера: мышцы «%s» для focus нет в атласе" % c["focus"])
        resolved.append((f, None, c))
        continue
    cand = [views[(p, c.get("view"))] for p in poses_at(f) if (p, c.get("view")) in views]
    if not cand:
        errors.append("ракурс «%s» на %.1f с: для позы %s есть только %s" % (
            c.get("view"), float(c.get("at", 0)), "/".join(sorted(poses_at(f))),
            ", ".join(sorted({v for (p, v) in views if p in poses_at(f)}))))
        continue
    resolved.append((f, cand[0], c))

# ---------- подсветка ----------
for g in shot.get("glow") or []:
    m = g.get("muscle", "")
    if m not in lib["muscles"] or ("mask_" + m) not in body.data.attributes:
        errors.append("мышца «%s»: нет в атласе; есть %s" % (m, ", ".join(lib["muscles"])))
    if g.get("to") is not None and float(g["to"]) <= float(g.get("from", 0)):
        errors.append("мышца «%s»: to раньше from" % m)
if errors:
    die(errors)

# ---------- раскладка движений по NLA: каждое на своей дорожке, новые сверху ----------
ad = arm.animation_data or arm.animation_data_create()
ad.action = None
for tr in ad.nla_tracks:
    tr.mute = True
for i, (a, b, name, _p0, _p1, act, length) in enumerate(timeline):
    tr = ad.nla_tracks.new()
    tr.name = "shot_%d_%s" % (i, name)
    st = tr.strips.new(name, a, act)
    if lib["moves"][name]["kind"] == "hold":
        st.repeat = max(0.05, (b - a) / length)
    st.extrapolation = 'HOLD' if i == 0 else 'HOLD_FORWARD'
    if i > 0:
        st.blend_in = BLEND_FRAMES

sc.frame_start, sc.frame_end = 1, end_frame
sc.render.fps, sc.render.fps_base = fps, 1

# ---------- подсветка: ключи на свойствах glow_<мышца> ----------
if body.animation_data:
    body.animation_data_clear()
for k in list(body.keys()):
    if k.startswith("glow_"):
        body[k] = 0.0
for g in shot.get("glow") or []:
    m = g["muscle"]
    if "glow_" + m not in body.keys():
        body["glow_" + m] = 0.0
    fade = max(1, int(round(float(g.get("fade", 0.4)) * fps)))
    on, lvl = fr(g.get("from", 0)), float(g.get("level", 1.0))
    off = fr(g["to"]) if g.get("to") is not None else end_frame + 1
    keys = [(on, 0.0), (on + fade, lvl)]
    if g.get("pulse", True):
        # «дыхание»: после вспышки яркость плавно ходит 0,7–1 с периодом 1,4 с — подсветка живая, а не ровная
        step = max(2, fps // 6)
        f = on + fade + step
        while f < off - fade:
            ph = (f - on - fade) / (1.4 * fps)
            keys.append((f, lvl * (0.85 + 0.15 * math.cos(2 * math.pi * ph))))
            f += step
    if g.get("to") is not None:
        keys += [(max(on + fade, off - fade), lvl * (0.85 + 0.15 * math.cos(2 * math.pi * (off - fade - on - fade) / (1.4 * fps))) if g.get("pulse", True) else lvl), (off, 0.0)]
    for f, v in keys:
        body["glow_" + m] = v
        body.keyframe_insert(data_path='["glow_%s"]' % m, frame=f)
    body["glow_" + m] = 0.0

# ---------- камера: «focus» — ракурс, где мышца лучше видна в этот момент ----------
masks_cache = {}


def muscle_sides(m, f):
    """Центр и нормаль левой/правой части мышцы на кадре f (мир)."""
    if m not in masks_cache:
        vals = [0.0] * len(body.data.vertices)
        body.data.attributes["mask_" + m].data.foreach_get("value", vals)
        idx = [i for i, v in enumerate(vals) if v > 0.6]
        sides = [[i for i in idx if body.data.vertices[i].co.x > 0.02], [i for i in idx if body.data.vertices[i].co.x < -0.02]]
        masks_cache[m] = [s for s in sides if len(s) >= 3] or [idx]
    sc.frame_set(f)
    ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    em = ev.to_mesh(); mw = ev.matrix_world; out = []
    for idx in masks_cache[m]:
        p = sum((em.vertices[i].co for i in idx), Vector()) / len(idx)
        n = sum((em.vertices[i].normal for i in idx), Vector())
        out.append((mw @ p, (mw.to_3x3() @ n).normalized()))
    ev.to_mesh_clear()
    return out


if any(cam is None for (_f, cam, _c) in resolved):
    cut_mods = [md for md in body.modifiers if md.type != 'ARMATURE' and md.show_viewport]
    for md in cut_mods:
        md.show_viewport = False
    for i, (f, cam, c) in enumerate(resolved):
        if cam is not None:
            continue
        pts = muscle_sides(c["focus"], f + int(fps * 0.5))   # мышца — через полсекунды после склейки
        prev_cam = resolved[i - 1][1] if i > 0 else None    # тот же ракурс подряд — склейки не видно: штраф
        best, score = None, -9
        for p in poses_at(f):
            for (vp, vn), vcam in views.items():
                if vp != p:
                    continue
                cpos = vcam.evaluated_get(bpy.context.evaluated_depsgraph_get()).matrix_world.to_translation()
                s = max(n.dot((cpos - q).normalized()) - 0.04 * (cpos - q).length for q, n in pts) - (0.5 if vcam == prev_cam else 0)
                if s > score:
                    best, score = vcam, s
        resolved[i] = (f, best, c)
        print("[SHOT] focus %s на %.1f с → %s" % (c["focus"], (f - 1) / fps, best.name), flush=True)
    for md in cut_mods:
        md.show_viewport = True

# ---------- камера: запекаем положение на каждый кадр ----------
dg = bpy.context.evaluated_depsgraph_get()
dg.update()
vmat = {}
for (_f, cam, _c) in resolved:
    ev = cam.evaluated_get(dg)
    mw = ev.matrix_world.copy()
    tgt = next((k.target for k in cam.constraints if k.type == 'TRACK_TO' and k.target), None)
    dist = (mw.to_translation() - tgt.matrix_world.to_translation()).length if tgt else 3.0
    vmat[cam.name] = (mw.to_translation(), mw.to_quaternion(), cam.data.lens, dist)

shot_cam = bpy.data.objects.new("shot_cam", bpy.data.cameras.new("shot_cam"))
sc.collection.objects.link(shot_cam)
shot_cam.rotation_mode = 'QUATERNION'
shot_cam.data.clip_start = 0.05
sc.camera = shot_cam
drift = float(shot.get("drift", 0.05))


def cam_at(f):
    idx = max(i for i, (s, _c, _d) in enumerate(resolved) if s <= f) if f >= resolved[0][0] else 0
    s, cam, d = resolved[idx]
    loc, rot, lens, dist = vmat[cam.name]
    nxt = resolved[idx + 1][0] if idx + 1 < len(resolved) else end_frame
    if idx > 0 and not d.get("cut"):
        pl, pr, plens, pdist = vmat[resolved[idx - 1][1].name]
        mv = max(1, int(round(float(d.get("move", 1.5)) * fps)))
        t = smooth((f - s) / mv)
        loc, rot, lens, dist = pl.lerp(loc, t), pr.slerp(rot, t), plens + (lens - plens) * t, pdist + (dist - pdist) * t
    # лёгкий наезд внутри плана — кадр не стоит мёртво
    fwd = rot @ Vector((0, 0, -1))
    push = drift * dist * smooth((f - s) / max(1, nxt - s))
    return loc + fwd * push, rot, lens, dist - push


# глубина резкости: фокус на цели ракурса, фон мягко размыт; размытие движения — по желанию описания
dof = bool(shot.get("dof"))
shot_cam.data.dof.use_dof = dof
if dof:
    shot_cam.data.dof.aperture_fstop = float(shot.get("fstop", 2.8))
sc.render.use_motion_blur = bool(shot.get("blur"))
prev = None
for f in range(1, end_frame + 1):
    loc, rot, lens, focus = cam_at(f)
    if prev is not None and prev.dot(rot) < 0:
        rot = Quaternion((-rot.w, -rot.x, -rot.y, -rot.z))
    prev = rot
    shot_cam.location, shot_cam.rotation_quaternion, shot_cam.data.lens = loc, rot, lens
    shot_cam.keyframe_insert("location", frame=f)
    shot_cam.keyframe_insert("rotation_quaternion", frame=f)
    shot_cam.data.keyframe_insert("lens", frame=f)
    if dof:
        shot_cam.data.dof.focus_distance = focus
        shot_cam.data.dof.keyframe_insert("focus_distance", frame=f)

# ---------- рамка: вся голова в кадре ----------
# Ракурсы смотрят в неподвижную точку: в планке сбоку и на крупном плане голова уходила за левый край, при подъёме —
# за верх. Голова — шар (центр между основанием и макушкой, радиус 0,13 м): ни одна его точка не должна быть выше
# safeTop (доля кадра сверху — под заголовком) и ближе safeSide к боковому краю. Иначе камера на этих кадрах
# плавно отъезжает назад вдоль взгляда ровно настолько, насколько нужно.
SAFE_TOP = float(shot.get("safeTop", 0.2))
SAFE_X = float(shot.get("safeSide", 0.08))   # с запасом на наезды пульта
HEAD_R = 0.13
EXTREMES = ["mixamorig:LeftToe_End", "mixamorig:RightToe_End", "mixamorig:LeftHandMiddle4", "mixamorig:RightHandMiddle4"]
hb, ht = arm.pose.bones.get("mixamorig:Head"), arm.pose.bones.get("mixamorig:HeadTop_End")
need = [0.0] * (end_frame + 2)
if hb is not None:
    W_, H_ = sc.render.resolution_x, sc.render.resolution_y
    for f in range(1, end_frame + 1):
        sc.frame_set(f)
        top = ht.head if ht else hb.tail
        hc = arm.matrix_world @ ((hb.head + top) / 2)
        pc = shot_cam.matrix_world.inverted() @ hc          # в осях камеры: смотрит вдоль -Z, верх кадра — +Y
        if pc.z >= -0.05:
            continue
        # доля кадра на единицу (координата / глубина): по большей стороне — объектив / ширина матрицы
        cd = shot_cam.data
        kbig = cd.lens / cd.sensor_width
        ky, kx = (kbig, kbig * H_ / W_) if H_ >= W_ else (kbig * W_ / H_, kbig)
        depth = -pc.z
        # отъезд назад на Δ: смещение от центра = c·k / (глубина + Δ) ≤ предел → Δ = c·k / предел − глубина
        d = max(0.0, (pc.y + HEAD_R) * ky / (0.5 - SAFE_TOP) - depth,
                (abs(pc.x) + HEAD_R) * kx / (0.5 - SAFE_X) - depth)
        # кисти и ступни — тоже в кадре по бокам (отступ меньше: обрезанные пальцы не так режут глаз, как голова)
        for bn in EXTREMES:
            pb = arm.pose.bones.get(bn)
            if pb is None:
                continue
            q = shot_cam.matrix_world.inverted() @ (arm.matrix_world @ pb.head)
            if q.z < -0.05:
                d = max(d, (abs(q.x) + 0.06) * kx / (0.5 - 0.02) + q.z)
        if d > 0:
            need[f] = d + 0.03
    if any(need):
        # плавно: внутри плана (до склейки) — максимум по соседним ±12 кадрам, затем сглаживание
        bounds = sorted({1} | {f for (f, _cam, c) in resolved if c.get("cut")} | {end_frame + 1})
        smoothn = need[:]
        for a, b in zip(bounds, bounds[1:]):
            mx = [max(need[max(a, f - 12):min(b, f + 13)]) for f in range(a, b)]
            for i, f in enumerate(range(a, b)):
                w = mx[max(0, i - 12):i + 13]
                smoothn[f] = sum(w) / len(w)
        moved = 0
        for f in range(1, end_frame + 1):
            if smoothn[f] <= 0.001:
                continue
            sc.frame_set(f)
            back = shot_cam.matrix_world.to_quaternion() @ Vector((0, 0, 1))
            shot_cam.location = shot_cam.matrix_world.to_translation() + back * smoothn[f]
            shot_cam.keyframe_insert("location", frame=f)
            if dof:
                shot_cam.data.dof.focus_distance += smoothn[f]
                shot_cam.data.dof.keyframe_insert("focus_distance", frame=f)
            moved += 1
        print("[SHOT] рамка: на %d кадрах камера отъехала (до %.2f м), чтобы голова была в кадре" % (moved, max(smoothn)), flush=True)

# склейки и переезды камеры — для звуков и наездов на пульте
cuts_out = [{"at": round((f - 1) / fps, 3), "cut": bool(c.get("cut")), "view": cam.name} for (f, cam, c) in resolved[1:]]

r = sc.render
r.resolution_x, r.resolution_y = shot.get("resolution", [1080, 1920])
r.resolution_percentage = 25 if shot.get("draft") else int(shot.get("scale", 100))

# ---------- точки мышц на экране (для выносок на пульте) ----------
want = sorted({g["muscle"] for g in shot.get("glow") or []} | set(shot.get("labels") or []))
mesh = body.data
groups = {}
for m in want:
    vals = [0.0] * len(mesh.vertices)
    mesh.attributes["mask_" + m].data.foreach_get("value", vals)
    idx = [i for i, v in enumerate(vals) if v > 0.6]
    sides = {"L": [i for i in idx if mesh.vertices[i].co.x > 0.02], "R": [i for i in idx if mesh.vertices[i].co.x < -0.02]}
    groups[m] = {k: v for k, v in sides.items() if len(v) >= 3} or {"C": idx}
anchors = {m: {s: [] for s in groups[m]} for m in want}
# модификаторы, убирающие вершины (Mask и т.п.), сбили бы номера вершин — на время расчёта их выключаем во вьюпорте
hidden = [md for md in body.modifiers if md.type != 'ARMATURE' and md.show_viewport]
for md in hidden:
    md.show_viewport = False
t0 = time.time()
for f in range(1, end_frame + 1):
    sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg)
    em = ev.to_mesh()
    mw = ev.matrix_world
    cpos = shot_cam.matrix_world.to_translation()
    for m in want:
        for s, idx in groups[m].items():
            p = Vector(); n = Vector()
            for i in idx:
                p += em.vertices[i].co; n += em.vertices[i].normal
            p = mw @ (p / len(idx)); n = (mw.to_3x3() @ n).normalized()
            v = world_to_camera_view(sc, shot_cam, p)
            facing = n.dot((cpos - p).normalized())
            anchors[m][s].append([round(v.x, 4), round(1 - v.y, 4), round(facing, 2)])
    ev.to_mesh_clear()
for md in hidden:
    md.show_viewport = True
with open(os.path.join(out_dir, "anchors.json"), "w", encoding="utf-8") as fh:
    json.dump({"fps": fps, "frames": end_frame, "width": r.resolution_x, "height": r.resolution_y,
               "note": "x,y — доля кадра от левого верхнего угла; третье — куда смотрит мышца (>0 — к камере)",
               "muscles": anchors}, fh, ensure_ascii=False)
print("[SHOT] точки мышц: %d кадров за %.1f с" % (end_frame, time.time() - t0), flush=True)

timeline_out = [{"move": n, "from": round((a - 1) / fps, 2), "to": round((b - 1) / fps, 2)} for (a, b, n, *_x) in timeline]
with open(os.path.join(out_dir, "timeline.json"), "w", encoding="utf-8") as fh:
    json.dump({"duration": round((end_frame - 1) / fps, 2), "moves": timeline_out, "cuts": cuts_out}, fh, ensure_ascii=False, indent=1)
if check_only:
    print("[SHOT] проверка пройдена: %d кадров, %s" % (end_frame, json.dumps(timeline_out, ensure_ascii=False)), flush=True)
    sys.exit(0)

# ---------- рендер ----------
r.image_settings.media_type = 'IMAGE'
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'
r.filepath = os.path.join(out_dir, "frames", "frame_")
r.use_file_extension = True
times, state = [], {"t": None}
bpy.app.handlers.render_pre.append(lambda *_a: state.__setitem__("t", time.time()))
bpy.app.handlers.render_post.append(lambda *_a: (times.append(time.time() - state["t"]),
                                                 print("[SHOT] кадр %d/%d %.2f с" % (len(times), end_frame, times[-1]), flush=True)))
t0 = time.time()
print("[SHOT] старт: %d кадров, %d×%d (%d %%)" % (end_frame, r.resolution_x, r.resolution_y, r.resolution_percentage), flush=True)
bpy.ops.render.render(animation=True)
stats = {"frames": end_frame, "fps": fps, "total_sec": round(time.time() - t0, 1),
         "first_frame_sec": round(times[0], 2) if times else None,
         "avg_sec": round(sum(times[1:]) / max(1, len(times) - 1), 3) if len(times) > 1 else None}
with open(os.path.join(out_dir, "stats.json"), "w", encoding="utf-8") as fh:
    json.dump(stats, fh, ensure_ascii=False, indent=1)
print("[SHOT] готово " + json.dumps(stats, ensure_ascii=False), flush=True)
