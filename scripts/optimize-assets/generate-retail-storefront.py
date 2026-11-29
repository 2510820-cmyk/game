"""Build an original 3.50 m Korean street retail bay as a self-contained GLB.

Run with Blender 4.3:
    blender -b --python scripts/optimize-assets/generate-retail-storefront.py
"""
import sys
from pathlib import Path
from math import cos, pi, sin

import bpy
from mathutils import Vector


def rgb(color):
    return tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4))


def material(name, color, metal=0, roughness=.65, emission=0, alpha=1):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    tint = rgb(color)
    shader.inputs["Base Color"].default_value = (*tint, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["Emission Color"].default_value = (*tint, 1)
    shader.inputs["Emission Strength"].default_value = emission
    if alpha < 1:
        result.surface_render_method = "BLENDED"
        shader.inputs["Alpha"].default_value = alpha
    return result


def native(x, height, depth):
    # Blender z-up, with the street in -Y. glTF conversion makes it +Z.
    return x, -depth, height


def surface(name, vertices, faces, finish):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([native(*vertex) for vertex in vertices], [], faces)
    mesh.update()
    model = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(model)
    model.data.materials.append(finish)
    return model


def box(name, location, size, finish, bevel=0):
    cx, cy, cz = location
    x, y, z = (v / 2 for v in size)
    verts = [(cx + a, cy + b, cz + c) for a, b, c in (
        (-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z),
        (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z),
    )]
    model = surface(name, verts, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
                                  (2, 3, 7, 6), (3, 0, 4, 7)], finish)
    if bevel:
        modifier = model.modifiers.new("Eased edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        normal = model.modifiers.new("Panel normals", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
    return model


def pot(name, location, bottom_radius, top_radius, height, finish):
    cx, cy, cz = location
    count = 20
    vertices = [
        (cx + radius * cos(index * 2 * pi / count), cy + elevation, cz + radius * sin(index * 2 * pi / count))
        for radius, elevation in ((bottom_radius, 0), (top_radius, height)) for index in range(count)
    ]
    faces = [(i, count + i, count + (i + 1) % count, (i + 1) % count) for i in range(count)]
    faces += [tuple(range(count)), tuple(reversed(range(count, count * 2)))]
    model = surface(name, vertices, faces, finish)
    for polygon in model.data.polygons[:count]:
        polygon.use_smooth = True
    return model


def bar(name, start, end, radius, finish):
    a, b = (Vector(native(*point)) for point in (start, end))
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=radius, depth=(b - a).length, location=(a + b) / 2)
    model = bpy.context.object
    model.name = name
    model.rotation_mode = "QUATERNION"
    model.rotation_quaternion = (b - a).to_track_quat("Z", "Y")
    model.data.materials.append(finish)
    return model


def make_storefront():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    steel = material("Blackened bronze window frames", "292c2a", .66, .34)
    brass = material("Brushed brass and hardware", "8c6945", .72, .31)
    wool = material("Knock-down roughcast wall", "483528", 0, .84)
    ochre = material("Ribbed honey-oak veneer", "785039", 0, .51)
    dark = material("Aged rubber and shadow joints", "171813", .03, .84)
    linen = material("Cafe porcelain", "c9bb9c", .05, .34)
    rust = material("Amber carton labels", "ad5632", 0, .56)
    green = material("Olive ceramic", "325b42", .07, .42)
    leaf = material("Backlit foliage", "4e6b2d", 0, .84)
    warm = material("Warm linear lamp", "f5bf73", .04, .31, .63)
    glass = material("Low-iron glazing", "85a2a2", .12, .12, alpha=.17)

    box("Wall finish", (0, 1.238, .025), (3.48, 2.40, .047), wool)
    box("Terrazzo threshold", (0, .050, .321), (3.5, .10, .638), linen, .009)
    for index in range(7):
        x = -1.497 + index * .499
        box("Damp threshold joint", (x, .101, .34), (.005, .002, .59), dark)
    box("Ceiling soffit", (0, 2.408, .317), (3.5, .084, .63), steel, .008)
    box("Frosted strip", (-.48, 2.369, .308), (2.07, .016, .031), warm, .004)
    for x in (-1.718, -.83, .735, 1.714):
        box("Curved aluminum section", (x, 1.249, .583), (.041, 2.297, .079), steel, .006)
        box("Window sash sleeve", (x - .015, 1.249, .623), (.016, 2.29, .012), dark, .001)
    for y in (.132, .469, 2.108, 2.364):
        box("Continuous transom", (-.469, y, .597), (2.505, .043, .069), steel, .008)
    for x in (-1.697, 1.700):
        box("Masonry jamb", (x, 1.241, .298), (.083, 2.284, .543), wool)
    box("Oak stall front", (-.467, .30, .512), (2.405, .304, .155), ochre, .012)
    for i in range(38):
        x = -1.642 + i * .063
        box("Oak fluted batten", (x, .299, .599), (.037, .299, .025), ochre, .005)
    box("Reeded foot strip", (-.47, .14, .59), (2.42, .045, .026), brass, .004)
    box("Customer counter", (-.51, .805, .257), (2.175, .421, .318), ochre, .012)
    box("Stone counter top", (-.51, 1.020, .268), (2.23, .046, .38), linen, .008)
    for y, depth in ((1.345, .19), (1.682, .20), (1.990, .16)):
        box("Recessed display shelf", (-.55, y, depth), (2.08, .028, .305), ochre, .003)
        box("Brass shelf nose", (-.55, y - .002, depth + .157), (2.08, .019, .013), brass)
        box("Under-shelf light", (-.54, y - .021, depth + .096), (1.94, .012, .014), warm)
    for i in range(7):
        x = -.69 + i * .176
        pot("Ceramic cup", (x, 1.363, .251), .032, .048, .087, [linen, green, rust][i % 3])
        bar("Cup rim", (x - .044, 1.449, .25), (x + .044, 1.449, .25), .006, linen)
    for i in range(6):
        x = -1.48 + i * .211
        box("Paper-fold bag", (x, 1.76, .196), (.139, .137 + (i % 3) * .02, .112), linen, .009)
        box("Original roasted-coffee label", (x, 1.785, .258), (.077, .047, .004), [rust, green][i % 2])
    box("Espresso machine", (-1.15, 1.171, .286), (.52, .284, .304), brass, .019)
    box("Machine fascia", (-1.15, 1.19, .444), (.475, .103, .013), steel, .005)
    for x in (-1.27, -1.035):
        bar("Steam wand", (x, 1.153, .45), (x+.05, 1.066, .474), .009, brass)
    box("Till case", (.253, 1.09, .287), (.298, .10, .211), steel, .011)
    box("Payment display", (.253, 1.162, .278), (.146, .059, .082), dark, .004)
    pot("Display planter", (.485, 1.037, .268), .055, .080, .139, green)
    for i in range(8):
        ang = i * 2.4
        bar("Planter stalk", (.485, 1.147, .268),
            (.485 + .07*cos(ang), 1.273 + (i % 3)*.032, .268 + .062*sin(ang)), .007, leaf)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=1,
            location=native(.485 + .09*cos(ang), 1.262 + (i % 3)*.033, .268 + .069*sin(ang)))
        tip = bpy.context.object
        tip.name = "Specular green leaf"
        tip.scale = (.044, .022, .020)
        tip.rotation_euler.z = ang
        tip.data.materials.append(leaf)
    box("Swing door bottom", (1.223, .223, .414), (.94, .233, .051), steel, .008)
    box("Swing door lintel", (1.22, 2.146, .415), (.949, .052, .065), steel, .007)
    for x in (.775, 1.664):
        box("Swing door stile", (x, 1.223, .421), (.047, 1.915, .063), steel, .007)
        box("Door jamb gasket", (x, 1.23, .459), (.015, 1.902, .012), dark)
    box("Door window", (1.22, 1.229, .415), (.852, 1.786, .015), glass)
    box("Door interior curtain", (1.22, 1.216, .068), (.897, 2.074, .027), dark)
    bar("Tubular pull", (.864, .92, .506), (.864, 1.32, .506), .016, brass)
    for y in (.943, 1.295):
        bar("Pull mount", (.867, y, .448), (.867, y, .505), .013, brass)
    for x, width in ((-1.273, .810), (-.042, 1.50)):
        box("Plate glass display", (x, 1.289, .594), (width, 1.582, .012), glass)
        box("Safety decal", (x, 1.139, .603), (width * .79, .022, .001), linen)
    for x in (-1.27, -.253, .456):
        bar("Pendant wire", (x, 2.363, .244), (x, 2.141, .244), .004, dark)
        pot("Pendant enamel shade", (x, 2.117, .244), .052, .025, .075, brass)
        pot("Pendant light diffuser", (x, 2.105, .244), .036, .045, .012, warm)


def export(destination):
    make_storefront()
    finishes = {}
    for model in [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]:
        bpy.context.view_layer.objects.active = model
        for modifier in list(model.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        finishes.setdefault(model.data.materials[0].name, []).append(model)
    for name, models in finishes.items():
        bpy.ops.object.select_all(action="DESELECT")
        for model in models:
            model.select_set(True)
        bpy.context.view_layer.objects.active = models[0]
        bpy.ops.object.join()
        bpy.context.object.name = name
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_yup=True)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    default = Path(__file__).resolve().parents[2] / "public/assets/models/retail-storefront.glb"
    export(Path(args[0]) if args else default)
