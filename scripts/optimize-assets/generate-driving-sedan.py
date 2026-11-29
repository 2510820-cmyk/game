"""Rig the original parked-sedan geometry from generate-street-props.py.

Blender 4.3, from the repository root:
  blender -b -t 2 --python-exit-code 1 --python scripts/optimize-assets/generate-driving-sedan.py
"""
from pathlib import Path
import runpy

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/models/driving-sedan.glb"
SOURCE = runpy.run_path(str(Path(__file__).with_name("generate-street-props.py")))

AXLE = 1.39
TRACK = .80
RADIUS = .34
PARKED_TIRE_RADIUS = .335
PARKED_WHEEL_PARTS = {"Road tire", "Wheel rim", "Hub barrel", "Alloy spoke", "Center cap"}


def batch(objects, parent=None):
    materials = {}
    for obj in objects:
        materials.setdefault(obj.data.materials[0].name, []).append(obj)
    for name, meshes in materials.items():
        bpy.ops.object.select_all(action="DESELECT")
        for mesh in meshes:
            mesh.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        if len(meshes) > 1:
            bpy.ops.object.join()
        mesh = bpy.context.object
        mesh.name = name if parent is None else f"{parent.name}/{name}"
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if parent is not None:
            mesh.parent = parent


def pivot(name, location=(0, 0, 0), parent=None):
    node = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(node)
    node.parent = parent
    node.location = location
    return node


def make_driving_sedan():
    SOURCE["reset"]()
    SOURCE["build_sedan"]()
    wheels = {}
    body = []
    for mesh in list(bpy.context.scene.objects):
        if mesh.name.split(".")[0] not in PARKED_WHEEL_PARTS:
            body.append(mesh)
            continue
        x, y, _ = mesh.location
        wheels.setdefault((1 if x > 0 else -1, 1 if y < 0 else -1), []).append(mesh)
    batch(body)

    if len(wheels) != 4:
        raise ValueError("The parked sedan must provide four sets of source wheel parts")
    for (side, front), parts in sorted(wheels.items(), key=lambda item: (-item[0][1], -item[0][0])):
        axle = "f" if front > 0 else "r"
        # glTF's +X is driver left when the asset points +Z.
        position = "l" if side > 0 else "r"
        name = axle + position
        steer = pivot(f"steer_{name}", (TRACK * side, -AXLE * front, RADIUS))
        roll = pivot(f"roll_{name}", parent=steer)
        old_center = Vector((.8225 * side, -AXLE * front, .336))
        scale = RADIUS / PARKED_TIRE_RADIUS
        to_local = Matrix.Diagonal((1, scale, scale, 1)) @ Matrix.Translation(-old_center)
        for part in parts:
            part.matrix_world = to_local @ part.matrix_world
        batch(parts, roll)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format="GLB", export_yup=True,
        export_animations=False, export_cameras=False, export_lights=False,
    )


if __name__ == "__main__":
    make_driving_sedan()
