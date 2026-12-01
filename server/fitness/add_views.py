# Добавить или обновить ракурсы «Фитнеса» в файле персонажа (камера view_<поза>_<имя> + пустышка-цель, Track To).
#   blender -b персонаж.blend --python add_views.py -- views.json
# views.json: {"view_plank_top": [[x, y, z], [цель x, y, z], фокусное_мм], …}. Файл персонажа сохраняется.
import bpy, sys, json

args = sys.argv[sys.argv.index("--") + 1:]
with open(args[0], encoding="utf-8") as fh:
    views = json.load(fh)
col = bpy.data.collections.get("Views")
if col is None:
    col = bpy.data.collections.new("Views")
    (bpy.data.collections.get("Cameras") or bpy.context.scene.collection).children.link(col)
for name, (cl, tl, lens) in views.items():
    t = bpy.data.objects.get(name + "_target") or bpy.data.objects.new(name + "_target", None)
    if t.name not in col.objects:
        col.objects.link(t)
    t.empty_display_type = 'SPHERE'; t.empty_display_size = 0.05; t.location = tl
    c = bpy.data.objects.get(name) or bpy.data.objects.new(name, bpy.data.cameras.new(name))
    if c.name not in col.objects:
        col.objects.link(c)
    c.location = cl; c.data.lens = lens; c.data.clip_start = 0.05
    for k in list(c.constraints):
        c.constraints.remove(k)
    tr = c.constraints.new('TRACK_TO'); tr.target = t; tr.track_axis = 'TRACK_NEGATIVE_Z'; tr.up_axis = 'UP_Y'
bpy.ops.wm.save_mainfile()
print("[VIEWS] " + ", ".join(sorted(o.name for o in col.objects if o.type == 'CAMERA')), flush=True)
