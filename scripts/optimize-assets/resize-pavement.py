"""Generate 512px mobile asphalt textures from the checked-in Poly Haven maps."""
from pathlib import Path
from math import hypot

from PIL import Image

root = Path(__file__).resolve().parents[2]
textures = root / "public" / "assets" / "textures" / "pavement"

for kind in ("diff", "nor_gl", "rough"):
    with Image.open(textures / f"asphalt_01_{kind}_1k.jpg") as source:
        image = source.resize((512, 512), Image.Resampling.LANCZOS)
    if kind == "nor_gl":
        # Filtering shortens tangent-space normals. Restore unit length before storage.
        def normalized(color):
            x, y, z = (component / 127.5 - 1 for component in color)
            magnitude = hypot(x, y, z)
            if magnitude <= .001:
                return (128, 128, 255)
            return tuple(round((component / magnitude + 1) * 127.5) for component in (x, y, z))

        pixels = image.load()
        image.putdata([normalized(pixels[x, y]) for y in range(image.height) for x in range(image.width)])
    image.save(textures / f"asphalt_01_{kind}_512.jpg", quality=88, subsampling=0, optimize=True)
