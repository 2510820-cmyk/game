"""Make comparison sheets and frame-time tables from real pilot-modes captures."""
import json
from math import ceil
from pathlib import Path
from statistics import mean, median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2] / 'docs/visual/phase-2-5-4-v'
BEFORE = ROOT/'rework/before-mobile-high'
AFTER = ROOT/'hosted-mobile'
def report(folder):
    return json.loads((folder/'report.json').read_text())

def sheet(source, target, filename):
    before, after = report(source), report(target)
    assert before['photos'] == after['photos'] and before['resolution'] == after['resolution']
    names = ['junction','eye','lanes','city','drive']
    img = Image.new('RGB',(1440, len(names)*435),(23,26,30))
    draw = ImageDraw.Draw(img)
    for row, name in enumerate(names):
        for col, folder in enumerate((source,target)):
            with Image.open(folder/(name+'.jpg')) as frame:
                frame.thumbnail((720,405),Image.Resampling.LANCZOS)
                img.paste(frame,(720*col,435*row+30))
            draw.text((col*720+12,435*row+8), ('Before' if col==0 else 'After')+'   /   '+name, fill='white')
    img.save(ROOT/filename,quality=91)

before, after = report(BEFORE), report(AFTER)
assert before['resolution']==after['resolution'] and before['backend']==after['backend']
rows = []
for stage in ['idle','walk','run','rotate','drive','fly']:
    for label,d in [('전',before),('후',after)]:
        samples = d['stages'][stage]['frames']
        times = sorted(x['ms'] for x in samples)
        assert times[0]>0
        def quantile(q):
            return times[ceil(len(times)*q)-1]
        def med(key):
            values=[f[key] for f in samples if f.get(key) is not None]
            return f'{median(values):.1f}' if values else '—'
        rows.append(f'| {stage} | {label} | {len(times)} | {1000/mean(times):.2f} | {1000/mean(times[-ceil(len(times)*.01):]):.2f} | {quantile(.95):.0f} | {quantile(.99):.0f} | {med("cpuMs")} | {med("gpuMs")} | {med("calls")} | {int(median(f["triangles"] for f in samples)):,} |')
sheet(BEFORE,AFTER,'mobile-comparison.jpg')
sheet(ROOT/'rework/before-ultra',ROOT/'hosted-ultra','ultra-comparison.jpg')
(ROOT/'FRAME-TIMES.md').write_text('''# 보행 및 주행 프레임 측정

Chromium 156.0.8078.79, SwiftShader WebGL 2, 900×504 뷰포트, Mobile High 580×325 내부 렌더, 낮. 이전 캡처는 511e733에 진단 코드를 더한 로컬 빌드다. 이후 캡처는 공개 재검수 체험판이다. CPU는 JS 프레임 제출 경과 시간이고 GPU 열은 소프트웨어 어댑터의 타이머 값이다. 평균 FPS는 전체 프레임 수를 경과 시간으로 나누었다. 1% low는 가장 느린 1% 프레임의 평균 시간을 역수로 환산했다. 32프레임에서는 한 프레임에 해당한다. P95와 P99는 최근접 순위, 드로와 삼각형은 프레임 중앙값이다. 절대 수치와 작은 차이는 실기기로 일반화할 수 없다.

| 상태 | 전후 | n | 평균 FPS | 1% low | P95 ms | P99 ms | CPU ms | GPU ms | 드로 | 삼각형 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
'''+ '\n'.join(rows)+'''

보행·달리기는 같은 키 입력을 사용했다. 각 구간의 프레임 속도에 따라 최종 좌표와 가시 객체 수에 차이가 생긴다. fly는 전후에 공통으로 있던 자유 시점이다. 독립 드론의 실제 이동·회전·줌·복귀는 이후 report.json의 drone-walk 및 drone-drive에 별도로 기록한다. 계측은 화면을 띄운 뒤 진행하며 네트워크 로딩 시간은 제외한다. 장시간 메모리 추세·발열·배터리와 실제 태블릿 FPS는 미검증이다.

[이전 원시 프레임](rework/before-mobile-high/report.json) · [재작업 중간 기준](rework-before/report.json) · [배포본 원시 프레임](hosted-mobile/report.json)
''')
