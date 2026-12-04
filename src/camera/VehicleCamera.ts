import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { angleDelta, clamp, walkSurface } from "../player/PlayerMovement";

export const vehicleViews = ["chase", "orbit", "cabin", "bonnet"] as const;
export type VehicleView = typeof vehicleViews[number];
export const viewLabels: Record<VehicleView, string> = { chase: "자동 후방 추적", orbit: "360° 자유 시점", cabin: "운전석 시점", bonnet: "보닛 시점" };
export const rig = {
  chase: { distance: 6.3, height: 2.9, lookAhead: 2.7, yawRate: 10, positionRate: 14, fov: 1.02 },
  orbit: { distance: 6.3, minPitch: -.025, maxPitch: 1.24, fov: 1.0 },
  cabin: { x: -.38, y: 1.22, z: -.12, fov: 1.07, yawLimit: 1.48, pitchLimit: .48 },
  bonnet: { x: 0, y: 1.09, z: 1.30, fov: 1.04 },
  clearance: .28, recovery: 5.5, sensitivity: .006,
};
export class VehicleCamera {
  mode: VehicleView = "chase";
  preferred:VehicleView="chase";
  chaseDistance:number=rig.chase.distance;
  orbitDistance:number=rig.orbit.distance;
  fovScale=1;
  yaw = 0;
  private pitch = .25;
  private initial = true;
  private radius = 0;
  private speed = 0;
  private followY = 0;
  private readonly forward = Vector3.Forward();
  private readonly pivot = new Vector3();
  private readonly target = new Vector3();
  private readonly ray = new Ray(Vector3.Zero(), Vector3.Forward());
  private heading = 0;
  private headTurn = 0;
  private headTilt = 0;
  private lookAhead = 0;
  private aimHeight = 1.03;
  private socketHeight?: number;
  private readonly mount = new Vector3();

  constructor(private readonly settings: typeof rig = rig) {
    this.chaseDistance = this.settings.chase.distance;
    this.orbitDistance = this.settings.orbit.distance;
  }
  reset() { this.mode = this.preferred; this.initial = true; this.speed = 0; this.socketHeight = undefined; }
  cycle() {
    this.mode = vehicleViews[(vehicleViews.indexOf(this.mode) + 1) % vehicleViews.length];
    this.pitch = .25; this.headTurn = this.headTilt = 0;
    this.socketHeight = undefined;
    if(this.mode==="cabin" || this.mode==="bonnet") this.yaw=this.heading;
  }

  update(camera: FreeCamera, pos: Vector3, rotation: Quaternion, speed: number, dt: number,
    dx = 0, dy = 0, sensitivity = 1) {
    const snap = this.initial;
    const blend = (rate: number) => snap ? 1 : 1 - Math.exp(-rate * dt);
    Vector3.LeftHandedForwardReadOnly.rotateByQuaternionToRef(rotation, this.forward);
    if (Math.hypot(this.forward.x, this.forward.z) > .35) this.heading = Math.atan2(this.forward.x, this.forward.z);
    if (this.mode === "cabin" || this.mode === "bonnet") {
      const inside = this.mode === "cabin";
      const seat = inside ? this.settings.cabin : this.settings.bonnet;
      this.mount.set(seat.x,seat.y,seat.z).rotateByQuaternionToRef(rotation,this.mount);
      pos.addToRef(this.mount,camera.position);
      const height = camera.position.y;
      this.socketHeight = clamp((this.socketHeight ?? height) + (height - (this.socketHeight ?? height)) * blend(16),
        height - .055, height + .055);
      camera.position.y = inside ? this.socketHeight : Math.max(.36, this.socketHeight);
      if(inside) {
        this.headTurn=clamp(this.headTurn+dx*this.settings.sensitivity*sensitivity,-this.settings.cabin.yawLimit,this.settings.cabin.yawLimit);
        this.headTilt=clamp(this.headTilt+dy*this.settings.sensitivity*sensitivity,-this.settings.cabin.pitchLimit,this.settings.cabin.pitchLimit);
      }
      this.yaw+=angleDelta(this.heading+(inside?this.headTurn:0),this.yaw)*blend(26);
      camera.rotation.set(inside ? .035+this.headTilt : .055,this.yaw,0);
      camera.minZ=.045;
      camera.fov+=(seat.fov*this.fovScale-camera.fov)*blend(14);
      this.followY=pos.y;
      this.initial=false;
      return;
    }
    if (this.mode === "orbit") {
      this.yaw += dx * this.settings.sensitivity * sensitivity;
      this.pitch = clamp(this.pitch + dy * this.settings.sensitivity * sensitivity, this.settings.orbit.minPitch, this.settings.orbit.maxPitch);
    } else this.yaw += angleDelta(this.heading, this.yaw) * blend(this.settings.chase.yawRate);
    this.speed += (Math.abs(speed) - this.speed) * blend(3.5);
    this.followY += (pos.y - this.followY) * blend(this.settings.chase.positionRate);
    const fast = Math.min(1, this.speed / 22);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.pivot.set(pos.x, Math.max(this.followY + 1.57, pos.y + 1.47), pos.z);
    let desired: number;
    if (this.mode === "orbit") {
      desired = this.orbitDistance;
      this.ray.direction.set(-s * Math.cos(this.pitch), Math.sin(this.pitch), -c * Math.cos(this.pitch));

    } else {
      const back = this.chaseDistance + fast * 1.65;
      this.ray.direction.set(-s * back, this.settings.chase.height - 1.57 + fast * .3, -c * back);
      desired = this.ray.direction.length();
      this.ray.direction.scaleInPlace(1 / desired);

    }
    const orbit = this.mode === "orbit";
    this.lookAhead += ((orbit ? 0 : this.settings.chase.lookAhead + fast * 1.1) - this.lookAhead) * blend(16);
    this.aimHeight += ((orbit ? 1.57 : 1.03) - this.aimHeight) * blend(16);
    this.target.set(pos.x + s * this.lookAhead, this.followY + this.aimHeight, pos.z + c * this.lookAhead);
    this.ray.origin.copyFrom(this.pivot);
    this.ray.length = desired + this.settings.clearance;
    const hit = camera.getScene().pickWithRay(this.ray, mesh => mesh.isEnabled() && !mesh.metadata?.driveable &&
      (mesh.checkCollisions || (this.ray.direction.y < 0 && walkSurface(mesh))));
    const limit = hit?.hit ? Math.max(.01, hit.distance - this.settings.clearance) : desired;
    this.radius = snap || limit < this.radius ? limit : this.radius + (limit - this.radius) * blend(this.settings.recovery);
    this.ray.direction.scaleToRef(this.radius, camera.position).addInPlace(this.pivot);
    camera.position.y = Math.max(.36, camera.position.y);
    camera.minZ = .08;
    camera.fov += ((this.mode === "orbit" ? this.settings.orbit.fov : this.settings.chase.fov)*this.fovScale - camera.fov) * blend(12);
    camera.setTarget(this.target);
    this.initial = false;
  }
}


