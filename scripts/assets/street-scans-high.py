"""Build the close-range PC street maps from the 2K Poly Haven CC0 masters."""
from pathlib import Path
from io import BytesIO
import hashlib
import json
from urllib.request import urlopen, Request
from PIL import Image, ImageEnhance

output = Path(__file__).resolve().parents[2] / "public/assets/textures/seocho"

def fetch(url):
    return urlopen(Request(url, headers={"User-Agent": "Gangnam asset preparation"}),timeout=50).read()

for scan in ["worn_asphalt","rectangular_paving"]:
    source = json.loads(fetch("https://api.polyhaven.com/files/" + scan))
    for channel in ["Diffuse","nor_gl","arm"]:
        entry = source[channel]["2k"]["jpg"]
        raw = fetch(entry["url"])
        assert hashlib.md5(raw).hexdigest() == entry["md5"]
        tex = Image.open(BytesIO(raw)).convert("RGB")
        assert tex.width >= 2048
        if scan == "worn_asphalt" and channel == "Diffuse":
            tex = ImageEnhance.Color(tex).enhance(.16)
            lut = [round(min(255,(i/255)**.85*265)) for i in range(256)]
            tex = tex.point(lut*3)
            channel = "neutral"
        tex.save(output/f"{scan}-{channel}-2048.webp",quality=90,method=5)
        print(entry["md5"],entry["url"],flush=True)
