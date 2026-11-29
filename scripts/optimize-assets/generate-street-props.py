"""Create the original, rigid GLB street assets with Blender 4.3.

Run from the project root:
blender -b -t 2 --python-exit-code 1 --python scripts/optimize-assets/generate-street-props.py
"""
import json
import math
from pathlib import Path
import random
import struct
import tempfile
import zlib

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[2] / "public/assets/models"


def rgba(hex_value):
    rgb = [int(hex_value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*(c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb), 1)


def finish(name, color, roughness=.62, metal=0, emission=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba(color)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Emission Color"].default_value = rgba(color)
    shader.inputs["Emission Strength"].default_value = emission
    return material


def object_mesh(name, vertices, faces, material, uv=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    if uv is not None:
        layer = mesh.uv_layers.new(name="UVMap")
        for loop in mesh.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
    item = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(item)
    item.data.materials.append(material)
    return item


def box(name, point, size, material, bevel=0, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=point)
    item = bpy.context.object
    item.name = name
    item.dimensions = size
    item.rotation_euler.x = angle
    item.data.materials.append(material)
    if bevel:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        edge = item.modifiers.new("Rounded edge", "BEVEL")
        edge.width = bevel
        edge.segments = 2
        bpy.ops.object.modifier_apply(modifier=edge.name)
    return item


def tube(name, start, end, radius, cap, material, sides=8):
    direction = Vector(end) - Vector(start)
    bpy.ops.mesh.primitive_cone_add(
        vertices=sides, radius1=radius, radius2=cap, depth=direction.length,
        location=(Vector(start) + Vector(end)) / 2,
    )
    item = bpy.context.object
    item.name = name
    item.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    item.data.materials.append(material)
    for polygon in item.data.polygons:
        polygon.use_smooth = len(polygon.vertices) == 4
    return item


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def export(name):
    # One mesh per material keeps nearby instanced copies inexpensive.
    batches = {}
    for item in list(bpy.context.scene.objects):
        batches.setdefault(item.data.materials[0].name, []).append(item)
    for material_name, items in batches.items():
        bpy.ops.object.select_all(action="DESELECT")
        for item in items:
            item.select_set(True)
        bpy.context.view_layer.objects.active = items[0]
        if len(items) > 1:
            bpy.ops.object.join()
        bpy.context.object.name = material_name
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    path = OUT / name
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_texcoords=True, export_normals=True,
        export_animations=False, export_cameras=False, export_lights=False,
    )
    return path


def bench():
    wood = [finish("Warm hardwood " + str(i + 1), color, .53)
            for i, color in enumerate(["9A6543", "A57451", "8D5A40"])]
    iron = finish("Dark powder-coated steel", "373E40", .56, .52)
    bolts = finish("Brushed fasteners", "7E8585", .41, .68)
    for i in range(5):
        box("Seat slat", (0, -.24 + i * .087, .46), (1.90, .077, .047), wood[i % 3], .012)
    for i in range(4):
        box("Backrest slat", (0, .17 + i * .026, .57 + i * .105),
            (1.85, .042, .091), wood[(i + 1) % 3], .010, -.24)
    for x in [-.72, .72]:
        box("Seat rail", (x, -.045, .411), (.085, .60, .05), iron, .014)
        tube("Rear leg", (x, .19, .035), (x, .13, .43), .041, .043, iron)
        tube("Front leg", (x, -.22, .035), (x, -.19, .43), .041, .043, iron)
        tube("Backrest frame", (x, .16, .416), (x, .25, .91), .035, .030, iron)
        tube("Armrest riser", (x, -.18, .41), (x, -.19, .64), .027, .028, iron)
        box("Rounded armrest", (x, .002, .655), (.10, .46, .052), iron, .019)
        for y in [-.22, .19]:
            box("Flange", (x, y, .018), (.148, .116, .026), iron, .012)
            for offset in [-.046, .046]:
                tube("Ground anchor", (x + offset, y, .029), (x + offset, y, .041), .012, .012, bolts, 6)
    box("Cross brace", (0, -.066, .20), (1.46, .061, .052), iron, .008)
    export("street-bench.glb")


def png(data, size):
    def pack(kind, value):
        return (struct.pack(">I", len(value)) + kind + value +
                struct.pack(">I", zlib.crc32(kind + value) & 0xffffffff))
    stride = 4 * size
    rows = b"".join(b"\x00" + data[y * stride:(y + 1) * stride] for y in range(size))
    return (b"\x89PNG\r\n\x1a\n" + pack(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) +
            pack(b"IDAT", zlib.compress(rows, 8)) + pack(b"IEND", b""))


def leaf_image(rng):
    size = 256
    data = bytearray(bytes((75, 99, 44, 0)) * size * size)
    for _ in range(310):
        x0 = rng.randrange(16, size - 16)
        y0 = rng.randrange(16, size - 16)
        angle = rng.uniform(-math.pi, math.pi)
        cos, sin = math.cos(angle), math.sin(angle)
        length = rng.uniform(6.0, 14.0)
        width = rng.uniform(3.9, 7.0)
        light = rng.uniform(.66, 1.31)
        for y in range(y0 - 15, y0 + 16):
            for x in range(x0 - 15, x0 + 16):
                along = ((x - x0) * cos + (y - y0) * sin) / length
                cross = ((y - y0) * cos - (x - x0) * sin) / width
                if abs(along) + cross * cross < 1:
                    shading = light * (1 + .11 * along + .18 * max(0, 1 - 6 * abs(cross)))
                    color = [min(255, int(v * shading)) for v in (86, 115, 50)]
                    position = (y * size + x) * 4
                    data[position:position + 4] = bytes((*color, 255))
    return png(data, size)


def tree():
    rng = random.Random(65027)
    bark = finish("Zelkova bark", "625440", .92)
    dark_bark = finish("Shadowed young wood", "514635", .9)
    leaves = finish("Zelkova cutout foliage", "FFFFFF", .81)
    leaves.use_backface_culling = False
    inner_leaves = finish("Zelkova shaded foliage", "FFFFFF", .88)
    inner_shader = inner_leaves.node_tree.nodes.get("Principled BSDF")
    foliage_color = inner_leaves.node_tree.nodes.new("ShaderNodeVertexColor")
    foliage_color.layer_name = "Foliage tones"
    inner_leaves.node_tree.links.new(foliage_color.outputs["Color"], inner_shader.inputs["Base Color"])
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "zelkova-leaves.png"
        path.write_bytes(leaf_image(rng))
        image = bpy.data.images.load(str(path))
        image.pack()
    shader = leaves.node_tree.nodes.get("Principled BSDF")
    texture = leaves.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    leaves.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    leaves.node_tree.links.new(texture.outputs["Alpha"], shader.inputs["Alpha"])

    trunk = [(0, 0, 0), (.015, -.04, .96), (-.06, 0, 2.11), (-.1, .09, 3.15), (-.03, .10, 4.38)]
    radii = [.155, .123, .086, .062, .024]
    for i, (a, b) in enumerate(zip(trunk, trunk[1:])):
        tube("Tapered trunk", a, b, radii[i], radii[i + 1], bark, 9)
    for i in range(5):
        angle = i * math.tau / 5
        root = (math.cos(angle) * .30, math.sin(angle) * .30, .016)
        tube("Root flare", root, (0, 0, .26), .027, .09, bark, 6)

    cards, faces, uv = [], [], []
    canopy = [(1.10, .14, 3.64), (.57, .91, 3.91), (-.52, .82, 4.13),
              (-.98, .26, 4.11), (-.81, -.61, 3.88), (.16, -.81, 4.06),
              (.75, -.54, 4.36), (-.48, -.31, 4.66), (.36, .31, 4.68), (.00, .06, 4.96)]
    leaf_tones = [rgba(tone) for tone in ["3B4E25", "586D32", "62743A", "708342"]]
    for i, center in enumerate(canopy):
        start_z = 2.12 + .135 * i
        branch_mid = (center[0] * .53, center[1] * .53, (center[2] + start_z) / 2)
        tube("Ascending branch", (-.055, .035, start_z), branch_mid, .055 - .003 * i, .028, bark)
        tube("Outer branch", branch_mid, center, .028, .012, dark_bark, 6)
        # A shaded inner lobe keeps the canopy volume visible at distant mips.
        # Cutout shoots extend beyond the lobe and break its silhouette.
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=center)
        lobe = bpy.context.object
        lobe.name = "Irregular inner foliage"
        lobe.data.materials.append(inner_leaves)
        colors = lobe.data.color_attributes.new(name="Foliage tones", type="FLOAT_COLOR", domain="POINT")
        for vertex in lobe.data.vertices:
            x, y, z = vertex.co
            roughness = rng.uniform(.81, 1.17)
            vertex.co = (x * .64 * roughness, y * .60 * roughness, z * .43 * roughness)
            colors.data[vertex.index].color = leaf_tones[min(3, max(0, round(1.15 + z + rng.uniform(-1, 1))))]
        for polygon in lobe.data.polygons:
            polygon.use_smooth = True

        for _ in range(15):
            direction = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized()
            spread = rng.uniform(.7, 1.1)
            offset = Vector((direction.x * .56, direction.y * .59, direction.z * .48)) * spread
            normal = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.35, 1))).normalized()
            tangent = normal.cross(Vector((0, 1, 0))).normalized() * rng.uniform(.32, .52)
            bitangent = normal.cross(tangent).normalized() * rng.uniform(.24, .44)
            point = Vector(center) + offset
            first = len(cards)
            cards.extend([point - tangent - bitangent, point + tangent - bitangent,
                          point + tangent + bitangent, point - tangent + bitangent])
            faces.append(tuple(range(first, first + 4)))
            uv.extend([(0, 0), (1, 0), (1, 1), (0, 1)])
    object_mesh("Leaf shoots", cards, faces, leaves, uv)
    path = export("street-tree.glb")

    # Blender currently writes partially transparent nodes as BLEND. Export a
    # matching glTF cutout material to avoid unstable leaf ordering in WebGL.
    data = path.read_bytes()
    length, = struct.unpack_from("<I", data, 12)
    document = json.loads(data[20:20 + length])
    for material in document["materials"]:
        if material.get("name") == leaves.name:
            material.update(alphaMode="MASK", alphaCutoff=.37, doubleSided=True)
    encoded = json.dumps(document, separators=(",", ":")).encode("utf8")
    encoded += b" " * (-len(encoded) % 4)
    body = data[20 + length:]
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20 + len(encoded) + len(body), len(encoded), b"JSON")
                     + encoded + body)


def shell(name, profiles, material):
    vertices, faces = [], []
    for height, width, front, rear in profiles:
        vertices.extend([
            (-width * .73, -front, height), (width * .73, -front, height),
            (width, -front + .19, height), (width, -rear - .19, height),
            (width * .76, -rear, height), (-width * .76, -rear, height),
            (-width, -rear - .19, height), (-width, -front + .19, height),
        ])
    faces.append(tuple(reversed(range(8))))
    for i in range(len(profiles) - 1):
        for j in range(8):
            a = i * 8 + j
            b = i * 8 + (j + 1) % 8
            faces.append((a, b, b + 8, a + 8))
    faces.append(tuple(range(len(vertices) - 8, len(vertices))))
    item = object_mesh(name, vertices, faces, material)
    bpy.context.view_layer.objects.active = item
    bevel = item.modifiers.new("Panel edge", "BEVEL")
    bevel.width = .018
    bevel.segments = 2
    bpy.ops.object.modifier_apply(modifier=bevel.name)


def build_sedan():
    paint = finish("Satin titanium paint", "8D9DA5", .29, .56)
    glass = finish("Deep blue tinted glazing", "263942", .19, .52)
    rubber = finish("Tire and molded trim", "222526", .83)
    metal = finish("Brushed wheel alloy", "A1A8AB", .37, .70)
    lamp = finish("Warm clear headlamp", "E8E7DC", .22, .22, .16)
    tail = finish("Crimson tail lens", "A8313A", .20, .22, .05)
    plate = finish("Porcelain license panel", "DDDDD3", .55)

    shell("Lower chassis", [(.26, .67, 2.11, -2.13), (.52, .71, 2.30, -2.27),
                            (.64, .78, 2.32, -2.31)], paint)
    shell("Shoulder line", [(.60, .84, 2.32, -2.31), (.74, .93, 2.31, -2.29),
                           (.91, .90, 2.11, -2.22), (1.00, .83, 1.10, -1.73)], paint)
    shell("Glazed cabin", [(.995, .805, 1.14, -1.77), (1.14, .745, .91, -1.56),
                           (1.37, .673, .49, -.98)], glass)
    shell("Roof", [(1.365, .684, .50, -1.01), (1.425, .637, .37, -.88)], paint)

    for side in [-1, 1]:
        x = side * .921
        box("Rocker trim", (x * .92, 0, .365), (.10, 1.99, .09), paint, .022)
        box("Door break", (x * .966, .20, .794), (.012, .018, .23), rubber, .006)
        for y in [-.43, .69]:
            box("Door pull", (x * .978, y, .875), (.025, .185, .030), metal, .012)
        box("Quarter glass pillar", (side * .750, .14, 1.158), (.036, .085, .34), rubber, .011, .14)
        box("Mirror base", (x * .979, -.71, 1.073), (.105, .12, .065), rubber, .012)
        box("Side mirror", (side * 1.002, -.713, 1.107), (.224, .188, .105), paint, .030)
        box("Main headlight", (side * .59, -2.208, .819), (.54, .12, .12), lamp, .035)
        box("Front light accent", (side * .806, -2.23, .786), (.20, .11, .046), lamp, .013)
        box("Tail light", (side * .62, 2.231, .821), (.56, .106, .105), tail, .031)
        box("Lower rear reflector", (side * .72, 2.237, .495), (.235, .070, .035), tail, .008)
        for y in [-1.39, 1.39]:
            axis = (y, .336)
            tube("Road tire", (side * .710, *axis), (side * .935, *axis), .335, .335, rubber, 22)
            tube("Wheel rim", (side * .930, *axis), (side * .951, *axis), .228, .218, metal, 20)
            tube("Hub barrel", (side * .951, *axis), (side * .956, *axis), .179, .179, rubber, 16)
            for spoke in range(7):
                angle = math.tau * spoke / 7
                edge = (side * .968, y + math.cos(angle) * .195, .336 + math.sin(angle) * .195)
                tube("Alloy spoke", (side * .968, *axis), edge, .021, .027, metal, 4)
            tube("Center cap", (side * .950, *axis), (side * .978, *axis), .064, .057, metal, 10)

    box("Trapezoid grille inset", (0, -2.312, .690), (1.06, .074, .181), rubber, .032)
    for i in range(-5, 6):
        box("Narrow grille blade", (i * .079, -2.352, .688), (.029, .021, .144), metal, .005)
    box("Lower air intake", (0, -2.204, .475), (.98, .060, .106), rubber, .024)
    box("Rear diffuser", (0, 2.20, .358), (1.28, .092, .103), rubber, .026)
    box("Rear license panel", (0, 2.298, .649), (.414, .043, .126), plate, .012)
    box("Front license panel", (0, -2.378, .597), (.404, .032, .105), plate, .012)
    box("Rear light bridge", (0, 2.24, .853), (.93, .054, .033), tail, .010)


def sedan():
    build_sedan()
    export("parked-sedan.glb")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for asset in (bench, tree, sedan):
        reset()
        asset()
