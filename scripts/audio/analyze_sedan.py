"""Measure source PCM in the pinned reference tree or current working tree.

Run from the repository root with Python 3, NumPy, SciPy and ffmpeg.
The reference needs to exist in local Git history.
"""
import argparse
import hashlib
import io
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

REFERENCE = 'ad93a0b'
LAYERS = ['idle', 'cruise', 'pull', 'intake']
# Salient harmonic of a putative combustion family, chosen from the source FFT.
# These bands identify a measured ridge; their RPM interpretation assumes four cylinders.
SOURCE_RIDGES = {'idle': (110, 135, 3), 'cruise': (74, 98, 2), 'pull': (135, 185, 2)}
TUNED_RIDGES = {'idle': (108, 132, 3), 'cruise': (105, 135, 2), 'pull': (155, 205, 2)}


def read_asset(path, revision):
    if revision:
        return subprocess.check_output(['git', 'show', f'{revision}:{path}'])
    return Path(path).read_bytes()


def read_pcm(path, revision):
    data = read_asset(path, revision)
    if str(path).endswith('.ogg'):
        info = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=channels,sample_rate',
                               '-of', 'json', 'pipe:0'], input=data, stdout=subprocess.PIPE, check=True)
        stream = json.loads(info.stdout)['streams'][0]
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 's16le', 'pipe:1'],
                             input=data, stdout=subprocess.PIPE, check=True).stdout
        samples = np.frombuffer(raw, dtype='<i2').astype(float) / 32768
        if stream['channels'] > 1:
            samples = samples.reshape(-1, stream['channels'])
        return int(stream['sample_rate']), samples
    with io.BytesIO(data) as stream:
        rate, raw = wavfile.read(stream)
    return rate, np.asarray(raw, dtype=float) / 32768


def db(value):
    return float(20 * np.log10(max(value, 1e-10)))


def stats(path, revision, ridge):
    rate, samples = read_pcm(path, revision)
    mono = samples if samples.ndim == 1 else samples.mean(axis=1)
    n = len(mono)
    # 96 ms symmetric Hann window; parabolic interpolation of a single spectral peak.
    width = round(.096 * rate)
    window = signal.windows.hann(width, sym=False)
    frequencies = np.fft.rfftfreq(16384, 1 / rate)
    points = []
    for start in range(0, n - width + 1, round(rate * .024)):
        frame = mono[start:start + width]
        power = np.abs(np.fft.rfft(frame * window, n=16384))
        entry = [round((start + width / 2) / rate, 4), round(db(np.sqrt(np.mean(frame**2))), 3)]
        if ridge:
            lo, hi, order = ridge
            a, b = np.searchsorted(frequencies, (lo, hi))
            k = a + np.argmax(power[a:b])
            mid = np.log(np.maximum(power[k-1:k+2], 1e-10))
            offset = (mid[0] - mid[2]) / (2 * (mid[0] - 2 * mid[1] + mid[2]))
            entry.append(round(float((k + np.clip(offset, -.5, .5)) * rate / (16384 * order)), 3))
        points.append(entry)
    frames = np.array(points)
    delta = np.abs(samples[0] - samples[-1])
    summary = {
        'file': str(path), 'bytes': len(read_asset(path, revision)),
        'sha256': hashlib.sha256(read_asset(path, revision)).hexdigest(), 'sampleRateHz': rate,
        'channels': 1 if samples.ndim == 1 else samples.shape[1], 'durationSeconds': round(n / rate, 6),
        'rmsDbfs': round(db(np.sqrt(np.mean(samples**2))), 3),
        'peakDbfs': round(db(np.max(np.abs(samples))), 3),
        'edgeDeltaMax': round(float(np.max(delta)), 6),
        'adjacentDeltaP95': round(float(np.percentile(np.abs(np.diff(samples, axis=0)), 95)), 6),
        'envelopeP95MinusP05Db': round(float(np.diff(np.percentile(frames[:,1], [5,95]))[0]), 3),
        'frameColumns': ['timeSeconds', 'rmsDbfs'], 'frames': points
    }
    if ridge:
        summary['frameColumns'].append('estimatedFiringHz')
        summary['ridgeHzAndOrder'] = ridge
        summary['firingHzP05P50P95'] = np.percentile(frames[:,2], [5,50,95]).round(3).tolist()
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reference', action='store_true', help='measure the baseline files from Git')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    revision = REFERENCE if args.reference else None
    ridges = SOURCE_RIDGES if args.reference else TUNED_RIDGES
    data = [stats(f'public/audio/sedan/{name}.wav', revision, ridges.get(name))
            for name in LAYERS + ['start', 'stop']]
    # Fall back to compact summaries for longer city beds – no RPM inference for ambient audio.
    if args.reference:
        for name in ['rooftop', 'distant', 'air']:
            item = stats(f'public/audio/city/{name}.ogg', revision, None)
            item.pop('frames')
            item.pop('frameColumns')
            data.append(item)
    args.output.write_text(json.dumps({'source': revision or 'working tree', 'clips': data},
                                      ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
