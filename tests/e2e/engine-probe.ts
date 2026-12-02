import {readFile} from "node:fs/promises";
import type {Page} from "@playwright/test";

interface Start {clip:string; time:number; gain:number; rate:number; footCutoff?:number; footVolume?:number; surface?:string; gait?:string}
interface Frame {
  city:Record<string,number>; cityVolume:number; cityCutoff:number; vehicleLoops:number;
  zone:string; gait:string; grounded:string; surface:string; camera:string; position:string;
  state:string; time:number; rms:number; peak:number; spectrumHz:number;
  rpm:number; gear:string; speed:number; firingHz:number; cutoff:number; panX:number;
  engineGain:number; effectsGain:number; engineLoops:number; allLoops:number; connectedNodes:number; effects:Record<string,number>; oscillators:number; graphs:number; sampleRate:number;
}
declare global {
  interface Window {
    audioProbe:{read:()=>Frame; record:()=>Promise<void>; pcm:{samples:number; energy:number; peak:number; clips:number}[]; finish:()=>Promise<string>; history:Frame[]; starts:Start[]};
  }
}

// Test-only tap at the real destination. The production graph has no recorder, analyser or debug timers.
export async function observeEngine(page:Page) {
  const meterSource = await readFile("tests/e2e/master-meter.worklet.js","utf8");
  await page.addInitScript((meterSource:string)=>{
    let ctx:AudioContext|undefined, analyser:AnalyserNode|undefined, master:AudioNode|undefined;
    let filter:BiquadFilterNode|undefined, panner:PannerNode|undefined;
    let graphs=0, recorder:MediaRecorder|undefined;
    const active=new Set<AudioNode>();
    const names=new WeakMap<AudioBuffer,string>();
    const files=new WeakMap<ArrayBuffer,string>();
    const levels=new WeakMap<AudioNode,GainNode>();
    const connected=new Set<AudioNode>();
    let engineBus:GainNode|undefined, effectsBus:GainNode|undefined;
    const starts:Start[]=[];
    const edges=new WeakMap<AudioNode,AudioNode>();
    const readBuffer=Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer=async function() {
      const bytes=await readBuffer.call(this);
      const file=this.url.match(/\/audio\/(sedan|effects|city|steps)\/([^/]+)\.(?:wav|ogg)$/);
      if (file) files.set(bytes,file[1]+"/"+file[2]);
      return bytes;
    };
    const decode=BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData=function(bytes,...callbacks) {
      const name=files.get(bytes);
      return decode.call(this,bytes,...callbacks).then(buffer=>{
        if (name) names.set(buffer,name);
        return buffer;
      });
    };
    const clipName=(source:AudioBufferSourceNode)=>source.buffer && names.get(source.buffer) || "fallback";
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args) {
      const level=levels.get(this), clip=clipName(this);
      const event:Start={clip,time:args[0] || this.context.currentTime,gain:level?.gain.value ?? 0,rate:this.playbackRate.value};
      if (level && clip.startsWith("steps/")) {
        const filter=edges.get(level) as BiquadFilterNode;
        const pan=edges.get(filter)!;
        event.footCutoff=filter.frequency.value;
        event.footVolume=(edges.get(pan) as GainNode).gain.value;
        const data=document.querySelector<HTMLCanvasElement>("#viewport")?.dataset;
        event.surface=data?.footSurface;event.gait=data?.gait;
      }
      starts.push(event);
      return start.apply(this,args);
    };
    const original=AudioNode.prototype.connect;
    const disconnect=AudioNode.prototype.disconnect;
    AudioNode.prototype.connect=function(this:AudioNode,...args:unknown[]) {
      const target=args[0];
      connected.add(this);
      if (target instanceof AudioNode) edges.set(this,target);
      if (target instanceof GainNode) levels.set(this,target);
      if (!filter && this instanceof BiquadFilterNode && target instanceof PannerNode) {filter=this;panner=target;}
      if (this instanceof OscillatorNode || this instanceof AudioBufferSourceNode) {
        active.add(this);
        this.addEventListener("ended",()=>active.delete(this),{once:true});
      }
      if (target===this.context.destination && filter?.context===this.context) {
        master=this; ctx=this.context as AudioContext; graphs++;
        analyser=ctx.createAnalyser(); analyser.fftSize=4096; analyser.smoothingTimeConstant=0;
        Reflect.apply(original,this,[analyser]);
      }
      return Reflect.apply(original,this,args);
    } as typeof original;
    AudioNode.prototype.disconnect=function(this:AudioNode,...args:unknown[]) {
      if (!args.length) {active.delete(this);connected.delete(this);}
      return Reflect.apply(disconnect,this,args);
    };
    const samples=new Float32Array(4096), spectrum=new Float32Array(2048);
    const read=():Frame=>{
      analyser?.getFloatTimeDomainData(samples); analyser?.getFloatFrequencyData(spectrum);
      let energy=0,peak=0,strongest=2, engineLoops=0, allLoops=0, oscillators=0, firingHz=0;
      for(const v of samples) {energy+=v*v;peak=Math.max(peak,Math.abs(v));}
      for(let i=3;i<150;i++) if(spectrum[i]>spectrum[strongest]) strongest=i;
      const effects:Record<string,number>={},city:Record<string,number>={};
      let cityVolume=0,cityCutoff=0,cityLoops=0;
      for(const source of active) {
        if (source instanceof OscillatorNode) {
          oscillators++;firingHz=source.frequency.value;
          const level=levels.get(source), running=level && levels.get(level);
          engineBus=running && levels.get(running);
        }
        if (source instanceof AudioBufferSourceNode && source.loop) {
          allLoops++;
          const clip=clipName(source);
          if (clip.startsWith("sedan/")) engineLoops++;
          else if (clip.startsWith("city/")) {
            const level=levels.get(source)!;
            const color=edges.get(level) as BiquadFilterNode;
            city[clip]=level.gain.value;cityLoops++;
            cityCutoff=color.frequency.value;cityVolume=(edges.get(color) as GainNode).gain.value;
          } else {
            const level=levels.get(source);
            effectsBus=level && levels.get(level);
            effects[clip]=level?.gain.value ?? 0;
          }
        }
      }
      const data=document.querySelector<HTMLCanvasElement>("#viewport")?.dataset;
      return {city,cityVolume,cityCutoff,vehicleLoops:allLoops-cityLoops,zone:data?.acousticZone ?? "",
        gait:data?.gait ?? "",grounded:data?.grounded ?? "",surface:data?.footSurface ?? "",
        camera:data?.carView ?? "",position:data?.position ?? "",state:ctx?.state ?? "uninitialized",time:ctx?.currentTime ?? 0,rms:Math.sqrt(energy/samples.length),peak,
        spectrumHz:strongest*(ctx?.sampleRate ?? 0)/samples.length, rpm:Number(data?.carRpm),gear:data?.carGear ?? "",
        speed:Number(data?.carSpeed),firingHz,cutoff:filter?.frequency.value ?? 0,panX:panner?.positionX.value ?? 0,
        engineGain:engineBus?.gain.value ?? 0,effectsGain:effectsBus?.gain.value ?? 0,engineLoops,allLoops,connectedNodes:connected.size,effects,oscillators,graphs,sampleRate:ctx?.sampleRate ?? 0};
    };
    const history:Frame[]=[];
    let sink:MediaStreamAudioDestinationNode|undefined,timer:number|undefined;
    const pcm:{samples:number;energy:number;peak:number;clips:number}[]=[];
    let meter: AudioWorkletNode;
    window.audioProbe={
      read,history,starts,pcm,
      async record() {
        // Measure consecutive render quanta before encoding. The worklet emits silence
        // to the recorder input, which already receives the original master signal.
        const url=URL.createObjectURL(new Blob([meterSource],{type:"text/javascript"}));
        try { await ctx!.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
        meter=new AudioWorkletNode(ctx!,"master-meter",{channelCount:2,channelCountMode:"explicit"});
        meter.port.onmessage=e=>{if(e.data) pcm.push(e.data);};
        sink=ctx!.createMediaStreamDestination();
        master!.connect(sink);
        Reflect.apply(original,master!,[meter]);
        Reflect.apply(original,meter,[sink]);
        recorder=new MediaRecorder(sink.stream,{mimeType:"audio/webm;codecs=opus",audioBitsPerSecond:96000});
        recorder.start();
        timer=window.setInterval(()=>history.push(read()),100);
      },
      async finish() {
        clearInterval(timer);
        await new Promise<void>(resolve=>{
          meter.port.onmessage=e=>{if(e.data) pcm.push(e.data);else resolve();};
          meter.port.postMessage("finish");
        });
        master!.disconnect(meter);
        meter.disconnect();meter.port.close();
        const saved=new Promise<Blob>(resolve=>recorder!.ondataavailable=event=>resolve(event.data));
        recorder!.stop();
        const blob=await saved;
        master!.disconnect(sink!);
        for(const track of sink!.stream.getTracks()) track.stop();
        return await new Promise<string>(resolve=>{
          const reader=new FileReader(); reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.readAsDataURL(blob);
        });
      },
    };
  },meterSource);
}
export const engineFrame=(page:Page)=>page.evaluate(()=>window.audioProbe.read());
