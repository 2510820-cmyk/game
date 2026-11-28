import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { ExploreInput } from "../input/ExploreInput";
import type { WorldManifest } from "../world/types";

const EYE_HEIGHT = 1.70;
const DISTANCE_FROM_EDGE = 2;
const SENSITIVITY = 0.0026;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export class ExploreCamera {
  readonly camera: FreeCamera;
  flying = false;
  readonly velocity = new Vector3();
  private yaw: number;
  private pitch = 0.01;
  private readonly movement = new Vector3();

  constructor(scene: Scene, private readonly manifest: WorldManifest) {
    const [x, z] = manifest.spawn.position;
    this.yaw = manifest.spawn.heading;
    this.camera = new FreeCamera("explorer", new Vector3(x, EYE_HEIGHT, z), scene);
    this.camera.minZ = 0.25;
    this.camera.maxZ = 420;
    this.camera.fov = 0.97;
    this.camera.ellipsoid.set(0.31, 0.67, 0.31);
    this.camera.ellipsoidOffset.set(0, -0.75, 0);
    this.camera.checkCollisions = true;
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  toggle() {
    if (this.flying && this.camera.position.y > EYE_HEIGHT + 2) return;
    this.flying = !this.flying;
    this.velocity.setAll(0);
  }

  update(input: ExploreInput, dt: number) {
    const look = input.consumeLook();
    this.yaw = (this.yaw + look.x * SENSITIVITY) % (2 * Math.PI);
    this.pitch = clamp(this.pitch + look.y * SENSITIVITY, -1.35, 1.35);
    const rotationBlend = 1 - Math.exp(-25 * dt);
    const dyaw = Math.atan2(Math.sin(this.yaw - this.camera.rotation.y), Math.cos(this.yaw - this.camera.rotation.y));
    this.camera.rotation.y += dyaw * rotationBlend;
    this.camera.rotation.x += (this.pitch - this.camera.rotation.x) * rotationBlend;

    const keys = input.keys;
    const forward = Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown"));
    const strafe = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
    const vertical = this.flying ? Number(keys.has("Space")) - Number(keys.has("ControlLeft") || keys.has("ControlRight")) : 0;
    const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const speed = this.flying ? (sprint ? 26 : 9) : (sprint ? 6 : 3.8);
    const heading = this.camera.rotation.y;
    this.movement.set(Math.sin(heading) * forward + Math.cos(heading) * strafe, vertical, Math.cos(heading) * forward - Math.sin(heading) * strafe);
    if (this.movement.lengthSquared() > 0) this.movement.normalize().scaleInPlace(speed);
    Vector3.LerpToRef(this.velocity, this.movement, 1 - Math.exp(-14 * dt), this.velocity);

    const p = this.camera.position;
    const b = this.manifest.bounds;
    this.camera.cameraDirection.set(
      clamp(p.x + this.velocity.x * dt, b.minX + DISTANCE_FROM_EDGE, b.maxX - DISTANCE_FROM_EDGE) - p.x,
      clamp(this.flying ? p.y + this.velocity.y * dt : EYE_HEIGHT, EYE_HEIGHT, 95) - p.y,
      clamp(p.z + this.velocity.z * dt, b.minZ + DISTANCE_FROM_EDGE, b.maxZ - DISTANCE_FROM_EDGE) - p.z,
    );
  }

  stop() {
    this.velocity.setAll(0);
    this.camera.cameraDirection.setAll(0);
  }
}
