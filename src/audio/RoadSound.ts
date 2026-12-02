import { sedanConfig } from "../vehicles/SedanConfig";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";
import type { ChunkData } from "../world/types";
import { chunkId } from "../world/WorldCoordinates";

export type Pavement = "generic" | "asphalt" | "paving_stones" | "concrete";

/** Use the closest mapped centreline within its own road width. Unmapped stretches stay generic. */
export class RoadSurface {
  private x = Infinity;
  private z = Infinity;
  private lastChunk?: ChunkData;
  private material: Pavement = "generic";

  constructor(private readonly chunks: ReadonlyMap<string, ChunkData>, private readonly size: number) {}

  at(x: number, z: number): Pavement {
    if (this.lastChunk && Math.hypot(x - this.x, z - this.z) < .8
        && Math.floor(x / this.size) === this.lastChunk.x && Math.floor(z / this.size) === this.lastChunk.z) return this.material;
    const chunk = this.chunks.get(chunkId(Math.floor(x / this.size), Math.floor(z / this.size)));
    this.lastChunk = chunk;
    this.x = x;
    this.z = z;
    this.material = "generic";
    if (!chunk) return this.material;
    let closest = Infinity;
    for (const road of chunk.roads) {
      for (let i = 1; i < road.points.length; i++) {
        const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i];
        const dx = bx - ax, dz = bz - az;
        const fraction = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = (x - ax - fraction * dx) ** 2 + (z - az - fraction * dz) ** 2;
        if (d >= closest || d > (road.width / 2) ** 2) continue;
        closest = d;
        const tag = road.surface;
        this.material = tag === "asphalt" || tag === "paving_stones" || tag === "concrete" ? tag : "generic";
      }
    }
    return this.material;
  }
}

const ramp = (value: number, low: number, high: number) => Math.max(0, Math.min(1, (value - low) / (high - low)));

export class RoadSound {
  roll = 0;
  rollRate = 1;
  scrub = 0;
  brake = 0;
  wind = 0;
  private slipping = false;

  update(t: VehicleTelemetry, surface: Pavement) {
    let wheelSpeed = 0;
    for (const wheel of t.wheels) {
      if (wheel.grounded) wheelSpeed += Math.abs(wheel.radiansPerSecond) * sedanConfig.tireRadius;
    }
    wheelSpeed /= Math.max(1, t.grounded);
    const speed = t.horizontalSpeed;
    const contact = t.grounded / 4;
    const rolling = Math.min(speed, wheelSpeed);
    const rough = surface === "paving_stones" ? 1.4 : surface === "asphalt" ? .86 : 1;
    this.roll = .37 * rough * contact * Math.sqrt(ramp(rolling, .22, 30));
    this.rollRate = (.65 + .75 * ramp(rolling, 0, 26)) * rough;
    this.wind = .32 * ramp(speed, 1.5, 34) ** 1.35;
    const lateral = ramp(t.slip, .065, .37);
    const brakingSlip = t.brake * ramp(t.deceleration, 1, 6) * ramp(t.brakeSaturation, .07, .48);
    const slip = Math.max(lateral, brakingSlip) * ramp(speed, 1, 6) * contact;
    this.slipping = slip > (this.slipping ? .065 : .13);
    this.scrub = this.slipping ? .36 * slip : 0;
    this.brake = .20 * t.brake * contact * ramp(speed, .32, 6) * ramp(t.deceleration, .3, 7)
      * (1 - .8 * slip);
  }
}
