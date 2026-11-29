"""Prepare resized WebP derivatives of the Poly Haven CC0 façade scans."""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from json import loads
from pathlib import Path
from subprocess import check_output

from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / "public/assets/textures/facades"
SOURCES = {
    "concrete": "concrete_wall_008",
    "granite": "granite_tile_03",
    "brick": "brick_wall_07",
    "painted-metal": "blue_metal_plate",
}
CHANNELS = {"color": "Diffuse", "normal": "nor_gl", "orm": "arm"}


def fetch(url):
    return check_output(["curl", "-fLsS", "--retry", "2", "--max-time", "55", url])


def prepare(item):
    kind, asset = item
    source = loads(fetch(f"https://api.polyhaven.com/files/{asset}"))
    directory = OUTPUT / kind
    directory.mkdir(parents=True, exist_ok=True)
    for channel, key in CHANNELS.items():
        variants = source[key]["2k"]
        file = variants.get("png") or variants["jpg"]
        image = Image.open(BytesIO(fetch(file["url"]))).convert("RGB")
        for width in (512, 1024, 2048):
            resized = image.resize((width, width), Image.Resampling.LANCZOS)
            resized.save(directory / f"{channel}-{width}.webp", quality=92 if channel != "color" else 84,
                         exact=True, method=5)
    print(f"{kind} from {asset}", flush=True)


with ThreadPoolExecutor(max_workers=4) as workers:
    list(workers.map(prepare, SOURCES.items()))
