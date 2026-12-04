"""Rebuild stationary loops from the original CC0 PCM in the pinned Git tree.

Four-stroke firing-rate estimates are acoustic anchors, not measured tachometer RPM.
Keep the timbre and relative harmonic phases of actual combustion cycles. Texture
between harmonics is reconstructed as cyclic noise with the recording's spectrum.
"""
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

from analyze_sedan import REFERENCE, read_pcm

DIRECTORY = Path("public/audio/sedan")


def combustion_template(samples, rate, firing):
    # Track the loud second or third order via a narrow-band analytic signal.
    order = 3 if firing < 42 else 2
    band = signal.butter(3, [firing * order * .82, firing * order * 1.18],
                         fs=rate, btype="bandpass", output="sos")
    phase = np.unwrap(np.angle(signal.hilbert(signal.sosfiltfilt(band, samples)))) / order
    phase /= 2 * np.pi
    t = np.arange(len(samples))
    # Use whole revolutions away from the filter edges.
    cycles = np.arange(np.ceil(phase[rate // 20]), np.floor(phase[-rate // 20]))
    grid = np.arange(512) / 512
    frames = [np.interp(c + grid, phase, samples) for c in cycles]
    return np.mean(frames, axis=0)


def build(name, original_hz, target_hz, seconds, seed):
    path = DIRECTORY / (name + ".wav")
    rate, samples = read_pcm(path, REFERENCE)
    n = int(rate * seconds)
    freq, density = signal.welch(samples, rate, nperseg=1024)
    bins = np.fft.rfftfreq(n, 1 / rate)
    magnitude = np.sqrt(np.interp(bins, freq, density))
    # Broadband hiss and valve texture are stationary throughout the loop.
    magnitude *= np.clip((bins - 350) / 500, 0, 1)
    rng = np.random.default_rng(seed)
    noise = np.fft.irfft(magnitude * np.exp(2j * np.pi * rng.random(len(bins))), n)
    noise /= np.std(noise)
    if original_hz:
        cycle = combustion_template(samples, rate, original_hz)
        cycle -= cycle.mean()
        cycle /= np.std(cycle)
        index = np.arange(n) * target_hz / rate % 1
        pitched = np.interp(index, np.arange(len(cycle))/len(cycle), cycle, period=1)
        result = pitched + (.24 if name == "pull" else .17) * noise
    else:
        result = noise
    result -= result.mean()
    result *= min(.17 / np.std(result), .85 / max(abs(result)))
    # Pick a join with a typical, low-amplitude first derivative.
    at = np.argmin(np.abs(result) + np.abs(result - np.roll(result, 1)))
    wavfile.write(path, rate, np.rint(np.roll(result, -at) * 32767).astype("<i2"))


if __name__ == "__main__":
    build("idle", 41, 40, 3, 1)
    build("cruise", 43.7, 60, 3, 2)
    build("pull", 82.7, 90, 3, 3)
    build("intake", None, None, 4, 4)
