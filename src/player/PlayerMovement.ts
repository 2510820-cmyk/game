import type { StickAxes } from "../input/WalkStick";
import "@babylonjs/core/Collisions/collisionCoordinator";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { WorldManifest } from "../world/types";

import type { FootSurface } from "../audio/FootstepAudio";

export const EYE_HEIGHT = 1.70;
export const WORLD_EDGE_MARGIN = 2;
export const WALK_SPEED = 1.65;
export const RUN_SPEED = 4.15;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const angleDelta = (target: number, current: number) =>
  Math.atan2(Math.sin(target - current), Math.cos(target - current));

export function movementAxes(keys: ReadonlySet<string>, stick?: StickAxes) {
  return {
    forward: stick?.forward || Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown")),
    strafe: stick?.strafe || Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft")),
    sprint: keys.has("ShiftLeft") || keys.has("ShiftRight"),
  };
}

export function walkSurface(mesh: AbstractMesh) {
  return mesh.isEnabled() && (mesh.name === "ground-beyond-slice" || mesh.name.endsWith("/worn-metro-stone") || mesh.name.endsWith("/metro-stairwell") ||
        (mesh.name.startsWith("streets ") && / (pavers|asphalt)$/.test(mesh.name)));
}

export function contactSurface(mesh: AbstractMesh | null): FootSurface {
  if (!mesh || mesh.isDisposed() || !mesh.isEnabled()) return "generic";
  const tag=mesh.metadata?.footSurface;
  if (tag==="concrete" || tag==="asphalt" || tag==="paving_stones" || tag==="stone") return tag;
  if (mesh.name.startsWith("streets ")) {
    if (mesh.name.endsWith(" pavers")) return "paving_stones";
    if (mesh.name.endsWith(" asphalt")) return "asphalt";
  }
  return mesh.name.endsWith("/worn-metro-stone") ? "stone" : "generic";
}

export class PlayerMovement {
  private readonly collider: Mesh;
  private readonly velocity = new Vector3();
  private readonly desiredVelocity = new Vector3();
  private readonly displacement = new Vector3();
  private readonly floorRay = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), 4);
  private floorHeight = 0;
  private floorMesh:AbstractMesh|null=null;
  travel=0;
  landingSpeed=0;
  get footSurface() {return contactSurface(this.floorMesh);}
  private verticalSpeed = 0;
  grounded = true;
  get groundY() { return this.floorHeight; }
  private floorSampleX = Infinity;
  private floorSampleZ = Infinity;
  yaw: number;
  speed = 0;

  constructor(private readonly scene: Scene, private readonly manifest: WorldManifest) {
    const [x, z] = manifest.spawn.position;
    this.yaw = manifest.spawn.heading;
    this.collider = new Mesh("player-ellipsoid", scene);
    this.collider.isVisible = false;
    this.collider.isPickable = false;
    this.collider.ellipsoid.set(0.34, 0.74, 0.34);
    this.collider.ellipsoidOffset.set(0, 0.76, 0);
    this.collider.position.set(x, 0, z);
  }

  get position() {
    return this.collider.position;
  }

  get gait() {
    if (this.speed <= 0.10) return "idle";
    return this.speed > (WALK_SPEED + RUN_SPEED) / 2 ? "run" : "walk";
  }

  placeAt(position: Vector3) {
    this.stop(); this.grounded = true; this.verticalSpeed = 0;
    this.position.copyFrom(position); this.initialize();
  }

  initialize() {
    this.updateFloor();
    this.position.y = this.floorHeight;
  }

  update(keys: ReadonlySet<string>, heading: number, firstPerson: boolean, dt: number, jump = false, stick?:StickAxes) {
    this.travel=0; this.landingSpeed=0;
    if (dt <= 0) return;
    const { forward, strafe, sprint } = movementAxes(keys,stick);
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const targetSpeed = sprint ? RUN_SPEED : WALK_SPEED;
    this.desiredVelocity.set(sin * forward + cos * strafe, 0, cos * forward - sin * strafe);
    const moving = this.desiredVelocity.lengthSquared() > 0;
    if (moving) this.desiredVelocity.scaleInPlace(targetSpeed/Math.max(1,this.desiredVelocity.length()));
    const response = 1 - Math.exp(-(moving ? 10 : 14) * dt);
    Vector3.LerpToRef(this.velocity, this.desiredVelocity, response, this.velocity);
    if (!moving && this.velocity.lengthSquared() < 0.0025) this.velocity.setAll(0);

    const p = this.position;
    const previousX = p.x;
    const previousZ = p.z;
    const b = this.manifest.bounds;
    this.displacement.set(
      clamp(p.x + this.velocity.x * dt, b.minX + WORLD_EDGE_MARGIN, b.maxX - WORLD_EDGE_MARGIN) - p.x,
      0,
      clamp(p.z + this.velocity.z * dt, b.minZ + WORLD_EDGE_MARGIN, b.maxZ - WORLD_EDGE_MARGIN) - p.z,
    );
    if (this.displacement.lengthSquared() > 0) {
      this.collider.computeWorldMatrix(true);
      this.collider.moveWithCollisions(this.displacement);
    }

    const dx = p.x - previousX;
    const dz = p.z - previousZ;
    this.travel=Math.hypot(dx,dz);
    const actualSpeed = this.travel / dt;
    this.speed += (actualSpeed - this.speed) * (1 - Math.exp(-17 * dt));
    if (firstPerson || (moving && actualSpeed > 0.10)) {
      const facing = firstPerson ? heading : Math.atan2(dx, dz);
      this.yaw += angleDelta(facing, this.yaw) * (1 - Math.exp(-14 * dt));
    }

    if (!this.grounded || this.floorMesh?.isDisposed() || Math.hypot(p.x - this.floorSampleX, p.z - this.floorSampleZ) >= 0.08) this.updateFloor();
    if (jump && this.grounded) {
      this.verticalSpeed = 4.7;
      this.grounded = false;
    }
    if (this.grounded && p.y - this.floorHeight <= 0.28) {
      p.y += (this.floorHeight - p.y) * (1 - Math.exp(-25 * dt));
      return;
    }
    this.grounded = false;
    const rise = this.verticalSpeed * dt - 0.5 * 12.5 * dt * dt;
    this.verticalSpeed -= 12.5 * dt;
    if (rise > 0) {
      const previousY = p.y;
      this.collider.computeWorldMatrix(true);
      this.collider.moveWithCollisions(this.displacement.set(0, rise, 0));
      if (p.y - previousY < rise - 0.005) this.verticalSpeed = 0;
    } else {
      const previousY = p.y;
      this.collider.computeWorldMatrix(true);
      this.collider.moveWithCollisions(this.displacement.set(0, rise, 0));
      if (p.y - previousY > rise + 0.005 && p.y > this.floorHeight) this.floorHeight = p.y;
      if (p.y <= this.floorHeight + 0.015) {
        p.y = this.floorHeight;
        this.landingSpeed=Math.max(0,-this.verticalSpeed);
        this.verticalSpeed = 0;
        this.grounded = true;
      }
    }
  }

  private updateFloor() {
    const p = this.position;
    this.floorSampleX = p.x;
    this.floorSampleZ = p.z;
    this.floorRay.origin.set(p.x, p.y + 0.37, p.z);
    const floor = this.scene.pickWithRay(this.floorRay, walkSurface,
    );
    this.floorMesh=floor?.pickedMesh ?? null;
    this.floorHeight = floor?.pickedPoint?.y ?? this.floorHeight;
  }

  stop() {
    this.travel=0; this.landingSpeed=0;
    this.velocity.setAll(0);
    this.speed = 0;
  }

  dispose() {
    this.collider.dispose();
  }
}
