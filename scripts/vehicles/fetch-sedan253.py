"""Fetch the licensed artist source into a local build cache (never run embedded scripts)."""
import hashlib
from pathlib import Path
import sys
from urllib.request import urlopen

source = 'https://raw.githubusercontent.com/stuntrally/blendfiles/251bc67d5ff52ce535525e144a4a1304e3b2b5ef/cars/ES/lancer%20evolution.blend'
expected = '41f65049d1429f86d834863aea06a44e05e613beefbcb0c1ed1986c784750be7'
target = Path(sys.argv[1])
data = urlopen(source, timeout=120).read()
if hashlib.sha256(data).hexdigest() != expected:
    raise SystemExit('Unexpected upstream asset revision')
target.write_bytes(data)
wheel = urlopen('https://raw.githubusercontent.com/stuntrally/stuntrally/9a7efa5aea7f792f88220d75a6e0d9e22c8ea6e6/data/cars/ES/textures/ES_wheel.png', timeout=90).read()
assert hashlib.sha256(wheel).hexdigest() == '80c06553936ea94390509affbdcdb954cabbd11d5a6d2f142c6ac904634e4a77'
target.with_name('ES_wheel.png').write_bytes(wheel)
