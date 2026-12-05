"""Summarize matched game captures and raw WebGL submissions; never synthesize views."""
import json
from math import ceil
from pathlib import Path
from statistics import mean, median
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]/'docs/visual/phase-2-5-4-v/v3'
def load(name):
    return json.loads((ROOT/name/'report.json').read_text())

def sheet(filename, views):
    tile_width = 640
    sheet = Image.new('RGB',(tile_width*2, (360+28)*len(views)), (26,31,36))
    draw = ImageDraw.Draw(sheet)
    for row, name in enumerate(views):
        for col, version in enumerate(('before','after')):
            with Image.open(ROOT/version/(name+'.jpg')) as photo:
                photo.thumbnail((tile_width,360),Image.Resampling.LANCZOS)
                x,y=col*tile_width,row*388
                sheet.paste(photo,(x,y+26))
                draw.text((x+10,y+7),f'{version.upper()}   {name}',fill='white')
    sheet.save(ROOT/filename,quality=92)

def road_edges(path):
    # Fixed in the archived 900x504 overhead capture. Both patches are on
    # approaches between the zebra crossings, away from the facade and kerb.
    with Image.open(path) as photo:
        assert photo.size == (900,504)
        gray = np.asarray(photo.convert('L'),dtype=float)
    values=[]
    for left,top,right,bottom in [(425,198,443,217),(531,204,550,220)]:
        brightness=np.mean(gray[top:bottom,left:right],axis=1)
        values.extend(np.abs(np.diff(brightness)).tolist())
    return dict(meanRowContrast=round(mean(values),2),peakRowContrast=round(max(values),2))

before,after=load('before'),load('after')
assert before['photos']==after['photos'] and before['resolution']==after['resolution']
assert before['quality']==after['quality']=='balanced'
rows=[]
for mode in ('walk','run','drive','drone-overhead'):
    for label,record in [('before',before),('after',after)]:
        frames=record['stages'][mode]['frames']
        ms=sorted(f['ms'] for f in frames)
        rows.append(dict(stage=mode,version=label,n=len(frames),fps=round(1000/mean(ms),2),
                         meanDraws=round(mean(f['calls'] for f in frames),1),
                         meanShadowDraws=round(mean(f['shadows'] for f in frames),1),
                         medianTriangles=round(median(f['triangles'] for f in frames)),
                         p95Ms=round(ms[ceil(.95*len(ms))-1],1),
                         cpuMs=round(median(f['cpuMs'] for f in frames),2)))
summary=dict(baseline='cbf742a',implementation='c5f3761',backend=after['backend'],browser=after['browser'],
             resolution=after['resolution'],software=True,measurements=rows,
             roadRowContrast={label:road_edges(ROOT/label/'overhead.jpg') for label in ('before','after')})
(ROOT/'comparison.json').write_text(json.dumps(summary,indent=2)+'\n')
sheet('street-comparison.jpg',['junction','retail','eye','lanes','drive'])
sheet('altitude-comparison.jpg',['above40','above120','overhead','overheadDrift','drone-walk'])
print(json.dumps(summary,indent=2))
