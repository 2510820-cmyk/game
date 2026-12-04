"""Bake CC0 scans into normal/ARM/albedo WebP pairs. Verify the upstream bytes before use."""
import hashlib
import io
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen, Request
from PIL import Image

OUT = Path("public/assets/textures/seocho")
OUT.mkdir(parents=True, exist_ok=True)

def fetch(url):
    return urlopen(Request(url, headers={"User-Agent":"SEOUL-GANGNAM-asset-build/1.0"}), timeout=60).read()

def surface(asset):
    files = json.loads(fetch("https://api.polyhaven.com/files/" + asset))
    for channel in ["Diffuse", "nor_gl", "arm"]:
        entry = files[channel]["1k"]["jpg"]
        source = fetch(entry["url"])
        assert hashlib.md5(source).hexdigest() == entry["md5"]
        img = Image.open(io.BytesIO(source)).convert("RGB")
        for size in [512, 1024]:
            img.resize((size,size), Image.Resampling.LANCZOS).save(
                OUT / f"{asset}-{channel}-{size}.webp", quality=89, method=6)

with ThreadPoolExecutor(3) as pool:
    list(pool.map(surface, ["rectangular_paving", "worn_asphalt", "japanese_zelkova_bark"]))
