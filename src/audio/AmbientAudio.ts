import { approach } from "./EngineVoice";
import type { VehicleView } from "../camera/VehicleCamera";

export const cityClips = ["rooftop","distant","air"] as const;
type CityClip = typeof cityClips[number];

export class AmbientAudio {
  private readonly filter: BiquadFilterNode;
  private readonly layers = new Map<CityClip,{source:AudioBufferSourceNode; gain:GainNode}>();
  constructor(private readonly ctx:AudioContext, bus:AudioNode, private readonly buffers:ReadonlyMap<string,AudioBuffer>) {
    this.filter=ctx.createBiquadFilter();
    this.filter.type="lowpass";
    this.filter.Q.value=.65;
    this.filter.connect(bus);
  }
  update(exposure:number, seated:boolean, view:VehicleView) {
    const cabin=seated && view==="cabin";
    const now=this.ctx.currentTime;
    const insulation=cabin ? .30 : 1;
    approach(this.filter.frequency,cabin ? 900 : 3800+1900*exposure,now,.24);
    for (const name of cityClips) {
      let layer=this.layers.get(name);
      if (!layer) {
        const buffer=this.buffers.get(name);
        if (!buffer) continue;
        const source=this.ctx.createBufferSource(), gain=this.ctx.createGain();
        source.buffer=buffer; source.loop=true; gain.gain.value=0;
        source.connect(gain).connect(this.filter);
        source.start(0, buffer.duration * (name === "air" ? .61 : name === "distant" ? .33 : 0));
        layer={source,gain}; this.layers.set(name,layer);
      }
      const volume=name==="rooftop" ? .08+.34*exposure :
        name==="distant" ? .055+.12*exposure : .11-.045*exposure;
      // Broad, independent drift in the diffuse layers avoids a shared repeating swell.
      const period = name === "air" ? 31 : name === "distant" ? 47 : 73;
      const drift = Math.sin(now * 2 * Math.PI / period);
      approach(layer.source.playbackRate, 1 + .014 * drift, now, 1.5);
      const exterior = seated && !cabin ? .86 : 1;
      approach(layer.gain.gain,volume*insulation*exterior*(.97+.03*drift),now,.65);
    }
  }
  dispose() {
    for (const {source,gain} of this.layers.values()) { source.stop();source.disconnect();gain.disconnect(); }
    this.layers.clear(); this.filter.disconnect();
  }
}
