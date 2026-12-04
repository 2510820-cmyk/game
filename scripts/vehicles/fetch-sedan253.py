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
