// Test-only pre-encoder meter. Its output is silent; the recorder separately
// receives the original stereo master. Each channel sample belongs to one block.
class MasterMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.reset();
    this.done = false;
    this.port.onmessage = () => {
      this.flush();
      this.port.postMessage(null);
      this.done = true;
    };
  }

  reset() {
    this.samples = 0;
    this.energy = 0;
    this.peak = 0;
    this.clips = 0;
  }

  flush() {
    if (this.samples) {
      this.port.postMessage({
        samples: this.samples, energy: this.energy, peak: this.peak, clips: this.clips,
      });
    }
    this.reset();
  }

  process(inputs) {
    if (this.done) return false;
    for (const channel of inputs[0]) {
      for (const sample of channel) {
        const magnitude = Math.abs(sample);
        this.samples++;
        this.energy += sample * sample;
        this.peak = Math.max(this.peak, magnitude);
        if (magnitude >= 1) this.clips++;
      }
    }
    if (this.samples >= sampleRate / 5) this.flush();
    return true;
  }
}

registerProcessor("master-meter", MasterMeter);
