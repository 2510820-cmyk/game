"""Compare production captures against archived v5 evidence on matching poses."""
import json
import math
import statistics
from pathlib import Path
from PIL import Image, ImageDraw

district = Path('docs/visual/phase-2-5-4-v')
previous = district / 'v4-v5'
current = district / 'v6'

def read(path):
    return json.loads(path.read_text())

def metrics(rows):
    times = sorted(row['ms'] for row in rows)
    n = len(times)
    return dict(frames=n, fps=round(1000/statistics.mean(times), 3),
                low1pctFps=round(1000/statistics.mean(times[-math.ceil(n*.01):]), 3),
                meanMs=round(statistics.mean(times), 2),
                p95Ms=round(times[math.ceil(n*.95)-1], 2),
                p99Ms=round(times[math.ceil(n*.99)-1], 2),
                draws=round(statistics.mean(row.get('calls',row.get('drawCalls')) for row in rows), 2))

result = {}
for name, before, after, stages in [
    ('drive', previous/'release-drive/profile.json', current/'drive/profile.json', ['moving']),
    ('movement', previous/'release-movement/report.json', current/'movement/report.json',
     ['walk','run','idle','rotate','drone-overhead']),
    *((tier,previous/f'tier-{tier}/report.json',current/tier/'report.json',['drive']) for tier in ['high','ultra'])
]:
    if not after.exists(): continue
    a,b = read(before),read(after)
    for key in ('browser','quality','actual','backend','size','resolution','software'):
        if key in a: assert a[key]==b[key],(key,a[key],b[key])
    result[name] = {}
    for stage in stages:
        def frames(capture):
            return capture[stage] if stage=='moving' else capture['stages'][stage]['frames']
        left,right = frames(a),frames(b)
        assert len(left)==len(right)
        result[name][stage] = {'v5':metrics(left),'v6':metrics(right)}
(current/'performance.json').write_text(json.dumps(result,indent=2)+'\n')

pose_report = current/'balanced/report.json'
if pose_report.exists():
    a,b = read(previous/'release-balanced/report.json'),read(pose_report)
    labels = [('eye','Pedestrian'),('retail','Storefront'),('junction','Intersection'),('lanes','Approach lanes'),('overhead','265 m')]
    sheet=Image.new('RGB',(1200,366*len(labels)),(26,29,31))
    pen=ImageDraw.Draw(sheet)
    for row,(pose,label) in enumerate(labels):
        assert a['photos'][pose]==b['photos'][pose]
        for col,(folder,version) in enumerate([(previous/'release-balanced','v5'),(current/'balanced','v6')]):
            with Image.open(folder/(pose+'.jpg')) as shot:
                shot.thumbnail((600,336))
                sheet.paste(shot,(col*600,row*366+26))
            pen.text((col*600+8,row*366+5),version+'   '+label,fill='white')
    sheet.save(current/'comparison.jpg',quality=91)

before = current/'portico-v5'
after = current/'portico-v6'
if (before/'report.json').exists() and (after/'report.json').exists():
    views=read(before/'report.json')['photos']
    assert views==read(after/'report.json')['photos']
    assert set(views)=={'front','oblique'}
    sheet=Image.new('RGB',(1400,len(views)*420),(26,29,31))
    pen=ImageDraw.Draw(sheet)
    for row,view in enumerate(views):
        for col,folder in enumerate((before,after)):
            with Image.open(folder/(view+'.jpg')) as image:
                image.thumbnail((700,392))
                sheet.paste(image,(col*700,row*420+24))
            pen.text((col*700+8,row*420+5),f'v{5+col}  Seocho lobby / {view}',fill='white')
    sheet.save(current/'portico-comparison.jpg',quality=92)
