"""Produce unnormalized listening excerpts and stage RMS from real browser captures.

Input marks use AudioContext time. Opus is decoded at 48 kHz. Stage levels refer
to those decoded excerpts, while measurement.json contains pre-encoder PCM.
"""
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path("docs/audio/phase-2-5-2")
RATE = 48000
STAGES = [
    ("Street", "street-idle", "walk"),
    ("Pedestrian", "walk", "board"),
    ("Start and idle", "board", "accelerate"),
    ("Full throttle", "accelerate", "D2-coast"),
    ("Coast", "D2-coast", "orbit"),
    ("Cabin", "cabin", "cabin-horn"),
    ("Braking", "service-brake", "stopped-exit"),
    ("Exit", "stopped-exit", "end"),
]


def process(directory):
    measurement = json.loads((directory / "measurement.json").read_text())
    first = measurement["firstTime"]
    marks = {entry["name"]: entry["t"] - first for entry in measurement["marks"]}
    decoded = subprocess.check_output(["ffmpeg", "-v", "error", "-i", directory / "walk-drive.webm",
                                       "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-"])
    audio = np.frombuffer(decoded, dtype="<f4").reshape(-1, 2)
    marks["end"] = len(audio) / RATE
    excerpts = []
    result = []
    for label, start, stop in STAGES:
        section = audio[round(marks[start]*RATE):round(marks[stop]*RATE)]
        if not len(section):
            raise ValueError(f"Empty capture section: {label}")
        result.append({"stage": label, "seconds": round(len(section)/RATE, 2),
                       "decodedRmsDbfs": round(float(10*np.log10(np.mean(section**2))), 2)})
        # Keep the entire acceleration and shift followed by an unmodified coast.
        if label in ("Full throttle", "Coast"):
            excerpts.append(section)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ar", str(RATE), "-ac", "2", "-f", "f32le",
                    "-i", "-", "-codec:a", "libmp3lame", "-b:a", "160k", directory / "acceleration.mp3"],
                   input=np.concatenate(excerpts).tobytes(), check=True)
    return result


if __name__ == "__main__":
    stages = {label: process(ROOT / label) for label in ("before", "after")}
    (ROOT / "stage-levels.json").write_text(json.dumps(stages, indent=2) + "\n")
