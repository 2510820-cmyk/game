"""Bake four licensed 2K Poly Haven panoramas onto walk-by display rooms.
Usage: /usr/bin/python3 scripts/assets/seocho-interiors.py DIRECTORY_WITH_HDR_FILES
"""
from pathlib import Path
import subprocess
import sys
import numpy as np
from PIL import Image

sources = [('comfy_cafe', 195), ('reading_room', 83), ('newman_lobby', 215), ('decor_shop', 10)]
atlas = Image.new('RGB', (2048, 2048))
# Six guard texels replicate each face edge through the first mip levels.
axis = np.clip((np.arange(512) - 6 + .5) / 500, 0, 1) * 2 - 1
x, y = np.meshgrid(axis, -axis)
one = np.ones_like(x)
for row, (name, angle) in enumerate(sources):
    source = Path(sys.argv[1]) / (name + '.hdr')
    raw = subprocess.check_output(['magick',str(source),'-define','quantum:format=floating-point',
                                   '-depth','32','-endian','LSB','rgb:-'])
    frame = np.frombuffer(raw, '<f4').reshape(1024, 2048, 3)
    ev = .32 / max(.001, np.median(frame @ [.2126,.7152,.0722]))
    for column, (dx, dy, dz) in enumerate([(x,y,one),(-one,y,x),(one,y,-x),(x,one,-y)]):
        u = (np.arctan2(dx,dz)/(2*np.pi) + angle/360) % 1
        v = .5 - np.arctan2(dy,np.hypot(dx,dz))/np.pi
        rgb = np.maximum(0,frame[(v*1023).astype(int),(u*2047).astype(int)]) * ev
        rgb = (rgb / (1 + rgb)) ** (1/2.2)
        atlas.paste(Image.fromarray((255*rgb).astype('uint8')), (512*column,512*row))
for size in (512,1024,2048):
    atlas.resize((size,size),Image.Resampling.LANCZOS).save(
        f'public/assets/textures/seocho/display-rooms-{size}.webp',quality=87,method=6)
