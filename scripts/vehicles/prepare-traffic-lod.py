"""Blender CLI: blender -b -t 1 --python scripts/vehicles/prepare-traffic-lod.py.

Build the signal-controlled background saloon from the licensed touring body.
Keep external lenses, glazing, wheel atlas and silhouette under the former
6,476-triangle traffic budget. The player's vehicle and rig are separate.
"""
from pathlib import Path

import bpy
import bmesh

root = Path(__file__).resolve().parents[2]
models = root / "public/assets/models"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(models / "touring-mobile.glb"))
body = next(o for o in bpy.context.scene.objects if o.name == "Touring coachwork")
wheels = [o for o in bpy.context.scene.objects if o.name.startswith("Alloy wheel")]
assert len(wheels) == 4

# Preserve authored paint highlights and the width of small lights. Allocate
# independent simplification budgets to materials instead of collapsing optics.
budget = {
    "Touring enamel": 2700, "Brushed alloy": 680, "Window seals": 600,
    "Clear laminated glazing": 230, "Amber optics": 110, "Ruby optics": 190,
}
parts = []
def simplify(obj, faces):
    welded = bmesh.new()
    welded.from_mesh(obj.data)
    bmesh.ops.remove_doubles(welded, verts=list(welded.verts), dist=.00015)
    bmesh.ops.delete(welded, geom=[v for v in welded.verts if not v.link_faces], context="VERTS")
    welded.to_mesh(obj.data)
    welded.free()
    obj.data.validate()
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new("Screen-size triangle budget", "DECIMATE")
    modifier.ratio = min(1.0, faces / len(obj.data.polygons))
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    parts.append(obj)

for slot, material in enumerate(body.data.materials):
    if material.name not in budget:
        continue
    mesh = body.data.copy()
    editable = bmesh.new()
    editable.from_mesh(mesh)
    bmesh.ops.delete(editable, geom=[f for f in editable.faces if f.material_index != slot], context="FACES")
    editable.to_mesh(mesh)
    editable.free()
    obj = bpy.data.objects.new(material.name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = body.matrix_world.copy()
    if material.name == "Clear laminated glazing":
        pbr = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        for name, value in [("Base Color", (.065,.105,.131,1)), ("Alpha", 1.), ("Roughness", .2), ("Metallic", .32)]:
            pbr.inputs[name].default_value = value
    if material.name == "Touring enamel":
        pbr = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        pbr.inputs["Base Color"].default_value = (.21,.26,.30,1)
    simplify(obj, budget[material.name])
for wheel in wheels:
    matrix = wheel.matrix_world.copy()
    wheel.parent = None
    wheel.matrix_world = matrix
    wheel.data = wheel.data.copy()
    simplify(wheel, 450)
bpy.ops.object.select_all(action="DESELECT")
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(models / "traffic-touring.glb"), use_selection=True,
                          export_format="GLB", export_animations=False, export_lights=False,
                          export_cameras=False)
