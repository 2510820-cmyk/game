import type {Page} from "@playwright/test";

interface Frame {
  state:string; time:number; rms:number; peak:number; spectrumHz:number;
  rpm:number; gear:string; speed:number; firingHz:number; cutoff:number; panX:number;
  loops:number; oscillators:number; graphs:number; sampleRate:number;
}
declare global {
  interface Window {
    audioProbe:{read:()=>Frame; record:()=>void; finish:()=>Promise<string>; history:Frame[]};
  }
}

// Test-only tap at the real destination. The production graph has no recorder, analyser or debug timers.
export async function observeEngine(page:Page) {
  await page.addInitScript(()=>{
    let ctx:AudioContext|undefined, analyser:AnalyserNode|undefined, master:AudioNode|undefined;
    let filter:BiquadFilterNode|undefined, panner:PannerNode|undefined;
    let graphs=0, recorder:MediaRecorder|undefined;
    const active=new Set<AudioNode>();
    const original=AudioNode.prototype.connect;
    const disconnect=AudioNode.prototype.disconnect;
    AudioNode.prototype.connect=function(this:AudioNode,...args:unknown[]) {
      const target=args[0];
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
      if (!args.length) active.delete(this);
      return Reflect.apply(disconnect,this,args);
    };
    const samples=new Float32Array(4096), spectrum=new Float32Array(2048);
    const read=():Frame=>{
      analyser?.getFloatTimeDomainData(samples); analyser?.getFloatFrequencyData(spectrum);
      let energy=0,peak=0,strongest=2, loops=0, oscillators=0, firingHz=0;
      for(const v of samples) {energy+=v*v;peak=Math.max(peak,Math.abs(v));}
      for(let i=3;i<150;i++) if(spectrum[i]>spectrum[strongest]) strongest=i;
      for(const source of active) {
        if (source instanceof OscillatorNode) {oscillators++;firingHz=source.frequency.value;}
        if (source instanceof AudioBufferSourceNode && source.loop) loops++;
      }
      const data=document.querySelector<HTMLCanvasElement>("#viewport")?.dataset;
      return {state:ctx?.state ?? "uninitialized",time:ctx?.currentTime ?? 0,rms:Math.sqrt(energy/samples.length),peak,
        spectrumHz:strongest*(ctx?.sampleRate ?? 0)/samples.length, rpm:Number(data?.carRpm),gear:data?.carGear ?? "",
        speed:Number(data?.carSpeed),firingHz,cutoff:filter?.frequency.value ?? 0,panX:panner?.positionX.value ?? 0,
        loops,oscillators,graphs,sampleRate:ctx?.sampleRate ?? 0};
    };
    const history:Frame[]=[];
    let sink:MediaStreamAudioDestinationNode|undefined,timer:number|undefined;
    window.audioProbe={
      read,history,
      record() {
        sink=ctx!.createMediaStreamDestination();
        master!.connect(sink);
        recorder=new MediaRecorder(sink.stream,{mimeType:"audio/webm;codecs=opus",audioBitsPerSecond:96000});
        recorder.start();
        timer=window.setInterval(()=>history.push(read()),100);
      },
      async finish() {
        clearInterval(timer);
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
