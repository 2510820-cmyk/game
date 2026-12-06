"""Derive comparable frame summaries and pose-matched contact sheets from engine captures."""
import json
import math
import statistics
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root=Path('docs/visual/phase-2-5-4-v/v4-v5')
def summary(frames):
    times=sorted(f['ms'] for f in frames)
    tail=times[-max(1,math.ceil(len(times)*.01)):]
    def avg(key):
        values=[f[key] for f in frames if f.get(key) is not None]
        return round(statistics.mean(values),3) if values else None
    return dict(frames=len(times),avgMs=avg('ms'),fps=round(1000/statistics.mean(times),3),
                low1pctFps=round(1000/statistics.mean(tail),3),
                p95Ms=times[math.ceil(len(times)*.95)-1],p99Ms=times[math.ceil(len(times)*.99)-1],
                draws=avg('calls'),shadowDraws=avg('shadowCalls'),submittedTriangles=avg('triangles'),
                peakSpeedMs=max(f['speed'] for f in frames),cpuMs=avg('cpuMs'),gpuMs=avg('gpuMs'),
                vehiclePhysicsMs=avg('vehiclePhysicsMs'),pedestriansMs=avg('streetLifeMs'),
                audioMs=avg('audioMs'),renderTargetsMs=avg('targetsMs'),heapBytes=avg('heap'))
reports={}
for folder,commit in [('v3-drive','c5f37611efb9bb1121c40faa84c6983c9c27a43f'),
                      ('v5-drive','0f4147b'),('release-drive','7580cfca635046573eeea0116ad2927e045620f9')]:
    source=root/folder/'profile.json'
    if source.exists():
        data=json.loads(source.read_text())
        if not data.get('moving'):continue
        reports[folder]=dict(gameCommit=commit,browser=data['browser'],software=data['software'],
            backend=data['actual'],resolution=data['size'],quality=data['quality'],errors=data['errors'],
            sections={stage:summary(data[stage]) for stage in ['stationary','moving']})
(root/'frames.json').write_text(json.dumps(reports,indent=2)+'\n')
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18)
pairs=[('v3-drive','release-drive','parked','Drive start'),('v3-poses','release-balanced','eye','Pedestrian'),
       ('v3-poses','release-balanced','retail','Shop windows'),('v3-poses','release-balanced','overhead','265 m overview')]
rows=[]
for before,after,key,label in pairs:
    paths=[root/x/(key+'.jpg') for x in (before,after)]
    if not all(p.exists() for p in paths):continue
    row=Image.new('RGB',(1200,370),(28,32,36));pen=ImageDraw.Draw(row)
    for i,path in enumerate(paths):
        pic=Image.open(path).convert('RGB');pic.thumbnail((600,336),Image.Resampling.LANCZOS)
        row.paste(pic,(600*i,32))
        pen.text((600*i+12,4),('v3' if i==0 else 'v5')+'  /  '+label,fill='#f0f2f3',font=font)
    rows.append(row)
if rows:
    image=Image.new('RGB',(1200,len(rows)*370))
    for i,row in enumerate(rows):image.paste(row,(0,i*370))
    image.save(root/'comparison.jpg',quality=91)

# Profile with the same driver, seed, sample count, camera and viewport on all tiers.
tiers={}
for tier in ('balanced','high','ultra'):
    path=root/('tier-'+tier)/'report.json'
    if not path.exists():continue
    run=json.loads(path.read_text())
    drive=run.get('stages',{}).get('drive')
    if not drive:continue
    samples=drive['frames']
    samples=[dict(f, calls=f.get('calls',f.get('drawCalls')),
                  shadowCalls=f.get('shadows'), speed=float(drive['state']['carSpeed'])) for f in samples]
    metrics=summary(samples)
    # The HUD exposes vehicle speed at the end of this capture, not the peak.
    metrics['endSpeedMs']=metrics.pop('peakSpeedMs')
    tiers[tier]=dict(browser=run['browser'],software=run['software'],backend=run['backend'],
                     size=run['resolution'],errors=run['errors'],metrics=metrics)
if tiers:
    (root/'tiers.json').write_text(json.dumps(tiers,indent=2)+'\n')

movement={}
for stage in ('idle','walk','run','rotate','drone-overhead'):
    pair={}
    for folder in ('v3-poses','release-movement'):
        path=root/folder/'report.json'
        if not path.exists():continue
        capture=json.loads(path.read_text())
        frames=capture['stages'].get(stage,{}).get('frames',[])
        if not frames:continue
        times=sorted(f['ms'] for f in frames)
        tail=times[-math.ceil(len(times)*.01):]
        pair[folder]={'frames':len(times),'fps':round(1000/statistics.mean(times),3),
                      'low1pctFps':round(1000/statistics.mean(tail),3),
                      'p95Ms':round(times[math.ceil(len(times)*.95)-1],2),
                      'p99Ms':round(times[math.ceil(len(times)*.99)-1],2),
                      'draws':round(statistics.mean(f['calls'] for f in frames),2)}
    if len(pair)==2:movement[stage]=pair
if movement:
    (root/'movement.json').write_text(json.dumps(movement,indent=2)+'\n')
