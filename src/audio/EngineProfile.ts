import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";

export const sedanSound = {
  directory: "audio/sedan/",
  cylinders: 4,
  layers: [
    { name: "idle", referenceRpm: 1240 },
    { name: "cruise", referenceRpm: 1300 },
    { name: "pull", referenceRpm: 2480 },
    { name: "intake", referenceRpm: 3200 },
  ],
} as const;
export type Layer = typeof sedanSound.layers[number]["name"];
export type Clip = Layer | "start" | "stop";
export interface EngineProfile {
  directory: string;
  cylinders: number;
  layers: readonly {name: Layer; referenceRpm: number}[];
}
const clamp = (x:number) => Math.max(0,Math.min(1,x));
const smooth = (lo:number, hi:number, x:number) => {
  const u=clamp((x-lo)/(hi-lo));
  return u*u*(3-2*u);
};

export class EngineMix {
  readonly gain: Record<Layer,number> = {idle:0,cruise:0,pull:0,intake:0};
  firingHz=0;
  bodyGain=0;
  update(t: VehicleTelemetry, profile: EngineProfile) {
    // Four-stroke firing order. RPM and shift state come directly from the drivetrain.
    this.firingHz=t.rpm*profile.cylinders/120;
    const pedal=t.brake>0 ? 0 : Math.abs(t.throttle);
    const effort=clamp(.8*t.load+.2*pedal)*(t.shifting ? .70 : 1);
    const idle=1-smooth(900,1950,t.rpm);
    const high=smooth(2300,4750,t.rpm);
    const overrun=t.gear!=="N" && pedal<.03 ? smooth(1,7,t.horizontalSpeed) : 0;
    this.gain.idle=.64*Math.sqrt(idle);
    this.gain.cruise=(.24+.30*(1-effort)+.14*overrun)*Math.sqrt(1-.85*idle);
    this.gain.pull=(.07+.72*effort)*Math.sqrt(1-.94*idle);
    this.gain.intake=effort*(.08+.40*high);
    this.bodyGain=.022+.038*effort+.012*overrun;
  }
}
