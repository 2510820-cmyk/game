/** One live, read-only view of the most recent Havok step. SI units except RPM and km/h. */
export interface VehicleTelemetry {
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  readonly horizontalSpeed: number; readonly forwardSpeed: number; readonly kmh: number;
  readonly rpm: number; readonly gear: string; readonly shifting: boolean;
  readonly throttle: number; readonly brake: number; readonly steer: number;
  /** Delivered torque fraction and lateral contact speed normalized to the tire's travel speed. */
  readonly load: number; readonly slip: number;
  /** Filtered horizontal deceleration in m/s² and estimated brake demand beyond available grip. */
  readonly deceleration: number; readonly brakeSaturation: number;
  readonly grounded: number; readonly impactSerial: number; readonly impactImpulse: number;
  readonly impactTarget: "building" | "parked-car" | "boundary" | "fixture" | "other";
  readonly wheels: ReadonlyArray<{readonly grounded:boolean; readonly radiansPerSecond:number}>;
}
export function dashboardSpeed(horizontalMps:number) {
  return horizontalMps < .18 ? 0 : Math.round(horizontalMps * 3.6);
}
