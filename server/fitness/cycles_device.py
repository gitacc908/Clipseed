"""Select and verify a Cycles compute device inside the Blender process."""
import bpy


def compute_devices(scene, require_gpu):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    supported = {item[0] for item in prefs.get_device_types(bpy.context)}
    for backend in ("OPTIX", "METAL", "HIP", "ONEAPI", "CUDA"):
        if backend not in supported:
            continue
        try:
            devices = prefs.get_devices_for_type(backend)
            names = [device.name for device in devices if device.type == backend]
            if not names:
                continue
            prefs.compute_device_type = backend
            for device in devices:
                device.use = device.type == backend
            if not prefs.has_active_device():
                continue
        except (TypeError, RuntimeError) as error:
            print(f"[COMPUTE] {backend} unavailable: {error}", flush=True)
            continue
        scene.cycles.device = "GPU"
        yield f"{backend} GPU · {', '.join(names)}"
    if require_gpu:
        raise RuntimeError("Blender could not use a Cycles GPU. Run the Clipseed launcher with --check-gpu in the desktop session that runs Clipseed.")
    scene.cycles.device = "CPU"
    yield "CPU"


class CyclesRenderer:
    def __init__(self, scene, require_gpu):
        self.devices = compute_devices(scene, require_gpu)
        self.device = next(self.devices)
        self.confirmed = False

    def render(self, **kwargs):
        while True:
            try:
                if "FINISHED" not in bpy.ops.render.render(**kwargs):
                    raise RuntimeError("Blender did not finish the frame")
            except RuntimeError as error:
                if self.device == "CPU":
                    raise
                print(f"[COMPUTE] {self.device} failed: {error}", flush=True)
                self.device = next(self.devices)
                self.confirmed = False
                continue
            if not self.confirmed:
                print(f"[COMPUTE] Rendered on {self.device}", flush=True)
                self.confirmed = True
            return


if __name__ == "__main__":
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = scene.render.resolution_y = 32
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 1
    scene.cycles.use_denoising = False
    CyclesRenderer(scene, require_gpu=True).render()
