"""Verify published, byte-identical static assets against a local production build."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import quote, urljoin
from urllib.request import urlopen

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('dist', type=Path)
parser.add_argument('url')
parser.add_argument('report', type=Path)
args = parser.parse_args()
paths = sorted(path for path in args.dist.rglob('*') if path.is_file())

def inspect(path):
    name = path.relative_to(args.dist).as_posix()
    expected = sha256(path.read_bytes()).hexdigest()
    try:
        with urlopen(urljoin(args.url.rstrip('/')+'/', quote(name)), timeout=60) as response:
            content = response.read()
            actual = sha256(content).hexdigest()
            return dict(path=name, bytes=len(content), sha256=actual, matches=actual == expected)
    except OSError as error:
        return dict(path=name, matches=False, error=str(error))

with ThreadPoolExecutor(max_workers=4) as pool:
    files = list(pool.map(inspect, paths))
args.report.parent.mkdir(parents=True, exist_ok=True)
args.report.write_text(json.dumps(dict(url=args.url, files=files), indent=2)+'\n')
failures = [item['path'] for item in files if not item['matches']]
print(f'{len(files)-len(failures)}/{len(files)} match', failures)
raise SystemExit(bool(failures))
