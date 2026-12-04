"""Bake original sky lighting and a fixed OSM-based reflection at Gangnam junction."""

from json import loads
from math import cos, exp, floor, frexp, pi, sin, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "public/assets/textures"
SUN = (-0.42, 0.78, -0.465)
VIEW_HEIGHT = 6.0


def sky(x, y, z):
    horizon = exp(-abs(y) * 5.6)
    sun_angle = max(0, sum(a * b for a, b in zip((x, y, z), SUN)))
    glow = .47 * sun_angle ** 16 + 3.10 * sun_angle ** 150
    if y < 0:
        return tuple(base + haze * horizon for base, haze in zip((.105, .10, .085), (.22, .25, .28)))

    # Broad, softly varying cloud bands share the color of the visible sky.
    clouds = sin(8 * x + 4 * z) * sin(12 * z + 8 * y)
    clouds = max(0, clouds - .30) * (.26 + .23 * y)
    return (
        .20 + .48 * horizon + glow + clouds,
        .32 + .44 * horizon + .72 * glow + clouds,
        .51 + .35 * horizon + .43 * glow + clouds,
    )


def buildings():
    by_id = {}
    for filename in (ROOT / "public/world/chunks").glob("*.json"):
        chunk = loads(filename.read_text())
        for entry in chunk["buildings"] + chunk.get("backgroundBuildings", []):
            by_id[entry["id"]] = entry
    return by_id.values()


def ray_crossings(corners, dx, dz, origin):
    for a, b in zip(corners, corners[1:] + corners[:1]):
        sx, sz = b[0] - a[0], b[1] - a[1]
        det = dx * sz - dz * sx
        if abs(det) < 1e-5:
            continue
        x, z = a[0] - origin[0], a[1] - origin[1]
        distance = (x * sz - z * sx) / det
        along = (x * dz - z * dx) / det
        if 2 < distance < 235 and 0 <= along <= 1:
            yield distance, along, (sx, sz)


def skyline_columns(width, origin, heading_offset=0):
    entries = list(buildings())
    columns = []
    for j in range(width):
        theta = (j + .5) * 2 * pi / width + heading_offset
        dx, dz = cos(theta), sin(theta)
        hits = []
        for entry in entries:
            corners = entry["footprint"]
            hit = min(ray_crossings(corners, dx, dz, origin), default=None)
            if hit is None:
                continue
            distance, along, tangent = hit
            if entry["height"] <= 2:
                continue
            material = sum(entry["id"].encode()) % 5
            facade = ((.30, .38, .43), (.40, .37, .30), (.23, .30, .34),
                      (.35, .40, .41), (.35, .34, .31))[material]
            sun = abs(SUN[0] * tangent[1] - SUN[2] * tangent[0]) / max(sqrt(tangent[0] ** 2 + tangent[1] ** 2), 0.1)
            rhythm = (along * sqrt(tangent[0] ** 2 + tangent[1] ** 2) / 2.4) % 1
            hits.append((distance, entry["height"], facade, sun, rhythm))
        columns.append(sorted(hits))
    return columns


def reflected_color(base, altitude, column, eye_height, street):
    for distance, height, facade, sun, rhythm in column:
        hit_height = eye_height + distance * altitude
        if not 0 <= hit_height <= height:
            continue
        floor_edge = hit_height / 3.6 - floor(hit_height / 3.6)
        mullion = .095 if rhythm < .11 or floor_edge < .12 else 0
        if street:
            # Glazing sees sky above the cornice; soffits and recessed storefronts
            # interrupt the vertical streaks at driver height.
            if hit_height < 4.8:
                facade = (.10, .15, .17) if rhythm > .15 else (.42, .39, .34)
                if 3.6 < hit_height < 4.05:
                    facade = (.54, .34, .19)
            elif rhythm > .13 and floor_edge > .2:
                facade = tuple(.37*c + .34*s for c,s in zip(facade,base))
        haze = min(.46, distance / 400)
        return tuple((c * (.56 + .54 * sun) + mullion) * (1 - haze) + b * haze
                     for c, b in zip(facade, base))
    return base


def rgbe(rgb):
    maximum = max(rgb)
    mantissa, exponent = frexp(maximum)
    gain = mantissa * 256 / maximum
    return tuple(min(255, int(channel * gain)) for channel in rgb) + (exponent + 128,)


def write_hdr(path, width, height, columns=None, street=False):
    heading_offset = -pi if street else 0
    with path.open("wb") as out:
        out.write(f"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {height} +X {width}\n".encode())
        for i in range(height):
            phi = (i + .5) * pi / height
            rise = cos(phi)
            radius = sin(phi)
            pixels = []
            for j in range(width):
                theta = (j + .5) * 2 * pi / width + heading_offset
                current = sky(cos(theta) * radius, rise, sin(theta) * radius)
                if columns is not None:
                    current = reflected_color(current, rise / max(radius, 1e-5), columns[j], 1.5 if street else VIEW_HEIGHT, street)
                pixels.append(rgbe(current))
            out.write(bytes((2, 2, width >> 8, width & 255)))
            for channel in zip(*pixels):
                for start in range(0, width, 128):
                    block = channel[start:start + 128]
                    out.write(bytes((len(block),)) + bytes(block))


write_hdr(OUTPUT / "gangnam-afternoon.hdr", 256, 128)
for suffix, origin in (("", (0, 0)), ("-west", (-89, -28)), ("-east", (72, 27))):
    write_hdr(OUTPUT / f"gangnam-reflections{suffix}.hdr", 512, 256, skyline_columns(512, origin))

# Babylon equirectangular zero longitude (+X) is halfway across the image.
write_hdr(OUTPUT / 'seocho-driver.hdr', 512, 256, skyline_columns(512, (-93,-43), -pi), street=True)
