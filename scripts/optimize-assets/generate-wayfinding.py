"""Rasterize original Gangnam wayfinding illustrations using Pillow and Noto Sans CJK KR."""

import argparse
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


DESTINATIONS = [
    ("역삼역", "Yeoksam Stn", "테헤란로"),
    ("교대역", "Seoul Nat’l Univ. of Education Stn", "서초대로"),
    ("신논현역", "Sinnonhyeon Stn", "강남대로"),
    ("양재역", "Yangjae Stn", "강남대로"),
]
WHITE = "#f8fbf6"
GREEN = "#176340"
DARK_GREEN = "#124939"
BLUE = "#164e86"
TILE = (512, 256)


def generate(destination, font_file):
    @lru_cache(maxsize=None)
    def font(size):
        return ImageFont.truetype(font_file, size, index=1 if font_file.endswith(".ttc") else 0)

    def label(pen, text, position, size, color, width=450, bold=False):
        while pen.textlength(text, font=font(size)) > width:
            size -= 1
        pen.text(position, text, font=font(size), anchor="mm", fill=color,
                 stroke_width=1 if bold else 0, stroke_fill=color)

    def road(stop, english, street):
        tile = Image.new("RGB", TILE, GREEN)
        pen = ImageDraw.Draw(tile)
        pen.rounded_rectangle((12, 12, 499, 243), radius=10, outline=WHITE, width=5)
        pen.polygon([(111, 48), (156, 104), (126, 104), (126, 198),
                     (96, 198), (96, 104), (66, 104)], fill=WHITE)
        label(pen, stop, (330, 83), 59, WHITE, 302, True)
        label(pen, english, (330, 137), 28, WHITE, 302)
        pen.rounded_rectangle((252, 163, 408, 212), radius=6, fill=DARK_GREEN)
        label(pen, street, (330, 185), 31, WHITE, 146)
        return tile

    station = Image.new("RGB", TILE, WHITE)
    pen = ImageDraw.Draw(station)
    pen.rounded_rectangle((12, 12, 499, 243), radius=10, outline=GREEN, width=5)
    pen.rectangle((15, 193, 496, 239), fill=GREEN)
    pen.ellipse((363, 60, 461, 158), fill=GREEN)
    label(pen, "강남역", (189, 86), 73, DARK_GREEN, 306, True)
    label(pen, "Gangnam", (189, 146), 40, DARK_GREEN, 306)
    label(pen, "222", (412, 107), 37, WHITE, 76, True)
    label(pen, "2호선  ·  Line 2", (256, 215), 29, WHITE, 410)

    bus = Image.new("RGB", TILE, BLUE)
    pen = ImageDraw.Draw(bus)
    pen.rounded_rectangle((12, 12, 499, 243), radius=10, outline=WHITE, width=5)
    label(pen, "버스전용", (256, 97), 78, WHITE, 436, True)
    label(pen, "BUS ONLY", (256, 176), 47, WHITE, 436, True)

    atlas = Image.new("RGB", (1024, 1024), DARK_GREEN)
    for i, tile in enumerate([station, *(road(*labels) for labels in DESTINATIONS), bus]):
        atlas.paste(tile, ((i % 2) * TILE[0], (i // 2) * TILE[1]))
    destination.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(destination, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", default="/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[2]
                        / "public/assets/textures/gangnam-wayfinding.png")
    options = parser.parse_args()
    generate(options.output, options.font)
