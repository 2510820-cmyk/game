import {touringSedan} from "../vehicles/VehicleDefinition";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsShapeCapsule } from "@babylonjs/core/Physics/v2/physicsShape";
import { ProximityCastResult } from "@babylonjs/core/Physics/proximityCastResult";
import { VehicleCamera } from "../camera/VehicleCamera";
import type { ExploreCamera } from "../camera/ExploreCamera";
import type { DrivingVehicle } from "../vehicles/DrivingVehicle";
import type { ChunkManager } from "../world/ChunkManager";
import type { WorldBounds } from "../world/types";
import { walkSurface } from "./PlayerMovement";

export type PlayerState = "OnFoot" | "EnteringVehicle" | "Driving" | "ExitingVehicle";
const interactionRange = 2.3;

export class VehicleInteraction {
  readonly camera: VehicleCamera;
  state: PlayerState;
  hint = "";
  private notice = "";
  private noticeRemaining = 0;
  private transition = 0;
  private readonly local = new Vector3();
  private readonly door = new Vector3();
  private readonly point = new Vector3();
  private readonly exitPoint = new Vector3();
  private readonly ray = new Ray(Vector3.Zero(), Vector3.Forward());
  private readonly capsule;
  private readonly query;
  private readonly result = new ProximityCastResult();
  private readonly other = new ProximityCastResult();

  constructor(readonly vehicle: Pick<DrivingVehicle, "world" | "car"> & Partial<Pick<DrivingVehicle,"definition">>, private readonly explorer: ExploreCamera,
    private readonly chunks: Pick<ChunkManager, "readyAt">, private readonly bounds: WorldBounds, testDrive: boolean) {
    this.camera=new VehicleCamera(this.definition.camera);
    this.state = testDrive ? "Driving" : "OnFoot";
    this.capsule = new PhysicsShapeCapsule(new Vector3(0,.39,0),new Vector3(0,1.38,0),.34,vehicle.world.scene);
    this.query = {shape:this.capsule, position:this.point, rotation:Quaternion.Identity(),maxDistance:0.012,shouldHitTriggers:false};
  }
  private get definition(){return this.vehicle.definition ?? touringSedan;}
  get seated() { return this.state === "Driving" || this.state === "ExitingVehicle"; }

  private toWorld(x: number,y: number,z: number,out: Vector3) {
    Vector3.TransformCoordinatesToRef(this.local.set(x,y,z), this.vehicle.car.root.getWorldMatrix(),out);
  }
  private blocked(from: Vector3, to: Vector3) {
    this.ray.origin.copyFrom(from);
    to.subtractToRef(from,this.ray.direction);
    this.ray.length = this.ray.direction.length();
    if (this.ray.length < .01) return false;
    this.ray.direction.scaleInPlace(1/this.ray.length);
    return !!this.vehicle.world.scene.pickWithRay(this.ray,m=>m.checkCollisions && !m.metadata?.driveable && m.isEnabled(),true)?.hit;
  }
  canEnter() {
    const car = this.vehicle.car, player = this.explorer.player;
    if (this.explorer.flying || !player.grounded || car.horizontalSpeed > 1/3.6 || car.groundedWheels < 3) return false;
    this.toWorld(...this.definition.door,this.door);
    this.point.copyFrom(player.position); this.point.y += .85;
    if (Vector3.DistanceSquared(this.point,this.door)>interactionRange**2) return false;
    // A player on the passenger side cannot reach through the body.
    const [x, y, z] = this.definition.door;
    this.toWorld(x - Math.sign(x) * .2, y, z, this.local);
    const side = (this.point.x-this.local.x)*(this.door.x-this.local.x)+(this.point.z-this.local.z)*(this.door.z-this.local.z);
    return side>0 && !this.blocked(this.point,this.door);
  }

  private safeExit() {
    const scene = this.vehicle.world.scene, b = this.bounds;
    for (const [x,z] of this.definition.exits) {
      this.toWorld(x,0,z,this.point);
      if (this.point.x < b.minX+2 || this.point.x > b.maxX-2 || this.point.z<b.minZ+2 || this.point.z>b.maxZ-2 ||
        !this.chunks.readyAt(this.point.x,this.point.z)) continue;
      this.ray.origin.copyFrom(this.point); this.ray.origin.y += 1.25;
      this.ray.direction.set(0,-1,0); this.ray.length=2.2;
      const floor = scene.pickWithRay(this.ray,walkSurface)?.pickedPoint;
      if (!floor || Math.abs(floor.y-this.point.y)>.55) continue;
      this.point.copyFrom(floor);
      this.vehicle.world.plugin.shapeProximity(this.query,this.result,this.other);
      if (this.other.hasHit) continue;
      this.exitPoint.copyFrom(this.point);
      this.point.y += .85;
      this.toWorld(0,.85,0,this.door);
      if (this.blocked(this.door,this.point)) continue;
      // Include render-side street props that only participate in character collision.
      let clear=true;
      for(const height of [.38,1.05,1.54]) {
        for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          this.ray.origin.copyFrom(this.exitPoint); this.ray.origin.y+=height;
          this.ray.direction.set(dx,0,dz); this.ray.length=.39;
          if(scene.pickWithRay(this.ray,m=>m.isEnabled()&&m.checkCollisions&&!m.metadata?.driveable,true)?.hit) {clear=false;break;}
        }
        if(!clear) break;
      }
      if(clear) return true;
    }
    return false;
  }

  request() {
    if(this.state==="OnFoot") {
      if(!this.canEnter()) return false;
      this.explorer.stop();
      this.state="EnteringVehicle";
    } else if(this.state==="Driving") {
      if(this.vehicle.car.horizontalSpeed>1/3.6 || this.vehicle.car.groundedWheels<3 || !this.safeExit()) {
        this.notice=this.vehicle.car.horizontalSpeed>1/3.6 ? "정차 후 하차할 수 있습니다" : "하차할 공간이 필요합니다";
        this.noticeRemaining=2.2;
        return false;
      }
      this.state="ExitingVehicle";
    } else return false;
    this.notice=""; this.transition=.16;
    return true;
  }
  update(dt:number) {
    if (this.state==="EnteringVehicle" || this.state==="ExitingVehicle") {
      this.transition -= dt;
      if(this.transition<=0) {
        if(this.state==="EnteringVehicle") { this.state="Driving"; this.camera.reset(); }
        else {
          if(this.safeExit()) {
            this.explorer.resumeAt(this.exitPoint);
            this.state="OnFoot";
          } else { this.state="Driving"; this.notice="하차할 공간이 필요합니다"; this.noticeRemaining=2.2; }
        }
      }
    }
    if (this.seated) this.toWorld(...this.definition.seat, this.explorer.player.position);
    this.noticeRemaining = Math.max(0, this.noticeRemaining - dt);
    this.hint = this.noticeRemaining > 0 ? this.notice :
      this.state==="OnFoot" && this.canEnter() ? "차량 탑승" : this.state==="Driving" ? "차량 하차" : "";
  }
  dispose() { this.capsule.dispose(); }
}
