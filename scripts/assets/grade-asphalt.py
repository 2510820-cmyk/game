"""Derive neutral road aggregate from the tracked Poly Haven CC0 albedo sheets."""
from pathlib import Path
from PIL import Image, ImageEnhance

directory = Path(__file__).resolve().parents[2] / 'public/assets/textures/seocho'
for size in [512, 1024]:
    source = Image.open(directory / f'worn_asphalt-Diffuse-{size}.webp').convert('RGB')
    aggregate = ImageEnhance.Color(source).enhance(.16)
    # Bring the scanned brown aggregate into the value range of weathered grey asphalt.
    lut = [round(min(255, (i / 255) ** .85 * 265)) for i in range(256)]
    aggregate.point(lut * 3).save(directory / f'worn_asphalt-neutral-{size}.webp', quality=92, method=6)
