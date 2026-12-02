import { EngineMix, type Clip, type EngineProfile, type Layer } from "./EngineProfile";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";

const targets=new WeakMap<AudioParam,number>();
export function approach(param:AudioParam, target:number, now:number, time=.045) {
  if (targets.get(param)===target) return;
  targets.set(param,target);
  param.setTargetAtTime(target,now,time);
}

const rateFor = (rpm:number, reference:number) => Math.max(.40,Math.min(2.6,rpm/reference));

/** Sources stay phase-continuous across shifts and camera changes. One voice per audible car. */
export class EngineVoice {
  private readonly mix=new EngineMix();
  private readonly layers: {name:Layer; referenceRpm:number; source:AudioBufferSourceNode; level:GainNode}[]=[];
  private readonly body:OscillatorNode;
  private readonly bodyLevel:GainNode;
  private readonly running:GainNode;
  private transient?:AudioBufferSourceNode;
  private readonly transientLevel:GainNode;

  constructor(private readonly ctx:AudioContext, output:AudioNode, private readonly profile:EngineProfile,
    private readonly buffers:Pick<ReadonlyMap<Clip,AudioBuffer>, "get">, initial:VehicleTelemetry) {
    this.running=ctx.createGain();
    this.running.gain.value=0;
    this.running.connect(output);
    this.transientLevel=ctx.createGain();
    this.transientLevel.gain.value=.48;
    this.transientLevel.connect(output);
    this.bodyLevel=ctx.createGain();
    this.bodyLevel.gain.value=0;
    this.bodyLevel.connect(this.running);
    this.body=ctx.createOscillator();
    this.body.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(7),Float32Array.of(0,1,.45,.22,.13,.07,.025)));
    this.body.frequency.value=initial.rpm*profile.cylinders/120;
    this.body.connect(this.bodyLevel);
    this.body.start();
    for (const layer of profile.layers) {
      const buffer=buffers.get(layer.name);
      if (!buffer) continue;
      const source=ctx.createBufferSource(), level=ctx.createGain();
      level.gain.value=0;
      source.buffer=buffer;
      source.loop=true;
      source.playbackRate.value=rateFor(initial.rpm,layer.referenceRpm);
      source.connect(level).connect(this.running);
      source.start();
      this.layers.push({...layer,source,level});
    }
  }

  ignition(on:boolean, playClip:boolean) {
    const now=this.ctx.currentTime;
    const startAt=this.transient ? now+.035 : now;
    if (this.transient) {
      this.transientLevel.gain.setTargetAtTime(0,now,.006);
      this.transient.stop(startAt);
      this.transient=undefined;
    }
    const buffer=this.buffers.get(on ? "start" : "stop");
    if (playClip && buffer) {
      const source=this.ctx.createBufferSource();
      source.buffer=buffer;
      source.connect(this.transientLevel);
      source.onended=()=>{
        source.disconnect();
        if(this.transient===source) this.transient=undefined;
      };
      this.transient=source;
      this.transientLevel.gain.setTargetAtTime(.48,startAt,.008);
      source.start(startAt);
    }
    approach(this.running.gain,on ? 1 : 0,this.ctx.currentTime,on && playClip ? .30 : .09);
  }

  update(t:VehicleTelemetry) {
    this.mix.update(t,this.profile);
    const now=this.ctx.currentTime;
    approach(this.body.frequency,this.mix.firingHz,now);
    approach(this.bodyLevel.gain,this.mix.bodyGain*(this.layers.length ? 1 : 2.4),now);
    for(const {source,level,name,referenceRpm} of this.layers) {
      approach(source.playbackRate,rateFor(t.rpm,referenceRpm),now);
      approach(level.gain,this.mix.gain[name],now,.065);
    }
  }

  dispose() {
    this.transient?.stop(); this.transient?.disconnect();
    this.body.stop(); this.body.disconnect(); this.bodyLevel.disconnect();
    for(const {source,level} of this.layers) {
      source.stop(); source.disconnect(); level.disconnect();
    }
    this.running.disconnect(); this.transientLevel.disconnect();
  }
}
