# Атлас мышц: считает мягкие маски mask_<мышца> на теле по костям Mixamo (поза покоя)
# и пересобирает группу узлов MuscleLayers (цвета — из library.json).
# Запуск в открытом Blender (MCP) или: blender -b персонаж.blend --python muscle_atlas.py -- library.json --save
# Мышца описывается числами, рисовать ничего не нужно. Персонаж — любой со скелетом Mixamo.
#
# Конечность — сектор вокруг кости: t — доля длины кости (0 — сустав в начале), угол вокруг кости:
#   0 — перед, 90 — наружная сторона, 180 — зад, -90 — внутренняя; r — расстояние от оси кости.
# Туловище — пояс по высоте z × куда смотрит поверхность (0 — вперёд, 90 — вбок, 180 — назад) × ширина |x|.
import bpy, bmesh, math, json, sys, os
from mathutils import Vector


def ss(e0, e1, x):
    if e1 == e0:
        return 1.0 if x >= e0 else 0.0
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def band(x, lo, hi, s0, s1=None):
    s1 = s0 if s1 is None else s1
    return ss(lo - s0, lo, x) * (1 - ss(hi, hi + s1, x))


def aband(th, lo, hi, s):
    if hi - lo >= 360:
        return 1.0
    mid, half = (lo + hi) / 2, (hi - lo) / 2
    d = abs((th - mid + 180) % 360 - 180)
    return 1 - ss(half, half + s, d)


def limb(B, bone, t, a, r, lateral="up", ts=(0.05, 0.1), asoft=12, rsoft=0.015):
    """Сектор вокруг кости bone (левой и правой разом)."""
    parts = []
    for side, sign in (("Left", 1), ("Right", -1)):
        bb = B["mixamorig:" + side + bone]
        h = bb.head_local.copy(); u = bb.tail_local - h; L = u.length; u.normalize()
        ref = Vector((0, 0, 1)) if lateral == "up" else Vector((sign, 0, 0))
        s = (ref - u * ref.dot(u)).normalized()
        f = Vector((0, -1, 0)); f = (f - u * f.dot(u) - s * f.dot(s)).normalized()
        parts.append((h, u, L, s, f))

    def m(p, n):
        best = 0.0
        for h, u, L, s, f in parts:
            d = p - h; tt = d.dot(u) / L; rv = d - u * d.dot(u)
            th = math.degrees(math.atan2(rv.dot(s), rv.dot(f)))
            v = band(tt, t[0], t[1], ts[0], ts[1]) * aband(th, a[0], a[1], asoft) * (1 - ss(r, r + rsoft, rv.length))
            best = max(best, v)
        return best
    return m


def torso(z, face, x=(None, None), zs=(0.03, 0.03), fsoft=12, xs=0.015, up=None, rmax=0.2):
    """Пояс туловища. face — куда смотрит поверхность (градусы), up — (мин, макс) вертикальной доли нормали."""
    def m(p, n):
        thn = math.degrees(math.atan2(abs(n.x), -n.y))
        v = band(p.z, z[0], z[1], zs[0], zs[1]) * aband(thn, face[0], face[1], fsoft)
        ax = abs(p.x)
        if x[0] is not None: v *= ss(x[0] - xs, x[0], ax)
        if x[1] is not None: v *= 1 - ss(x[1], x[1] + xs, ax)
        if up is not None: v *= band(n.z, up[0], up[1], 0.15)
        return v * (1 - ss(rmax, rmax + 0.03, math.hypot(p.x, p.y + 0.025)))
    return m


def union(*fs):
    return lambda p, n: max(f(p, n) for f in fs)


def atlas(B):
    D = dict(t=(-0.08, 0.5), r=0.072, ts=(0.04, 0.1), asoft=10)
    return {
        # плечи (как в образце: три пучка)
        "delt_front": limb(B, "Arm", a=(-30, 45), **D),
        "delt_side":  limb(B, "Arm", a=(45, 125), **D),
        "delt_rear":  limb(B, "Arm", a=(125, 200), **D),
        # руки
        "biceps":     limb(B, "Arm", t=(0.42, 0.92), a=(-55, 45), r=0.06, ts=(0.08, 0.06)),
        "triceps":    limb(B, "Arm", t=(0.3, 0.92), a=(135, 235), r=0.06, ts=(0.08, 0.06)),
        "forearms":   limb(B, "ForeArm", t=(0.04, 0.72), a=(-180, 180), r=0.055, ts=(0.04, 0.12)),
        # туловище спереди
        "chest":      torso(z=(1.24, 1.39), face=(-55, 55), x=(0.015, 0.165), zs=(0.025, 0.02)),
        "abs":        torso(z=(1.03, 1.26), face=(-60, 60), x=(None, 0.07), zs=(0.015, 0.03), fsoft=15, xs=0.012),
        "obliques":   torso(z=(1.04, 1.2), face=(45, 105), x=(0.085, None), zs=(0.02, 0.04)),
        # туловище сзади
        "traps":      union(torso(z=(1.3, 1.5), face=(115, 180), x=(None, 0.13), zs=(0.03, 0.02)),
                            torso(z=(1.37, 1.5), face=(-180, 180), x=(0.04, 0.17), up=(0.45, 1.0), zs=(0.02, 0.02))),
        "lats":       torso(z=(1.08, 1.31), face=(100, 160), x=(0.075, None), zs=(0.04, 0.03)),
        "lower_back": torso(z=(1.0, 1.2), face=(150, 180), x=(None, 0.065), zs=(0.03, 0.04), fsoft=15),
        "glutes":     torso(z=(0.79, 0.98), face=(115, 180), x=(0.02, None), zs=(0.03, 0.03), xs=0.01),
        # ноги
        "quads":      limb(B, "UpLeg", t=(0.22, 0.9), a=(-75, 70), r=0.12, lateral="out", ts=(0.06, 0.06)),
        "hamstrings": limb(B, "UpLeg", t=(0.34, 0.88), a=(125, 235), r=0.12, lateral="out", ts=(0.06, 0.06)),
        "calves":     limb(B, "Leg", t=(0.06, 0.55), a=(115, 245), r=0.09, lateral="out", ts=(0.04, 0.12)),
    }


def compute(body, arm, smooth_pass=1):
    me = body.data
    co = [v.co.copy() for v in me.vertices]; nm = [v.normal.copy() for v in me.vertices]
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    nbr = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]; bm.free()
    stats = {}
    for name, fn in atlas(arm.data.bones).items():
        vals = [fn(co[i], nm[i]) for i in range(len(co))]
        for _ in range(smooth_pass):
            vals = [0.6 * vals[i] + 0.4 * (sum(vals[j] for j in nbr[i]) / len(nbr[i]) if nbr[i] else vals[i]) for i in range(len(vals))]
        an = "mask_" + name
        if an not in me.attributes:
            me.attributes.new(an, 'FLOAT', 'POINT')
        me.attributes[an].data.foreach_set("value", vals)
        if "glow_" + name not in body.keys():
            body["glow_" + name] = 0.0
        L = sum(1 for i, v in enumerate(vals) if v > 0.5 and co[i].x > 0)
        R = sum(1 for i, v in enumerate(vals) if v > 0.5 and co[i].x < 0)
        stats[name] = [L, R]
    me.update()
    return stats


def pack(body, names):
    """Eevee не собирает шейдер с десятками атрибутов — маски для шейдера упакованы по 4 в цвет RGBA.
    Отдельные mask_<мышца> остаются для скриптов (точки выносок)."""
    me = body.data
    n = len(me.vertices)
    for old in [a.name for a in me.attributes if a.name.startswith("maskpack_")]:
        me.attributes.remove(me.attributes[old])
    where = {}
    for pi in range(0, len(names), 4):
        chunk = names[pi:pi + 4]
        cols = [[0.0] * n for _ in range(4)]
        for ci, m in enumerate(chunk):
            me.attributes["mask_" + m].data.foreach_get("value", cols[ci])
            where[m] = (pi // 4, ci)
        flat = [0.0] * (n * 4)
        for i in range(n):
            flat[i * 4:i * 4 + 4] = (cols[0][i], cols[1][i], cols[2][i], cols[3][i])
        at = me.attributes.new("maskpack_%d" % (pi // 4), 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set("color", flat)
    me.update()
    return where


def hex2rgb(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def build_layers(muscles, where):
    ng = bpy.data.node_groups.get("MuscleLayers")
    if ng is None:
        ng = bpy.data.node_groups.new("MuscleLayers", 'ShaderNodeTree')
        ng.interface.new_socket("Glow", in_out='OUTPUT', socket_type='NodeSocketFloat')
        ng.interface.new_socket("Glow Color", in_out='OUTPUT', socket_type='NodeSocketColor')
    N, Lk = ng.nodes, ng.links
    N.clear()
    out = N.new('NodeGroupOutput'); out.location = (1400, 0)
    w_sum = c_sum = None; y = 0
    chans = {}
    for pi in sorted({p for p, _c in where.values()}):
        at = N.new('ShaderNodeAttribute'); at.attribute_type = 'GEOMETRY'; at.attribute_name = "maskpack_%d" % pi
        at.location = (-500, -pi * 400)
        sep = N.new('ShaderNodeSeparateColor'); sep.location = (-300, -pi * 400)
        Lk.new(at.outputs["Color"], sep.inputs["Color"])
        chans[pi] = [sep.outputs[0], sep.outputs[1], sep.outputs[2], at.outputs["Alpha"]]
    for name, col in muscles.items():
        pi, ci = where[name]
        ao = N.new('ShaderNodeAttribute'); ao.attribute_type = 'OBJECT'; ao.attribute_name = "glow_" + name; ao.location = (0, y - 160)
        mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.location = (200, y)
        Lk.new(chans[pi][ci], mul.inputs[0]); Lk.new(ao.outputs["Fac"], mul.inputs[1])
        vc = N.new('ShaderNodeVectorMath'); vc.operation = 'SCALE'; vc.location = (400, y); vc.inputs[0].default_value = col
        Lk.new(mul.outputs[0], vc.inputs["Scale"])
        if w_sum is None:
            w_sum, c_sum = mul.outputs[0], vc.outputs[0]
        else:
            a = N.new('ShaderNodeMath'); a.operation = 'ADD'; a.location = (600, y)
            Lk.new(w_sum, a.inputs[0]); Lk.new(mul.outputs[0], a.inputs[1]); w_sum = a.outputs[0]
            av = N.new('ShaderNodeVectorMath'); av.operation = 'ADD'; av.location = (600, y - 80)
            Lk.new(c_sum, av.inputs[0]); Lk.new(vc.outputs[0], av.inputs[1]); c_sum = av.outputs[0]
        y -= 360
    mx = N.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; mx.inputs[1].default_value = 1e-4; mx.location = (900, 100)
    Lk.new(w_sum, mx.inputs[0])
    inv = N.new('ShaderNodeMath'); inv.operation = 'DIVIDE'; inv.inputs[0].default_value = 1.0; inv.location = (1050, 100)
    Lk.new(mx.outputs[0], inv.inputs[1])
    nc = N.new('ShaderNodeVectorMath'); nc.operation = 'SCALE'; nc.location = (1200, -100)
    Lk.new(c_sum, nc.inputs[0]); Lk.new(inv.outputs[0], nc.inputs["Scale"])
    cl = N.new('ShaderNodeClamp'); cl.location = (1200, 250)
    Lk.new(w_sum, cl.inputs["Value"])
    Lk.new(cl.outputs[0], out.inputs["Glow"]); Lk.new(nc.outputs[0], out.inputs["Glow Color"])


def run(lib_path, save=False):
    with open(lib_path, encoding="utf-8") as fh:
        lib = json.load(fh)
    ch = lib["character"]
    body, arm = bpy.data.objects[ch["body"]], bpy.data.objects[ch["armature"]]
    if body.mode != 'OBJECT':
        bpy.context.view_layer.objects.active = body; bpy.ops.object.mode_set(mode='OBJECT')
    names = set(atlas(arm.data.bones))
    missing = [m for m in lib["muscles"] if m not in names]
    if missing:
        raise RuntimeError("в атласе нет мышц из библиотеки: " + ", ".join(missing))
    stats = compute(body, arm)
    where = pack(body, list(lib["muscles"]))
    build_layers({m: hex2rgb(v["color"]) for m, v in lib["muscles"].items()}, where)
    if save:
        bpy.ops.wm.save_mainfile()
    return stats


if __name__ == "__main__" and "--" in sys.argv:
    a = sys.argv[sys.argv.index("--") + 1:]
    print("[ATLAS] " + json.dumps(run(a[0], save="--save" in a), ensure_ascii=False), flush=True)
