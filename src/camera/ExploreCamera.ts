import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { ExploreInput } from "../input/ExploreInput";
import {
  angleDelta, clamp, EYE_HEIGHT, movementAxes, PlayerMovement, WORLD_EDGE_MARGIN,
} from "../player/PlayerMovement";
import type { WorldManifest } from "../world/types";

const SENSITIVITY = 0.0026;
const CHASE_DISTANCE = 4.76;
const SHOULDER_OFFSET = 0.52;
const CAMERA_CLEARANCE = 0.24;
const GROUND_FOV = 0.97;
const CHASE_FOV = 0.89;
export type ExploreMode = "third" | "first" | "fly";

export class ExploreCamera {
  readonly camera: FreeCamera;
  readonly player: PlayerMovement;
  readonly velocity = new Vector3();
  private yaw: number;
  private pitch = 0.15;
  private walkYaw: number;
  private walkPitch = 0.15;
  private modeValue: ExploreMode = "third";
  private readonly vector = new Vector3();
  private readonly target = new Vector3();
  private readonly followTarget = new Vector3();
  private readonly eye = new Vector3();
  private readonly obstruction = new Ray(Vector3.Zero(), Vector3.Forward());
  private chaseDistance = CHASE_DISTANCE;

  constructor(private readonly scene: Scene, private readonly manifest: WorldManifest) {
    this.player = new PlayerMovement(scene, manifest);
    this.yaw = this.walkYaw = manifest.spawn.heading;
    this.camera = new FreeCamera("explorer", this.player.position.clone(), scene);
    this.camera.minZ = 0.15;
    this.camera.maxZ = 1100;
    this.camera.fov = CHASE_FOV;
    this.camera.ellipsoid.set(0.25, 0.25, 0.25);
    this.camera.inertia = 0;
  }

  get mode() {
    return this.modeValue;
  }

  get flying() {
    return this.modeValue === "fly";
  }

  get anchor() {
    return this.flying ? this.camera.position : this.player.position;
  }

  initialize() {
    this.player.initialize();
    this.placePlayerCamera(1, true);
  }

  resumeAt(position: Vector3) {
    this.player.placeAt(position);
    this.camera.minZ = .15;
    this.camera.fov = this.modeValue === "first" ? GROUND_FOV : CHASE_FOV;
    this.placePlayerCamera(1, true);
  }

  toggle() {
    this.stop();
    if (this.modeValue === "third") {
      this.modeValue = "first";
      this.camera.fov = GROUND_FOV;
      this.pitch = clamp(this.pitch - 0.15, -1.35, 1.35);
    } else if (this.modeValue === "first") {
      this.modeValue = "fly";
      this.walkPitch = this.pitch;
      this.walkYaw = this.yaw;
      this.camera.checkCollisions = true;
      return;
    } else {
      this.modeValue = "third";
      this.camera.fov = CHASE_FOV;
      this.yaw = this.walkYaw;
      this.pitch = clamp(this.walkPitch + 0.15, -0.45, 1.13);
      this.camera.checkCollisions = false;
    }
    this.placePlayerCamera(1, true);
  }

  update(input: ExploreInput, dt: number,sensitivity=1) {
    const look = input.consumeLook();
    this.yaw = (this.yaw + look.x * SENSITIVITY*sensitivity) % (2 * Math.PI);
    const third = this.modeValue === "third";
    this.pitch = clamp(this.pitch + look.y * SENSITIVITY*sensitivity, third ? -0.45 : -1.35, third ? 1.13 : 1.35);

    const jump = input.consumePress("Space");
    if (this.flying) {
      this.updateFlight(input, dt);
      return;
    }

    const previousX = this.player.position.x;
    const previousZ = this.player.position.z;
    this.player.update(input.keys, this.yaw, !third, dt, jump, input.stick);
    const inverseDt = dt > 0 ? 1 / dt : 0;
    this.velocity.set((this.player.position.x - previousX) * inverseDt, 0, (this.player.position.z - previousZ) * inverseDt);
    this.placePlayerCamera(dt);
  }

  private placePlayerCamera(dt: number, immediate = false) {
    const pos = this.player.position;
    this.smoothRotation(dt, immediate);
    if (this.modeValue === "first") {
      this.camera.position.set(pos.x, pos.y + EYE_HEIGHT, pos.z);
      return;
    }

    const { x: pitch, y: heading } = this.camera.rotation;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const horizontal = Math.cos(pitch);
    this.target.set(pos.x, pos.y + 1.60, pos.z);
    if (immediate) this.followTarget.copyFrom(this.target);
    else Vector3.LerpToRef(this.followTarget, this.target, 1 - Math.exp(-16 * dt), this.followTarget);
    this.vector.set(
      -sin * horizontal * CHASE_DISTANCE + cos * SHOULDER_OFFSET,
      Math.sin(pitch) * CHASE_DISTANCE + 0.24,
      -cos * horizontal * CHASE_DISTANCE - sin * SHOULDER_OFFSET,
    );
    // Smooth the follow point while checking occlusion from the player's current position.
    this.vector.addInPlace(this.followTarget).subtractInPlace(this.target);
    const length = this.vector.length();
    this.obstruction.origin.copyFrom(this.target);
    this.vector.scaleToRef(1 / length, this.obstruction.direction);
    this.obstruction.length = length;
    const wall = this.scene.pickWithRay(this.obstruction, mesh => mesh.isEnabled() && mesh.checkCollisions);
    const floor = pos.y + 0.34;
    const floorDistance = this.obstruction.direction.y < -0.001
      ? (floor - this.target.y) / this.obstruction.direction.y
      : length;
    const clearance = Math.max(0.05, Math.min(length, floorDistance, wall?.hit ? wall.distance - CAMERA_CLEARANCE : length));
    this.chaseDistance = immediate || clearance < this.chaseDistance
      ? clearance
      : this.chaseDistance + (clearance - this.chaseDistance) * (1 - Math.exp(-7 * dt));
    this.obstruction.direction.scaleToRef(this.chaseDistance, this.eye);
    this.eye.addInPlace(this.target);
    this.camera.position.copyFrom(this.eye);
  }

  private smoothRotation(dt: number, immediate: boolean) {
    const blend = immediate ? 1 : 1 - Math.exp(-24 * dt);
    this.camera.rotation.y += angleDelta(this.yaw, this.camera.rotation.y) * blend;
    this.camera.rotation.x += (this.pitch - this.camera.rotation.x) * blend;
  }

  private updateFlight(input: ExploreInput, dt: number) {
    const keys=input.keys;
    this.smoothRotation(dt, false);
    const { forward, strafe, sprint } = movementAxes(keys,input.stick);
    const vertical = Number(keys.has("Space")) - Number(keys.has("ControlLeft") || keys.has("ControlRight"));
    const heading = this.camera.rotation.y;
    this.vector.set(
      Math.sin(heading) * forward + Math.cos(heading) * strafe,
      vertical,
      Math.cos(heading) * forward - Math.sin(heading) * strafe,
    );
    if (this.vector.lengthSquared() > 0) this.vector.scaleInPlace((sprint ? 26 : 9)/Math.max(1,this.vector.length()));
    Vector3.LerpToRef(this.velocity, this.vector, 1 - Math.exp(-14 * dt), this.velocity);

    const p = this.camera.position;
    const b = this.manifest.bounds;
    this.camera.cameraDirection.set(
      clamp(p.x + this.velocity.x * dt, b.minX + WORLD_EDGE_MARGIN, b.maxX - WORLD_EDGE_MARGIN) - p.x,
      clamp(p.y + this.velocity.y * dt, EYE_HEIGHT, 95) - p.y,
      clamp(p.z + this.velocity.z * dt, b.minZ + WORLD_EDGE_MARGIN, b.maxZ - WORLD_EDGE_MARGIN) - p.z,
    );
  }

  stop() {
    this.player.stop();
    this.velocity.setAll(0);
    this.camera.cameraDirection.setAll(0);
  }

  dispose() {
    this.player.dispose();
  }
}
