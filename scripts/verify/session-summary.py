"""Check the seven document loads captured by pilot-modes.mjs in sessions mode."""
import hashlib
import json
import math
import sys
from pathlib import Path

folder = Path(sys.argv[1])
runs = json.loads((folder / 'sessions.json').read_text())
if len(runs) != 7:
    raise ValueError(f'Expected five random runs and two fixed runs, received {len(runs)}')

rows = []
for run in runs:
    start, end = run['starting'], run['advanced']
    row = {'seed': start['seed']}
    assert end['seed'] == row['seed']
    for group in ('traffic', 'pedestrians'):
        points = start[group]
        assert points and len(points) == len(end[group])
        encoded = json.dumps(sorted(points), separators=(',', ':')).encode()
        row[group] = {
            'count': len(points),
            'initialLayoutSHA256': hashlib.sha256(encoded).hexdigest(),
            'actorsMovingOver5mm': sum(math.dist(a, b) > .005 for a, b in zip(points, end[group])),
        }
    rows.append(row)

assert len({r['seed'] for r in rows[:5]}) == 5
assert rows[5]['seed'] == rows[6]['seed'] == 42019
for group in ('traffic', 'pedestrians'):
    layouts = [r[group]['initialLayoutSHA256'] for r in rows]
    assert len(set(layouts[:5])) == 5
    assert layouts[5] == layouts[6]
    assert all(r[group]['actorsMovingOver5mm'] > 0 for r in rows)

(folder / 'summary.json').write_text(json.dumps({
    'gameSource': '7580cfca635046573eeea0116ad2927e045620f9',
    'environment': 'Fresh game documents, same Chromium profile, Balanced touch, SwiftShader WebGL 2, local production build',
    'runs': rows,
}, indent=2) + '\n')
