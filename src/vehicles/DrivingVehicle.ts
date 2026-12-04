import { touringSedan, type VehicleDefinition } from "./VehicleDefinition";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { PhysicsWorld } from "../physics/PhysicsWorld";
import { contactShadow } from "../rendering/ContactShadow";
import { SedanPhysics, type SedanControls } from "./SedanPhysics";
import { SedanVisual } from "./SedanVisual";

export const pickup = { position: new Vector3(-33.758, .018, -25.886), yaw: 1.219245 };
const trial = { position: new Vector3(7.13, .012, 11.96), yaw: Math.atan2(-5.57, -2.13) };

// Eastbound carriageway of Seocho-daero, inside the west slice.
const seochoTrial = { position: new Vector3(-100,.018,-45.8), yaw: Math.atan2(.933,.36) };

export class DrivingVehicle {
  get id(){return this.definition.id;}
  private readonly shadow;
  private readonly casters;
  private readonly walkHull;
  private readonly previous = new Vector3();
  private readonly previousRotation = Quaternion.Identity();

  static async create(world: PhysicsWorld, shadows: ShadowGenerator, testDrive: boolean, definition: VehicleDefinition=touringSedan, mobile=false, westApproach=false) {
    const pose = testDrive ? (westApproach ? seochoTrial : trial) : pickup;
    const car = new SedanPhysics(world, pose.position, pose.yaw,definition.physics);
    const view = new TransformNode("sedan interpolated pose", world.scene);
    view.rotationQuaternion = Quaternion.Identity();
    try {
      const p=definition.physics;
      const visual = await SedanVisual.load(world.scene, view,{frontAxleZ:p.halfWheelbase,rearAxleZ:-p.halfWheelbase,trackHalfWidth:p.halfTrack,tireRadius:p.tireRadius},definition.models[mobile?"mobile":"high"],definition.finish);
      return new DrivingVehicle(world, car, visual, shadows, view,definition);
    } catch (cause) {
      car.dispose(); view.dispose();
      throw new Error("시운전 차량을 불러오지 못했습니다. 연결을 확인하고 다시 시작하세요.", { cause });
    }
  }

  private constructor(readonly world: PhysicsWorld, readonly car: SedanPhysics, private readonly visual: SedanVisual,
    private readonly shadows: ShadowGenerator, readonly view: TransformNode, readonly definition:VehicleDefinition) {
    visual.bindInstruments(definition.instruments);
    const envelope = visual.meshes.find(mesh => mesh.name === "vehicle_shadow_hull");
    if (envelope) envelope.layerMask = 0;
    this.casters = envelope ? [envelope] : visual.meshes;
    for (const mesh of this.casters) shadows.addShadowCaster(mesh, false);
    this.shadow = contactShadow(world.scene, "sedan tire contact", definition.physics.width+.47, definition.physics.length+.07);
    this.walkHull = CreateBox("sedan walking collision", {width:definition.physics.width-.01,height:definition.hullHeight,depth:definition.physics.length},world.scene);
    this.walkHull.isVisible = false;
    this.walkHull.metadata = { driveable: true };
    this.walkHull.checkCollisions = true;
    this.walkHull.parent = view;
    this.walkHull.position.y = .75;
    this.recordPose();
    this.present(1);
  }

  private recordPose() {
    this.previous.copyFrom(this.car.root.position);
    this.previousRotation.copyFrom(this.car.root.rotationQuaternion!);
  }
  private readonly beforeStep = () => { this.recordPose(); this.car.beforeStep(); };

  advance(dt: number, controls: SedanControls) {
    this.car.setControls(controls);
    this.present(this.world.advance(dt, this.beforeStep, this.car.afterStep));
  }

  private present(alpha: number) {
    Vector3.LerpToRef(this.previous, this.car.root.position, alpha, this.view.position);
    Quaternion.SlerpToRef(this.previousRotation, this.car.root.rotationQuaternion!, alpha, this.view.rotationQuaternion!);
    this.view.computeWorldMatrix(true);
    this.visual.updateInstruments(Math.abs(this.car.speed) * 3.6, this.car.rpm);
    this.visual.updateWheels(this.car.wheels);
    const p = this.view.position;
    this.visual.updateReflection(p.x, p.z);
    this.shadow.mesh.position.set(p.x, .023, p.z);
    this.shadow.mesh.rotation.y = this.view.rotationQuaternion!.toEulerAngles().y;
    this.shadow.mesh.setEnabled(this.car.groundedWheels > 0);
  }

  dispose() {
    for (const mesh of this.casters) this.shadows.removeShadowCaster(mesh, false);
    this.shadow.dispose(); this.visual.dispose(); this.view.dispose(); this.car.dispose();
  }
}
