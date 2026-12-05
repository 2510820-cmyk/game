"""Pack the licensed six-storey facade sheets for near and distant office elevations."""
from pathlib import Path
from hashlib import sha256
from io import BytesIO
from urllib.request import urlopen
from zipfile import ZipFile
from PIL import Image
import sys

hashes = {
    "Facade006": "ec17fb47c7983bb0b0075ed2762c9e68662cc8ec5e5e01b806033c41153f6a12",
    "Facade018A": "8cee41a9b44f031bdfb1820e8824ca90d9d329256fb1e0267d12b8dd61aedf0b",
    "Facade019A": "2611cfe664651230c9f8d028e7ce6b310894d4f2b72ce6133c53c5d48392eb69",
}
for name, expected in hashes.items():
    archive = (Path(sys.argv[1]) / (name + ".zip")).read_bytes() if len(sys.argv)>1 else urlopen(
        "https://ambientcg.com/get?file=" + name + "_2K-JPG.zip",timeout=90).read()
    if sha256(archive).hexdigest() != expected:
        raise ValueError(name + " source checksum mismatch")
    dest = Path("public/assets/textures/seocho") / name
    dest.mkdir(exist_ok=True)
    with ZipFile(BytesIO(archive)) as bundle:
        def channel(key):
            return Image.open(BytesIO(bundle.read(f"{name}_2K-JPG_{key}.jpg")))
        roughness = channel("Roughness").convert("L")
        ao = Image.new("L", roughness.size, 255) if name == "Facade006" else channel("AmbientOcclusion").convert("L")
        orm = Image.merge("RGB", (ao, roughness, channel("Metalness").convert("L")))
        for key, source in [("color",channel("Color")),("normal",channel("NormalGL")),("orm",orm)]:
            for width in [512,1024,2048]:
                source.resize((width,width),Image.Resampling.LANCZOS).save(dest/f"{key}-{width}.webp",quality=88)
