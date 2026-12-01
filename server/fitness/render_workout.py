"""Render one camera view of a catalog animation as a loop for a narrated lesson."""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cycles_device import CyclesRenderer

request = json.loads(Path(sys.argv[sys.argv.index("--") + 1]).read_text(encoding="utf8"))
out = Path(request["directory"])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = request["fps"]
bpy.ops.import_scene.gltf(filepath=request["model"], disable_bone_shape=True)
actors = [obj for obj in scene.objects if obj.type == "MESH"]
rig = next(obj for obj in scene.objects if obj.type == "ARMATURE")
action = rig.animation_data.action if rig.animation_data else None
if action is None or action.name != request["animation"]:
    raise ValueError(f"Expected animation {request['animation']} on {rig.name}")
first, last = map(round, action.frame_range)
loop_frames = min(request["frames"], max(1, last - first + 1))

# Frame the animated body and its equipment together, including lying and jumping poses.
azimuth = math.radians({"three-quarter": 38, "front": 0, "side": 86, "back": 162}[request["view"]])
elevation = math.radians(12)
back = Vector((math.sin(azimuth) * math.cos(elevation), -math.cos(azimuth) * math.cos(elevation), math.sin(elevation)))
rotation = (-back).to_track_quat("-Z", "Y")
basis = np.array(rotation.to_matrix())
minimum = np.full(3, np.inf)
maximum = np.full(3, -np.inf)
floor_z = math.inf
for frame in np.unique(np.linspace(first, last, 15).round().astype(int)):
    scene.frame_set(int(frame))
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in actors:
        posed = obj.evaluated_get(graph)
        verts = posed.data.vertices
        points = np.empty(len(verts) * 3, dtype=np.float32)
        verts.foreach_get("co", points)
        transform = np.array(posed.matrix_world)
        world = points.reshape(-1, 3) @ transform[:3, :3].T + transform[:3, 3]
        floor_z = min(floor_z, world[:, 2].min())
        camera_points = world @ basis
        minimum = np.minimum(minimum, camera_points.min(axis=0))
        maximum = np.maximum(maximum, camera_points.max(axis=0))

width, height = request["resolution"]
span = maximum - minimum
scale = max(span[1] / 0.54, span[0] * height / (0.86 * width))
target = Vector(basis @ ((minimum + maximum) / 2))
distance = max(scale, float(span[2])) * 3
bpy.ops.object.camera_add(location=target + back * distance)
camera = bpy.context.object
camera.rotation_euler = rotation.to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = scale
camera.data.clip_end = distance * 10
scene.camera = camera

bpy.ops.mesh.primitive_plane_add(size=scale * 160, location=(target.x, target.y, floor_z - 0.008))
floor = bpy.data.materials.new("Slate studio floor")
floor.use_nodes = True
surface = floor.node_tree.nodes["Principled BSDF"]
surface.inputs["Base Color"].default_value = (0.043, 0.060, 0.074, 1)
surface.inputs["Roughness"].default_value = 0.9
bpy.context.object.data.materials.append(floor)
scene.world = bpy.data.worlds.new("Studio ambient")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.50, 0.56, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.45

def softbox(name, offset, color, power, size):
    bpy.ops.object.light_add(type="AREA", location=target + Vector(offset) * scale)
    light = bpy.context.object
    light.name = name
    light.rotation_euler = (target - light.location).to_track_quat("-Z", "Y").to_euler()
    light.data.color = color
    light.data.energy = power * scale ** 2
    light.data.shape = "DISK"
    light.data.size = size * scale

softbox("Warm key", (-0.75, -0.9, 1.1), (1.0, 0.90, 0.78), 155, 0.85)
softbox("Soft fill", (0.9, -0.55, 0.65), (0.76, 0.88, 1.0), 90, 0.8)
softbox("Rim", (0.3, 0.95, 1.0), (0.78, 0.94, 1.0), 210, 0.65)

scene.render.engine = "CYCLES"
settings = Path(__file__).resolve().parents[2] / "studio-private.json"
require_gpu = settings.is_file() and json.loads(settings.read_text(encoding="utf8")).get("requireWorkoutGpu") is True
scene.cycles.samples = 4 if request["draft"] else 12
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = width, height
scene.render.resolution_percentage = 50 if request["draft"] else 100
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 94
out.mkdir(parents=True, exist_ok=True)
# Number the images independently of the imported action's start frame.
if loop_frames:
    renderer = CyclesRenderer(scene, require_gpu=require_gpu)
    for index in range(loop_frames):
        scene.frame_set(first + index)
        scene.render.filepath = str(out / f"{index:04d}.jpg")
        renderer.render(write_still=True)
        print(f"[WORKOUT] {index + 1}/{loop_frames}", flush=True)
