import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";

export type Layer = "idle" | "cruise" | "pull" | "intake";
export type Clip = Layer | "start" | "stop";
export interface EngineProfile {
  directory: string;
  cylinders: number;
  /** Optional electric motor tone order per shaft revolution. */
  motorOrder?: number;
  layers: readonly { name: Layer; referenceRpm: number }[];
}

export const sedanSound = {
  directory: "audio/sedan/",
  cylinders: 4,
  // Tuned four-cylinder-equivalent firing orders in the exported loops.
  // The original recording has no tachometer. Intake is broadband texture.
  layers: [
    { name: "idle", referenceRpm: 1200 },
    { name: "cruise", referenceRpm: 1800 },
    { name: "pull", referenceRpm: 2700 },
    { name: "intake", referenceRpm: 3200 },
  ],
} as const satisfies EngineProfile;

const halfPi = Math.PI / 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function smooth(low: number, high: number, value: number) {
  const x = clamp((value - low) / (high - low));
  return x * x * (3 - 2 * x);
}

/** Pitch follows the same crank speed as the continuous combustion oscillator.
 *  The intake recording has no reliable pitched order: preserve its formants.
 */
export function layerRate(name: Layer, rpm: number, referenceRpm: number) {
  if (name === "intake") return .90 + .22 * smooth(.35, 1.7, rpm / referenceRpm);
  return rpm / referenceRpm;
}

export class EngineMix {
  readonly gain: Record<Layer, number> = { idle: 0, cruise: 0, pull: 0, intake: 0 };
  firingHz = 0;
  bodyGain = 0;
  recordingLevel = 0;

  update(t: VehicleTelemetry, profile: EngineProfile) {
    this.firingHz = t.rpm * (profile.motorOrder ?? profile.cylinders / 2) / 60;
    const pedal = t.brake > 0 ? 0 : Math.abs(t.throttle);
    const delivered = clamp(.85 * t.load + .15 * pedal);
    // The torque interruption changes timbre. The drivetrain itself supplies the RPM drop.
    const effort = delivered * (t.shifting ? .63 : 1);
    const overrun = t.gear === "N" ? 0 : smooth(1, 8, t.horizontalSpeed) * (1 - smooth(.015, .15, pedal));
    const register = smooth(950, 2050, t.rpm);
    const high = smooth(1600, 3550, t.rpm);

    // Three equal-power splits: idle/running, coast/pull, mechanical/intake.
    // At a steady load the squared gains sum to recordingLevel² across the entire sweep.
    const coastPull = .04 + .34 * high;
    const pullAngle = halfPi * (coastPull + (1 - coastPull) * effort);
    const intakeAngle = .34 * effort * smooth(1000, 4100, t.rpm);
    this.recordingLevel = .69 + .15 * effort + .05 * overrun;
    const mechanical = this.recordingLevel * Math.cos(intakeAngle);
    const running = mechanical * Math.sin(halfPi * register);
    this.gain.idle = mechanical * Math.cos(halfPi * register);
    this.gain.cruise = running * Math.cos(pullAngle);
    this.gain.pull = running * Math.sin(pullAngle);
    this.gain.intake = this.recordingLevel * Math.sin(intakeAngle);
    this.bodyGain = .063 + .049 * effort + .015 * overrun;
  }
}
