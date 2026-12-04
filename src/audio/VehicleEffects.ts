import { approach } from "./EngineVoice";
import { RoadSound, type Pavement } from "./RoadSound";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";

export const effectClips = ["road", "scrub", "brake", "wind", "tap", "bump", "impact", "shift", "door-open", "door-close", "horn"] as const;
export type EffectClip = typeof effectClips[number];

class EffectLoop {
  private source?: AudioBufferSourceNode;
  private gain?: GainNode;
  private release?: number;

  constructor(private ctx: AudioContext, private output: AudioNode) {}

  set(buffer: AudioBuffer | undefined, volume: number, rate = 1, attack = .055) {
    if (volume <= .0001 || !buffer) {
      if (this.source && this.release === undefined) {
        approach(this.gain!.gain, 0, this.ctx.currentTime, .018);
        this.release = window.setTimeout(() => this.clear(), 120);
      }
      return;
    }
    clearTimeout(this.release);
    this.release = undefined;
    if (!this.source) {
      this.source = this.ctx.createBufferSource();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      this.source.buffer = buffer;
      this.source.loop = true;
      this.source.playbackRate.value = rate;
      this.source.connect(this.gain).connect(this.output);
      this.source.start();
    }
    approach(this.gain!.gain, volume, this.ctx.currentTime, attack);
    approach(this.source.playbackRate, rate, this.ctx.currentTime, .09);
  }

  clear() {
    clearTimeout(this.release);
    this.release = undefined;
    this.source?.stop();
    this.source?.disconnect();
    this.gain?.disconnect();
    this.source = undefined;
    this.gain = undefined;
  }
}

export function impactClip(impulse: number) {
  if (impulse < 160) return undefined;
  if (impulse < 1000) return "tap";
  return impulse < 4500 ? "bump" : "impact";
}

export class VehicleEffects {
  private levels = {road:.3, collision:.5, horn:.6};
  private hornHeld = false;
  setLevels(levels: {road:number; collision:number; horn:number}) {
    this.levels = levels;
    if (this.hornHeld) this.horn(true);
  }
  private readonly road = new RoadSound();
  private readonly roll: EffectLoop;
  private readonly scrub: EffectLoop;
  private readonly brake: EffectLoop;
  private readonly wind: EffectLoop;
  private readonly shots = new Map<AudioBufferSourceNode, GainNode>();
  private hornLoop: EffectLoop;
  private fallbackHorn?: AudioBuffer;
  private serial?: number;
  private gear?: string;

  constructor(private ctx: AudioContext, private output: AudioNode, private buffers: ReadonlyMap<string, AudioBuffer>) {
    this.hornLoop = new EffectLoop(ctx, output);
    this.roll = new EffectLoop(ctx, output);
    this.scrub = new EffectLoop(ctx, output);
    this.brake = new EffectLoop(ctx, output);
    this.wind = new EffectLoop(ctx, output);
  }

  update(t: VehicleTelemetry, surface: Pavement, seated: boolean) {
    this.road.update(t, surface);
    this.roll.set(this.buffers.get("road"), this.road.roll * this.levels.road, this.road.rollRate);
    this.scrub.set(this.buffers.get("scrub"), this.road.scrub * this.levels.road, .88 + .35 * this.road.scrub);
    this.brake.set(this.buffers.get("brake"), this.road.brake * this.levels.road, .8 + this.road.roll);
    this.wind.set(this.buffers.get("wind"), this.road.wind, .7 + this.road.wind * 1.4);
    if (this.serial !== undefined && this.serial !== t.impactSerial) {
      const clip = impactClip(t.impactImpulse);
      if (clip) this.play(clip, this.levels.collision * (.17 + .48 * Math.min(1, t.impactImpulse / 11000)));
    }
    if (seated && this.gear?.startsWith("D") && t.gear.startsWith("D") && t.gear !== this.gear) {
      this.play("shift", .09 + .06 * t.load);
    }
    this.gear = t.gear;
    this.serial = t.impactSerial;
  }

  horn(held: boolean) {
    this.hornHeld = held;
    let buffer = this.buffers.get("horn");
    if (held && !buffer) {
      // One periodic 400/500 Hz dual-tone, available even when the recording failed.
      if (!this.fallbackHorn) {
        this.fallbackHorn = this.ctx.createBuffer(1, 2400, 24000);
        const samples = this.fallbackHorn.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
          const phase = 2 * Math.PI * i / 24000;
          samples[i] = .35 * Math.sin(400 * phase) + .25 * Math.sin(500 * phase) + .08 * Math.sin(800 * phase);
        }
      }
      buffer = this.fallbackHorn;
    }
    this.hornLoop.set(buffer, held ? .50 * this.levels.horn : 0, 1, .009);
  }

  door() {
    this.play("door-open", .42);
    this.play("door-close", .52, .30);
  }

  private play(clip: EffectClip, volume: number, delay = 0) {
    const buffer = this.buffers.get(clip);
    if (!buffer || this.shots.size >= 4) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(this.output);
    this.shots.set(source, gain);
    source.onended = () => {
      this.shots.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(this.ctx.currentTime + delay);
  }

  clear() {
    this.hornHeld = false;
    this.hornLoop.clear();
    this.roll.clear(); this.scrub.clear(); this.brake.clear(); this.wind.clear();
    for (const [source, gain] of this.shots) {
      source.onended = null;
      source.stop(); source.disconnect(); gain.disconnect();
    }
    this.shots.clear();
    this.serial = undefined;
    this.gear = undefined;
  }
}
