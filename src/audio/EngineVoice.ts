import { EngineMix, layerRate, type Clip, type EngineProfile, type Layer } from "./EngineProfile";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";

const targets = new WeakMap<AudioParam, number>();
export function approach(param: AudioParam, target: number, now: number, time = .045) {
  if (targets.get(param) === target) return;
  targets.set(param, target);
  param.setTargetAtTime(target, now, time);
}

const pitchTime = .044;
type Shot = { source: AudioBufferSourceNode; gain: GainNode };

/** A continuous firing order underneath level-matched recordings. No source restarts on shift. */
export class EngineVoice {
  private readonly mix = new EngineMix();
  private readonly layers: { name: Layer; referenceRpm: number; source: AudioBufferSourceNode; level: GainNode }[] = [];
  private readonly body: OscillatorNode;
  private readonly bodyLevel: GainNode;
  private readonly running: GainNode;
  private readonly mechanics: BiquadFilterNode;
  private readonly intake: BiquadFilterNode;
  private latest?: Shot;
  private retiring?: Shot;
  private disposed = false;

  constructor(private readonly ctx: AudioContext, output: AudioNode, private readonly profile: EngineProfile,
    private readonly buffers: Pick<ReadonlyMap<Clip, AudioBuffer>, "get">, initial: VehicleTelemetry) {
    this.output = output;
    this.mix.update(initial, profile);
    this.running = ctx.createGain();
    this.running.gain.value = 0;
    this.running.connect(output);
    // The close-miked recordings carry mechanical texture. Separating their low
    // register keeps differences in mic phase from cancelling the principal order.
    this.mechanics = this.highpass(Math.max(58, this.mix.firingHz * 1.65));
    this.intake = this.highpass(380);
    this.bodyLevel = ctx.createGain();
    this.bodyLevel.gain.value = this.mix.bodyGain;
    this.bodyLevel.connect(this.running);
    this.body = ctx.createOscillator();
    this.body.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(8),
      Float32Array.of(0, 1, .42, .19, .11, .055, .042, .018)));
    this.body.frequency.value = this.mix.firingHz;
    this.body.connect(this.bodyLevel);
    // Schedule every tonal source from the same epoch, even if node construction
    // straddles a render quantum. All future pitch ramps share a time constant.
    const epoch = ctx.currentTime + .015;
    this.body.start(epoch);
    for (const layer of profile.layers) {
      const buffer = buffers.get(layer.name);
      if (!buffer) continue;
      const source = ctx.createBufferSource();
      const level = ctx.createGain();
      level.gain.value = this.mix.gain[layer.name];
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = layerRate(layer.name, initial.rpm, layer.referenceRpm);
      source.connect(level).connect(layer.name === "intake" ? this.intake : this.mechanics);
      this.layers.push({ ...layer, source, level });
      source.start(epoch);
    }
  }

  private readonly output: AudioNode;

  private highpass(frequency: number) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.Q.value = .707;
    filter.frequency.value = frequency;
    filter.connect(this.running);
    return filter;
  }

  ignition(on: boolean, playClip: boolean) {
    if (this.disposed) return;
    const now = this.ctx.currentTime;
    if (this.retiring) this.stopShot(this.retiring);
    if (this.latest) {
      const shot = this.latest;
      shot.gain.gain.setTargetAtTime(0, now, .008);
      shot.source.stop(now + .040);
      this.retiring = shot;
      this.latest = undefined;
    }
    const buffer = playClip && this.buffers.get(on ? "start" : "stop");
    if (buffer) {
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(.43, now, .012);
      source.buffer = buffer;
      source.connect(gain).connect(this.output);
      const shot = this.latest = { source, gain };
      source.onended = () => this.releaseShot(shot);
      source.start(now);
    }
    approach(this.running.gain, on ? 1 : 0, now, on && playClip ? .30 : .09);
  }

  private releaseShot(shot: Shot) {
    shot.source.onended = null;
    shot.source.disconnect();
    shot.gain.disconnect();
    if (this.latest === shot) this.latest = undefined;
    if (this.retiring === shot) this.retiring = undefined;
  }

  private stopShot(shot: Shot) {
    shot.source.stop();
    this.releaseShot(shot);
  }

  update(t: VehicleTelemetry) {
    if (this.disposed) return;
    this.mix.update(t, this.profile);
    const now = this.ctx.currentTime;
    approach(this.body.frequency, this.mix.firingHz, now, pitchTime);
    approach(this.mechanics.frequency, Math.max(58, this.mix.firingHz * 1.65), now, .075);
    let recordedPower = 0;
    for (const { source, level, name, referenceRpm } of this.layers) {
      const amplitude = this.mix.gain[name];
      recordedPower += amplitude * amplitude;
      approach(source.playbackRate, layerRate(name, t.rpm, referenceRpm), now, pitchTime);
      approach(level.gain, amplitude, now, .068);
    }
    // Keep a missing register audible without renormalizing an unrelated sample
    // to full volume. With all assets present this contributes no additional gain.
    const missingPower = Math.max(0, this.mix.recordingLevel ** 2 - recordedPower);
    approach(this.bodyLevel.gain, this.mix.bodyGain + .16 * Math.sqrt(missingPower), now, .07);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.latest) this.stopShot(this.latest);
    if (this.retiring) this.stopShot(this.retiring);
    this.body.stop();
    this.body.disconnect();
    this.bodyLevel.disconnect();
    for (const { source, level } of this.layers) {
      source.stop();
      source.disconnect();
      level.disconnect();
    }
    this.layers.length = 0;
    this.mechanics.disconnect();
    this.intake.disconnect();
    this.running.disconnect();
  }
}
