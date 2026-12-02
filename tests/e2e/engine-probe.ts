import type {Page} from "@playwright/test";

interface Frame {
  state:string; time:number; rms:number; peak:number; spectrumHz:number;
  rpm:number; gear:string; speed:number; firingHz:number; cutoff:number; panX:number;
  engineGain:number; effectsGain:number; engineLoops:number; allLoops:number; connectedNodes:number; effects:Record<string,number>; oscillators:number; graphs:number; sampleRate:number;
}
declare global {
  interface Window {
    audioProbe:{read:()=>Frame; record:()=>Promise<void>; pcm:{samples:number; energy:number; peak:number; clips:number}[]; finish:()=>Promise<string>; history:Frame[]; starts:{clip:string; time:number; gain:number}[]};
  }
}

// Test-only tap at the real destination. The production graph has no recorder, analyser or debug timers.
export async function observeEngine(page:Page) {
  await page.addInitScript(()=>{
    let ctx:AudioContext|undefined, analyser:AnalyserNode|undefined, master:AudioNode|undefined;
    let filter:BiquadFilterNode|undefined, panner:PannerNode|undefined;
    let graphs=0, recorder:MediaRecorder|undefined;
    const active=new Set<AudioNode>();
    const names=new WeakMap<AudioBuffer,string>();
    const files=new WeakMap<ArrayBuffer,string>();
    const levels=new WeakMap<AudioNode,GainNode>();
    const connected=new Set<AudioNode>();
    let engineBus:GainNode|undefined, effectsBus:GainNode|undefined;
    const starts:{clip:string;time:number;gain:number}[]=[];
    const readBuffer=Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer=async function() {
      const bytes=await readBuffer.call(this);
      const file=this.url.match(/\/audio\/(sedan|effects)\/([^/]+)\.wav$/);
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
      starts.push({clip:clipName(this),time:args[0] || this.context.currentTime,gain:levels.get(this)?.gain.value ?? 0});
      return start.apply(this,args);
    };
    const original=AudioNode.prototype.connect;
    const disconnect=AudioNode.prototype.disconnect;
    AudioNode.prototype.connect=function(this:AudioNode,...args:unknown[]) {
      const target=args[0];
      connected.add(this);
      if (target instanceof GainNode) levels.set(this,target);
      if (this instanceof BiquadFilterNode && target instanceof PannerNode) {filter=this;panner=target;}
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
      const effects:Record<string,number>={};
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
          else {
            const level=levels.get(source);
            effectsBus=level && levels.get(level);
            effects[clip]=level?.gain.value ?? 0;
          }
        }
      }
      const data=document.querySelector<HTMLCanvasElement>("#viewport")?.dataset;
      return {state:ctx?.state ?? "uninitialized",time:ctx?.currentTime ?? 0,rms:Math.sqrt(energy/samples.length),peak,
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
        const code = `class Meter extends AudioWorkletProcessor {
          constructor() {
            super(); this.reset(); this.done=false;
            this.port.onmessage=()=>{this.emit(); this.port.postMessage(null); this.done=true;};
          }
          reset(){this.samples=0;this.energy=0;this.peak=0;this.clips=0;}
          emit(){if(this.samples)this.port.postMessage({samples:this.samples,energy:this.energy,peak:this.peak,clips:this.clips});this.reset();}
          process(inputs){
            if(this.done)return false;
            for(const channel of inputs[0])for(const v of channel){
              this.samples++;this.energy+=v*v;this.peak=Math.max(this.peak,Math.abs(v));
              if(Math.abs(v)>=1)this.clips++;
            }
            if(this.samples>=sampleRate/5)this.emit();
            return true;
          }
        } registerProcessor("master-meter",Meter);`;
        const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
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
  });
}
export const engineFrame=(page:Page)=>page.evaluate(()=>window.audioProbe.read());
