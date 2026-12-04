import { approach } from "./EngineVoice";
import type { Pavement } from "./RoadSound";

export type FootSurface = Pavement | "stone";
export const footClips = ["sole-000","sole-001","sole-002"] as const;
export interface FootMotion {
  readonly grounded:boolean; readonly speed:number; readonly travel:number;
  readonly landingSpeed:number; readonly footSurface:FootSurface;
  readonly position:{x:number;y:number;z:number};
}

export class FootCadence {
  private progress=0;
  private airborne=0;
  reset() { this.progress=0;this.airborne=0; }
  advance(motion:FootMotion,dt:number): "walk" | "run" | "land" | undefined {
    if (!motion.grounded) { this.airborne+=dt; this.progress=0; return; }
    const landing=this.airborne>=.12 && motion.landingSpeed>1.6;
    this.airborne=0;
    if (landing) { this.progress=0; return "land"; }
    if (motion.travel<.002 || motion.speed<.14) {this.progress=0;return;}
    const running=motion.speed>2.9;
    this.progress+=motion.travel/(running ? 1.27 : .76);
    if (this.progress<1) return;
    this.progress%=1;
    return running ? "run" : "walk";
  }
}

export interface AudioCamera {position:{x:number;y:number;z:number}; rotation:{x:number;y:number}}

/** Local Web Audio listener at the camera, looking down the negative Z axis. */
export function positionSource(p:PannerNode,camera:AudioCamera,x:number,y:number,z:number,now:number,width=1) {
  const dx=x-camera.position.x, dy=y-camera.position.y, dz=z-camera.position.z;
  const yaw=camera.rotation.y, pitch=camera.rotation.x;
  const right=(dx*Math.cos(yaw)-dz*Math.sin(yaw))*width;
  const ahead=dx*Math.sin(yaw)+dz*Math.cos(yaw);
  const up=dy*Math.cos(pitch)+ahead*Math.sin(pitch);
  const back=dy*Math.sin(pitch)-ahead*Math.cos(pitch);
  if (!p.positionX) {p.setPosition(right,up,back);return;}
  approach(p.positionX,right,now,.08); approach(p.positionY,up,now,.08); approach(p.positionZ,back,now,.08);
}

const cutoff: Record<FootSurface,number>={asphalt:2450,paving_stones:4200,concrete:5400,stone:6200,generic:3000};
export class FootstepAudio {
  private readonly cadence=new FootCadence();
  private readonly panner:PannerNode;
  private readonly playing=new Map<AudioBufferSourceNode,{gain:GainNode;filter:BiquadFilterNode}>();
  private previousSole=-1;
  constructor(private readonly ctx:AudioContext,bus:AudioNode,private readonly buffers:ReadonlyMap<string,AudioBuffer>) {
    this.panner=ctx.createPanner(); this.panner.panningModel="HRTF";
    this.panner.refDistance=2; this.panner.rolloffFactor=.65;
    this.panner.connect(bus);
  }
  update(motion:FootMotion,camera:AudioCamera,dt:number) {
    const event=this.cadence.advance(motion,dt);
    if (!event && !this.playing.size) return;
    const {x,y,z}=motion.position;
    const dx=x-camera.position.x,dy=y-camera.position.y,dz=z-camera.position.z;
    if (dx*dx+dy*dy+dz*dz>40*40) { this.clear();return; }
    positionSource(this.panner,camera,x,y+.08,z,this.ctx.currentTime);
    if (!event || this.playing.size>=3) return;
    // Alternate sole recordings without repeating the same three-step phrase.
    this.previousSole=(this.previousSole+1+Math.floor(Math.random()*(footClips.length-1)))%footClips.length;
    const buffer=this.buffers.get(footClips[this.previousSole]);
    if (!buffer) return;
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),filter=this.ctx.createBiquadFilter();
    source.buffer=buffer;
    const landing=event==="land", run=event==="run";
    source.playbackRate.value=(landing ? .76 : run ? 1.06 : .96)+.08*Math.random();
    const strength=landing ? Math.min(.8,.40+.065*motion.landingSpeed) : run ? .48 + .06*Math.min(1,motion.speed/5) : .27 + .11*Math.min(1,motion.speed/2);
    gain.gain.value=strength*(.94+.06*Math.random());
    filter.type="lowpass"; filter.Q.value=.65;
    filter.frequency.value=cutoff[motion.footSurface]*(landing ? .78 : run ? 1.1 : 1);
    source.connect(gain).connect(filter).connect(this.panner);
    this.playing.set(source,{gain,filter});
    source.onended=()=>this.release(source);
    source.start();
  }
  private release(source:AudioBufferSourceNode) {
    const voice=this.playing.get(source);
    if (!voice) return;
    source.onended=null;source.disconnect();voice.gain.disconnect();voice.filter.disconnect();this.playing.delete(source);
  }
  clear() {
    this.cadence.reset();
    for (const source of this.playing.keys()) {source.stop();this.release(source);}
  }
  dispose() {this.clear();this.panner.disconnect();}
}
