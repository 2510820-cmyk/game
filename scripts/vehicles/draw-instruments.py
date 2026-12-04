"""Draw the original 1024 x 512 dual instrument atlas. Requires Pillow and DejaVu Sans."""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

image = Image.new("RGB", (1024, 512), "#0d1418")
draw = ImageDraw.Draw(image)
font = ImageFont.truetype("DejaVuSans.ttf", 40)
small = ImageFont.truetype("DejaVuSans.ttf", 28)
for index, (end, count, unit) in enumerate([(200, 10, "km/h"), (8, 8, "x1000 rpm")]):
    cx, cy = 256 + 512 * index, 256
    for radius, color in [(249, "#666e71"), (241, "#20282d"), (233, "#11191e")]:
        draw.ellipse((cx-radius, cy-radius, cx+radius, cy+radius), fill=color)
    for i in range(count * 4 + 1):
        angle = math.radians(-125 + 250 * i / (count * 4))
        def point(r):
            return (cx + r * math.sin(angle), cy - r * math.cos(angle))
        major = i % 4 == 0
        color = "#ff805f" if index and i >= 26 else "#eaf3eb"
        draw.line((point(224), point(190 if major else 208)), fill=color, width=7 if major else 4)
        if major:
            draw.text(point(157), str(round(end * i / (count * 4))), font=font, anchor="mm", fill=color)
    draw.text((cx,cy+95),unit,font=small,anchor="mm",fill="#b8d5ce")
    draw.ellipse((cx-13,cy-13,cx+13,cy+13),fill="#7e8584")
image.save(Path(__file__).with_name("touring-instruments.png"),optimize=True)
