# Проверочные кадры атласа в открытом Blender (MCP): стоя, спереди и сзади, с зажжёнными группами мышц.
# exec с переменными OUT (папка), GROUPS ({"имя": ([мышцы], (камера xyz), (цель xyz))}), PCT (процент разрешения)
import bpy
sc = bpy.context.scene; r = sc.render
hum = bpy.data.objects["Human"]
saved = (sc.camera, r.resolution_percentage, r.filepath, r.image_settings.media_type, r.image_settings.file_format, sc.frame_current)
glow_keys = [k for k in hum.keys() if k.startswith("glow_")]
anim = hum.animation_data.action if hum.animation_data else None
if hum.animation_data: hum.animation_data.action = None
tgt = bpy.data.objects.new("tmp_t", None); sc.collection.objects.link(tgt)
cd = bpy.data.cameras.new("tmp_cam"); cam = bpy.data.objects.new("tmp_cam", cd); sc.collection.objects.link(cam)
c = cam.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
sc.camera = cam; cd.lens = 35; r.resolution_percentage = PCT
r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'PNG'
sc.frame_set(1)
done = []
try:
    for name, (muscles, cl, tl) in GROUPS.items():
        for k in glow_keys: hum[k] = 0.0
        for m in muscles: hum["glow_" + m] = 1.0
        hum.update_tag(); cam.location = cl; tgt.location = tl
        r.filepath = OUT + "/atlas_" + name + ".png"; bpy.ops.render.render(write_still=True); done.append(r.filepath)
finally:
    for k in glow_keys: hum[k] = 0.0
    if hum.animation_data: hum.animation_data.action = anim
    elif anim: hum.animation_data_create().action = anim
    bpy.data.objects.remove(cam); bpy.data.cameras.remove(cd); bpy.data.objects.remove(tgt)
    sc.camera, r.resolution_percentage, r.filepath = saved[0], saved[1], saved[2]
    r.image_settings.media_type = saved[3]; r.image_settings.file_format = saved[4]; sc.frame_set(saved[5])
