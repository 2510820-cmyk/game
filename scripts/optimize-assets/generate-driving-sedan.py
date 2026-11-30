"""Rig the original parked-sedan geometry from generate-street-props.py.

Blender 4.3, from the repository root:
  blender -b -t 2 --python-exit-code 1 --python scripts/optimize-assets/generate-driving-sedan.py
"""
from math import cos, pi, sin
from pathlib import Path
import runpy

import bmesh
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


def make_cockpit():
    """Open the parking prop's sealed passenger cell, keeping its outer body and wheel rig."""
    box, tube = SOURCE["box"], SOURCE["tube"]
    mesh_object, finish = SOURCE["object_mesh"], SOURCE["finish"]
    bpy.data.objects.remove(bpy.data.objects["Glazed cabin"], do_unlink=True)
    shoulder = bpy.data.objects["Shoulder line"]
    edit = bmesh.new()
    edit.from_mesh(shoulder.data)
    # The highest horizontal polygon is the solid deck through both seats.
    lid = max((face for face in edit.faces if face.normal.z > .99), key=lambda f: f.calc_area())
    bmesh.ops.delete(edit, geom=[lid], context="FACES_ONLY")
    edit.to_mesh(shoulder.data)
    edit.free()

    trim = finish("Graphite cockpit leather", "373B3E", .74)
    seats = finish("Warm charcoal seat fabric", "59554F", .89)
    bright = finish("Satin console aluminum", "B4B6B3", .39, .55)
    display = finish("Recessed instrument screen", "182126", .42)
    marks = finish("Instrument markings", "B4DACE", .5, emission=.36)
    mirror = finish("Exterior mirror surface", "C3CED1", .12, .88)
    headliner = finish("Warm grey pillar lining", "A6A39B", .83)
    glazing = finish("Clear laminated glazing", "9AB6BD", .18)
    glazing.diffuse_color = (.55, .70, .74, .09)
    glazing.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = .09
    glazing.surface_render_method = "BLENDED"

    # Windshield, rear window and side lights are open-ended; no glass plate through the cabin.
    def edge_ring(height, width, front, rear):
        return [
            (-width * .73, -front, height), (width * .73, -front, height),
            (width, -front + .19, height), (width, rear - .19, height),
            (width * .76, rear, height), (-width * .76, rear, height),
            (-width, rear - .19, height), (-width, -front + .19, height),
        ]

    bottom = edge_ring(.997, .805, 1.14, 1.77)
    top = edge_ring(1.368, .673, .49, .98)
    facets = [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)]
    mesh_object("Passenger cell windows", bottom + top, facets, glazing)
    for side in (-1, 1):
        tube("Windscreen pillar", (side * .79, -.94, 1.005),
             (side * .665, -.32, 1.362), .032, .040, headliner, 7)
        tube("Rear pillar", (side * .80, 1.52, 1.00),
             (side * .665, .78, 1.363), .062, .044, headliner, 7)
        box("Door lining", (side * .78, .21, .835), (.075, 1.97, .31), trim, .025)
        box("Door arm rest", (side * .72, .14, .85), (.10, .49, .048), seats, .015)
        box("Seat cushion", (side * .38, .16, .69), (.52, .53, .16), seats, .060)
        box("Seat back", (side * .38, .39, .91), (.50, .13, .49), seats, .050, -.13)
        box("Head restraint", (side * .38, .42, 1.147), (.224, .10, .15), seats, .032)
        box("Mirror pane", (side * 1.002, -.614, 1.11), (.188, .012, .077), mirror, .006)
    box("Rear parcel shelf", (0, 1.31, .98), (1.46, .79, .045), trim, .018)
    box("Rear seat", (0, .79, .73), (1.31, .43, .19), seats, .060)
    box("Rear backrest", (0, 1.02, .885), (1.28, .12, .34), seats, .039, -.13)

    box("Dashboard", (0, -.76, .94), (1.49, .50, .115), trim, .052)
    box("Dashboard accent", (0, -.500, .942), (1.40, .013, .019), bright, .005)
    box("Instrument binnacle", (.38, -.63, 1.012), (.43, .21, .129), trim, .035)
    box("Instrument panel", (.38, -.515, 1.014), (.356, .018, .090), display, .01)
    for x in (.29, .47):
        for i in range(11):
            theta = -.27 * pi + i * .154 * pi
            ax, az = cos(theta), sin(theta)
            tube("Dial mark", (x + .041 * ax, -.502, 1.009 + .036 * az),
                 (x + .047 * ax, -.502, 1.009 + .042 * az), .002, .002, marks, 4)
        tube("Dial needle", (x, -.500, 1.009), (x - .022, -.500, 1.026), .003, .001, marks, 4)
    box("Center display bezel", (-.01, -.66, 1.031), (.275, .049, .121), trim, .014)
    box("Center display", (-.01, -.632, 1.035), (.246, .009, .089), display, .008)
    for i in range(3):
        box("Screen readout", (.042 - i * .033, -.626, 1.045 - i * .013),
            (.071 + i * .012, .002, .003), marks)
    box("Center tunnel", (0, .04, .716), (.16, .94, .123), trim, .03)
    box("Rotary selector", (0, -.14, .795), (.089, .096, .058), bright, .021)
    for x in (-.46, .05, .66):
        box("Vent recess", (x, -.501, .958), (.135, .016, .038), display, .008)
        for z in (.950, .962):
            box("Vent fin", (x, -.487, z), (.123, .009, .003), bright)

    # Local +Z (Blender) points out through the driver's hands along the steering shaft.
    shaft = pivot("steering_column", (.38, -.392, .962))
    shaft.rotation_euler.x = 1.30
    hub = pivot("driver_steer", parent=shaft)
    before = set(bpy.context.scene.objects)
    bpy.ops.mesh.primitive_torus_add(major_radius=.15, minor_radius=.015, major_segments=48, minor_segments=8)
    rim = bpy.context.object
    rim.name = "Leather steering rim"
    rim.data.materials.append(trim)
    for face in rim.data.polygons:
        face.use_smooth = True
    box("Wheel hub", (0, 0, 0), (.136, .092, .055), trim, .022)
    for sx, sy in ((-.14, .025), (.14, .025), (0, -.137)):
        tube("Wheel spoke", (sx * .31, sy * .31, 0), (sx, sy, 0), .018, .011, bright)
    batch(list(set(bpy.context.scene.objects) - before), hub)
    return hub

def make_driving_sedan():
    SOURCE["reset"]()
    SOURCE["build_sedan"]()
    wheel_hub = make_cockpit()
    wheels = {}
    body = []
    for mesh in list(bpy.context.scene.objects):
        if mesh.type != "MESH" or mesh.parent == wheel_hub:
            continue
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
