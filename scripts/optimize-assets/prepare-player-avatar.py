"""Prepare the CC0 Innerscene Sam locomotion GLB for the game.

Input is the GLB from the original source linked in docs/ASSETS.md. Repacking
preserves skinning, scale, normals and cubic animation data. Requires Pillow.
"""
from argparse import ArgumentParser
from io import BytesIO
import json
from pathlib import Path
import struct

from PIL import Image

ACTIVE_CLIPS = {"Idle_Standing", "Walk_Brisk", "Jog", "Run"}
MAX_IMAGE_SIZE = (1024, 1024)
IMAGE_LIMITS = {"brown_eye": 256, "teeth": 256, "short01_diffuse": 512,
                "shoes01_normal": 512, "shoes01_diffuse": 512}


def read_glb(source):
    data = source.read_bytes()
    magic, version, _ = struct.unpack_from("<4sII", data)
    json_length, json_type = struct.unpack_from("<I4s", data, 12)
    binary_length, binary_type = struct.unpack_from("<I4s", data, 20 + json_length)
    if (magic, version, json_type, binary_type) != (b"glTF", 2, b"JSON", b"BIN\0"):
        raise ValueError("Expected one JSON chunk and one binary chunk in a glTF 2.0 container")
    start = 28 + json_length
    return json.loads(data[20:20 + json_length]), data[start:start + binary_length]


def shrink_texture(source, name):
    with Image.open(BytesIO(source)) as image:
        limit = IMAGE_LIMITS.get(name)
        image.thumbnail((limit, limit) if limit else MAX_IMAGE_SIZE, Image.Resampling.LANCZOS)
        output = BytesIO()
        if image.mode == "RGBA" and image.getchannel("A").getextrema()[0] < 255:
            image.save(output, format="PNG", optimize=True)
            return output.getvalue(), "image/png"
        image.convert("RGB").save(output, format="JPEG", quality=91, subsampling=0, optimize=True)
        return output.getvalue(), "image/jpeg"


def prepare(source, destination):
    model, original = read_glb(source)
    model["animations"] = [clip for clip in model["animations"] if clip["name"] in ACTIVE_CLIPS]
    if {clip["name"] for clip in model["animations"]} != ACTIVE_CLIPS:
        raise ValueError("Unexpected source animation collection")

    phone_node = next(i for i, node in enumerate(model["nodes"]) if node.get("name") == "Phone")
    phone = model["nodes"][phone_node]
    phone_mesh = phone.pop("mesh")
    phone.pop("skin")
    for node in model["nodes"]:
        if phone_node in node.get("children", []):
            node["children"].remove(phone_node)
        if node.get("mesh", -1) > phone_mesh:
            node["mesh"] -= 1
    model["meshes"].pop(phone_mesh)

    referenced = []
    for mesh in model["meshes"]:
        for primitive in mesh["primitives"]:
            referenced.append((primitive, "indices"))
            referenced.extend((primitive["attributes"], name) for name in primitive["attributes"])
    referenced.extend((skin, "inverseBindMatrices") for skin in model["skins"])
    for clip in model["animations"]:
        for sampler in clip["samplers"]:
            referenced.extend([(sampler, "input"), (sampler, "output")])

    accessor_indices = {original: i for i, original in enumerate(sorted({
        value[key] for value, key in referenced
    }))}
    model["accessors"] = [model["accessors"][i] for i in accessor_indices]
    for value, key in referenced:
        value[key] = accessor_indices[value[key]]

    views = model["bufferViews"]
    binary = bytearray()
    compact_views = []
    image_views = {image["bufferView"]: image for image in model["images"]}
    view_indices = {}
    for index in sorted({accessor["bufferView"] for accessor in model["accessors"]} | image_views.keys()):
        view = views[index]
        offset = view.get("byteOffset", 0)
        payload = original[offset:offset + view["byteLength"]]
        if index in image_views:
            image = image_views[index]
            payload, image["mimeType"] = shrink_texture(payload, image.get("name"))
        binary.extend(b"\0" * (-len(binary) % 4))
        view_indices[index] = len(compact_views)
        compact_views.append({**view, "byteOffset": len(binary), "byteLength": len(payload)})
        binary.extend(payload)
    for value in [*model["accessors"], *model["images"]]:
        value["bufferView"] = view_indices[value["bufferView"]]
    model["bufferViews"] = compact_views
    model["buffers"][0]["byteLength"] = len(binary)
    binary.extend(b"\0" * (-len(binary) % 4))

    metadata = json.dumps(model, separators=(",", ":")).encode()
    metadata += b" " * (-len(metadata) % 4)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("wb") as output:
        output.write(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(metadata) + len(binary), len(metadata), b"JSON"))
        output.write(metadata)
        output.write(struct.pack("<I4s", len(binary), b"BIN\0"))
        output.write(binary)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    arguments = parser.parse_args()
    prepare(arguments.source, arguments.destination)
