"""Generate the project's original, procedural RGBE environment lighting."""

from math import cos, exp, frexp, pi, sin
from pathlib import Path

WIDTH, HEIGHT = 256, 128
SUN = (-0.40, 0.53, -0.74)
path = Path(__file__).resolve().parents[2] / "public/assets/textures/gangnam-afternoon.hdr"


def sample(x, y, z):
    rise = max(y, 0)
    horizon = exp(-abs(y) * 5.5)
    sun_angle = max(0, x * SUN[0] + y * SUN[1] + z * SUN[2])
    glow = .58 * sun_angle ** 16 + 2.8 * sun_angle ** 140
    if y < 0:
        return tuple(v + tint * horizon for v, tint in zip((.08, .09, .10), (.23, .26, .30)))
    return (
        .22 + .48 * horizon + .98 * glow,
        .34 + .42 * horizon + .67 * glow,
        .50 + .35 * horizon + .40 * glow + rise * .12,
    )


def rgbe(rgb):
    mantissa, exponent = frexp(max(rgb))
    gain = mantissa * 256 / max(rgb)
    return tuple(min(255, int(channel * gain)) for channel in rgb) + (exponent + 128,)


with path.open("wb") as out:
    out.write(f"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {HEIGHT} +X {WIDTH}\n".encode())
    for i in range(HEIGHT):
        phi = (i + .5) * pi / HEIGHT
        pixels = []
        for j in range(WIDTH):
            theta = (j + .5) * 2 * pi / WIDTH
            pixels.append(rgbe(sample(cos(theta) * sin(phi), cos(phi), sin(theta) * sin(phi))))
        out.write(bytes((2, 2, WIDTH >> 8, WIDTH & 255)))
        for channel in zip(*pixels):
            for start in range(0, WIDTH, 128):
                block = channel[start:start + 128]
                out.write(bytes((len(block),)) + bytes(block))
