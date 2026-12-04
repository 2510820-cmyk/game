import { defaultAudio } from "./AudioSettings";
import { AmbientAudio, cityClips } from "./AmbientAudio";
import type { DistrictAcoustics } from "./DistrictAcoustics";
import { footClips, FootstepAudio, positionSource, type AudioCamera, type FootMotion } from "./FootstepAudio";
import { effectClips, VehicleEffects } from "./VehicleEffects";
import type { Pavement } from "./RoadSound";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";
import type { VehicleView } from "../camera/VehicleCamera";
import { sedanSound, type EngineProfile } from "./EngineProfile";
import { approach, EngineVoice } from "./EngineVoice";

export interface AudioSettings { master:number; engine:number; effects:number; road:number; collision:number; horn:number; ambient:number; character:number; ui:number; muted:boolean }


/** The listener stays at the Web Audio origin. Transform the engine mount into camera space. */
export class GameAudio {
  private ctx?:AudioContext;
  private uiBus?:GainNode;
  private click?:AudioBuffer;
  private clickSource?:AudioBufferSourceNode;
  cue() {
    const ctx=this.ctx;
    if (!ctx || !this.active || ctx.state!=="running" || !this.uiBus || this.settings.muted || !this.settings.ui) return;
    this.stopCue();
    if(!this.click){
      this.click=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.065),ctx.sampleRate);
      const data=this.click.getChannelData(0);
      for(let i=0;i<data.length;i++){const t=i/ctx.sampleRate;data[i]=.075*Math.sin(2*Math.PI*540*t)*Math.sin(Math.PI*i/data.length)**2*Math.exp(-42*t);}
    }
    const source=this.clickSource=ctx.createBufferSource();
    source.buffer=this.click;source.connect(this.uiBus);
    source.onended=()=>{source.disconnect();if(this.clickSource===source)this.clickSource=undefined;};
    source.start();
  }
  private stopCue(){
    if(!this.clickSource)return;
    this.clickSource.onended=null;this.clickSource.stop();this.clickSource.disconnect();this.clickSource=undefined;
  }
  private city?:AmbientAudio;
  private feet?:FootstepAudio;
  private cityBus?:GainNode;
  private footBus?:GainNode;
  private nextDistrictSample=0;
  private footActive=false;
  private master?:GainNode;
  private engineBus?:GainNode;
  private filter?:BiquadFilterNode;
  private panner?:PannerNode;
  private voice?:EngineVoice;
  private readonly buffers=new Map<string,AudioBuffer>();
  private effects?: VehicleEffects;
  private effectsBus?: GainNode;
  private readonly requests=new AbortController();
  private readonly events=new AbortController();
  private loadTimer?:number;
  private suspendTimer?:number;
  private loaded=false;
  private active=false;
  private disposed=false;
  private seated?:boolean;
  private firstBoarding=true;
  private ignition=true; // The district opens with a warm sedan idling at the kerb.
  private stopAt=Infinity;
  private releaseAt=Infinity;
  private perspectiveGain=1;
  private lastUpdate=-Infinity;
  constructor(private readonly profile:EngineProfile=sedanSound) {}

  private settings:AudioSettings={...defaultAudio};

  resume() {
    if (this.disposed) return;
    this.active=true;
    clearTimeout(this.suspendTimer);
    try {
      if (!this.ctx) {
        const Factory=window.AudioContext ?? (window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
        if (!Factory) return;
        const ctx=this.ctx=new Factory({latencyHint:"interactive"});
        this.master=ctx.createGain();
        this.master.gain.value=0;
        this.engineBus=ctx.createGain();
        this.filter=ctx.createBiquadFilter();
        this.filter.type="lowpass"; this.filter.Q.value=.6;
        this.panner=ctx.createPanner();
        this.panner.panningModel="HRTF";
        this.panner.distanceModel="inverse";
        this.panner.refDistance=3.2; this.panner.rolloffFactor=.72;
        this.effectsBus=ctx.createGain();
        ctx.addEventListener("statechange", () => {
          if (ctx.state !== "running") {this.effects?.clear();this.feet?.clear();}
        }, {signal:this.events.signal});
        this.effects=new VehicleEffects(ctx,this.effectsBus,this.buffers);
        this.engineBus.connect(this.filter);
        this.effectsBus.connect(this.filter);
        this.filter.connect(this.panner).connect(this.master).connect(ctx.destination);
        this.uiBus=ctx.createGain();this.uiBus.connect(this.master);
        this.cityBus=ctx.createGain(); this.cityBus.connect(this.master);
        this.footBus=ctx.createGain(); this.footBus.connect(this.master);
        this.cityBus.gain.value=this.settings.ambient;this.footBus.gain.value=this.settings.character;
        this.city=new AmbientAudio(ctx,this.cityBus,this.buffers);
        this.feet=new FootstepAudio(ctx,this.footBus,this.buffers);
        void this.load(ctx);
      }
      void this.ctx.resume().catch(()=>{ /* A subsequent user gesture can retry. */ });
      this.setSettings(this.settings);
    } catch {
      this.dispose(); // Audio is optional. The game and its controls continue.
    }
  }

  retryOnGesture() {
    if (this.active && this.ctx && this.ctx.state!=="running") this.resume();
  }

  private async load(ctx:AudioContext) {
    const names=[...this.profile.layers.map(layer=>layer.name),"start","stop"];
    this.loadTimer=window.setTimeout(()=>this.requests.abort(),8000);
    const fetchClip = async (directory:string, name:string, extension="wav") => {
      try {
        const response=await fetch(import.meta.env.BASE_URL+directory+name+"."+extension,{signal:this.requests.signal});
        if (!response.ok) return;
        const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
        if (!this.disposed) this.buffers.set(name,buffer);
      } catch { /* Missing recordings leave the other layers and firing-order synthesis available. */ }
    };
    const otherClips=Promise.all([
      ...effectClips.map(name=>fetchClip("audio/effects/",name)),
      ...cityClips.map(name=>fetchClip("audio/city/",name,"ogg")),
      ...footClips.map(name=>fetchClip("audio/steps/",name,"ogg")),
    ]);
    await Promise.all(names.map(name=>fetchClip(this.profile.directory,name)));
    this.loaded=!this.disposed;
    await otherClips;
    clearTimeout(this.loadTimer);
  }

  setSettings(settings:AudioSettings) {
    this.settings=settings;
    this.effects?.setLevels(settings);
    if (settings.muted || !settings.effects || !settings.master) this.horn(false);
    if (!this.ctx || !this.master || !this.engineBus) return;
    if (this.uiBus) approach(this.uiBus.gain,settings.ui,this.ctx.currentTime,.05);
    if (this.cityBus) approach(this.cityBus.gain,settings.ambient,this.ctx.currentTime,.05);
    if (this.footBus) approach(this.footBus.gain,settings.character,this.ctx.currentTime,.05);
    approach(this.master.gain,this.active && !settings.muted ? settings.master : 0,this.ctx.currentTime,.025);
    if (this.effectsBus) approach(this.effectsBus.gain,settings.effects*this.perspectiveGain,this.ctx.currentTime,.025);
    approach(this.engineBus.gain,settings.engine*this.perspectiveGain,this.ctx.currentTime,.025);
  }

  horn(held: boolean) {
    this.effects?.horn(held && this.active && !this.settings.muted && this.settings.effects > 0 && this.settings.master > 0 && this.ctx?.state === "running");
  }

  door() {
    if (this.active && this.ctx?.state === "running") this.effects?.door();
  }

  pause() {
    this.effects?.clear(); this.feet?.clear();
    this.stopCue();
    this.footActive=false; this.nextDistrictSample=0;
    this.active=false;
    this.setSettings(this.settings);
    clearTimeout(this.suspendTimer);
    this.suspendTimer=window.setTimeout(()=>{
      if (!this.active && this.ctx && this.ctx.state!=="closed") void this.ctx.suspend().catch(()=>{});
    },110);
  }

  updateDistrict(district:DistrictAcoustics,camera:AudioCamera,walking:FootMotion|undefined,
    seated:boolean,view:VehicleView,dt:number) {
    const ctx=this.ctx;
    if (!ctx || !this.active || ctx.state!=="running") return;
    if (ctx.currentTime>=this.nextDistrictSample) {
      this.nextDistrictSample=ctx.currentTime+.18;
      district.update(camera.position.x,camera.position.z);
      this.city?.update(district.exposure,seated,view);
    }
    if (walking) this.feet?.update(walking,camera,dt);
    else if (this.footActive) this.feet?.clear();
    this.footActive=!!walking;
  }

  update(t:VehicleTelemetry, camera:AudioCamera, seated:boolean, view:VehicleView, surface:Pavement) {
    const ctx=this.ctx;
    if (!ctx || !this.active || !this.loaded || ctx.state!=="running") return;
    const now=ctx.currentTime;
    if (now-this.lastUpdate < 1/30 && this.seated===seated) return;
    this.lastUpdate=now;
    const entering=seated && !this.seated, exiting=!seated && this.seated===true;
    const startSound=entering && (this.firstBoarding || !this.ignition);
    if (entering) { this.firstBoarding=false; this.ignition=true; this.stopAt=Infinity; this.releaseAt=Infinity; }
    // Brief exterior idle when leaving a running car, then an audible shutdown.
    if (exiting) this.stopAt=now+2;
    this.seated=seated;
    if (this.ignition && now>=this.stopAt) {
      this.ignition=false;
      this.voice?.ignition(false,true);
      this.releaseAt=now+Math.max(.6,this.buffers.get("stop")?.duration ?? 0);
    }
    const forwardX=Math.sin(t.yaw), forwardZ=Math.cos(t.yaw);
    const dx=t.x+1.25*forwardX-camera.position.x;
    const dy=t.y+.73-camera.position.y;
    const dz=t.z+1.25*forwardZ-camera.position.z;
    const distance=Math.hypot(dx,dy,dz);
    if (distance>(this.voice ? 90 : 80) || (!this.ignition && now>=this.releaseAt)) {
      this.voice?.dispose(); this.voice=undefined;
      this.effects?.clear();
      return;
    }
    if (!this.voice && this.ignition) {
      this.voice=new EngineVoice(ctx,this.engineBus!,this.profile,this.buffers,t);
      this.voice.ignition(true,startSound);
    } else if (startSound) this.voice?.ignition(true,true);
    if (!this.voice) return;
    const cabin=seated && view==="cabin";
    const bonnet=seated && view==="bonnet";
    const face=-(dx*forwardX+dz*forwardZ)/Math.max(.1,distance);
    const cutoff=cabin ? 1260 : bonnet ? 5600 : 3450+900*face;
    approach(this.filter!.frequency,cutoff,now,.13);
    positionSource(this.panner!,camera,t.x+1.25*forwardX,t.y+.73,t.z+1.25*forwardZ,now,cabin ? .20 : 1);
    this.perspectiveGain=cabin ? .37 : 1;
    approach(this.engineBus!.gain,this.settings.engine*this.perspectiveGain,now,.12);
    approach(this.effectsBus!.gain,this.settings.effects*this.perspectiveGain,now,.12);
    this.effects?.update(t,surface,seated);
    this.voice.update(t);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed=true; this.active=false;
    clearTimeout(this.loadTimer);
    clearTimeout(this.suspendTimer);
    this.stopCue();this.click=undefined;this.uiBus?.disconnect();this.uiBus=undefined;
    this.requests.abort();
    this.events.abort();
    this.city?.dispose(); this.feet?.dispose(); this.city=undefined; this.feet=undefined;
    this.cityBus?.disconnect(); this.footBus?.disconnect(); this.cityBus=undefined; this.footBus=undefined;
    this.effects?.clear(); this.effects=undefined;
    this.effectsBus?.disconnect(); this.effectsBus=undefined;
    this.voice?.dispose(); this.voice=undefined;
    this.filter?.disconnect(); this.panner?.disconnect(); this.engineBus?.disconnect(); this.master?.disconnect();
    this.buffers.clear();
    if (this.ctx && this.ctx.state!=="closed") void this.ctx.close().catch(()=>{});
    this.ctx=undefined; this.master=undefined; this.engineBus=undefined;
    this.filter=undefined; this.panner=undefined;
  }
}
