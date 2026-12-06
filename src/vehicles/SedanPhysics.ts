import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsRaycastResult, type IRaycastQuery } from "@babylonjs/core/Physics/physicsRaycastResult";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PHYSICS_STEP, type PhysicsWorld } from "../physics/PhysicsWorld";
import { sedanConfig } from "./SedanConfig";

import { dashboardSpeed, type VehicleTelemetry } from "./VehicleTelemetry";

export interface SedanControls {
  /** Signed accelerator. Reverse first brakes forward motion, and vice versa. */
  throttle: number;
  /** Negative for left steering, positive for right. */
  steering: number;
  brake: boolean | number;
}

export interface SedanWheelState {
  /** Local visual pivot height above the sedan's contact anchor. */
  height: number;
  /** Local yaw and axle roll, in radians. */
  steering: number;
  rotation: number;
  grounded: boolean;
  /** Suspension compression in metres. */
  compression: number;
  radiansPerSecond: number;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const tau = 2 * Math.PI;

const wheelMounts = (config: typeof sedanConfig) => [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
].map(([side, axle]) => new Vector3(side * config.halfTrack, config.mountHeight, axle * config.halfWheelbase));

function torqueAt(rpm: number, config: typeof sedanConfig) {
  for (let i = 1; i < config.engineTorque.length; i++) {
    const [highRpm, highTorque] = config.engineTorque[i];
    if (rpm > highRpm) continue;
    const [lowRpm, lowTorque] = config.engineTorque[i - 1];
    const mix = clamp((rpm - lowRpm) / (highRpm - lowRpm), 0, 1);
    return lowTorque + (highTorque - lowTorque) * mix;
  }
  return config.engineTorque[config.engineTorque.length - 1][1];
}

export class SedanPhysics {
  readonly root: TransformNode;
  readonly velocity = new Vector3();
  /** Signed forward velocity and unsigned horizontal velocity, in m/s. */
  speed = 0;
  horizontalSpeed = 0;
  rpm: number = sedanConfig.idleRpm;
  gear: "D" | "N" | "R" = "N";
  gearNumber = 0;
  braking = true;
  steering = 0;
  wheelAngle = 0;
  groundedWheels = 0;
  /** Ordered front-left, front-right, rear-left, rear-right. */
  readonly wheels: readonly SedanWheelState[] = [0,1,2,3].map(() => ({
    height: sedanConfig.tireRadius,
    steering: 0,
    rotation: 0,
    grounded: false,
    compression: 0, radiansPerSecond: 0,
  }));
  readonly wheelHeights = new Float32Array(4).fill(sedanConfig.tireRadius);

  private readonly chassis: ReturnType<PhysicsWorld["box"]>;
  private readonly query: IRaycastQuery;
  private readonly ray = new PhysicsRaycastResult();
  private readonly input = { throttle: 0, steering: 0, brake: 1 };
  private readonly up = new Vector3();
  private readonly forward = new Vector3();
  private readonly right = new Vector3();
  private readonly angularVelocity = new Vector3();
  private readonly mount = new Vector3();
  private readonly rayEnd = new Vector3();
  private readonly lever = new Vector3();
  private readonly wheelVelocity = new Vector3();
  private readonly tireForward = new Vector3();
  private readonly tireRight = new Vector3();
  private readonly force = new Vector3();
  private shiftRemaining = 0;
  private disposed = false;
  private readonly sample = { x:0,y:0,z:0,yaw:0, horizontalSpeed:0,forwardSpeed:0,kmh:0,
    rpm:Number(sedanConfig.idleRpm),gear:"N",shifting:false,throttle:0,brake:0,steer:0,load:0,slip:0,
    deceleration:0,brakeSaturation:0,grounded:0,impactSerial:0,impactImpulse:0,impactTarget:"other" as VehicleTelemetry["impactTarget"],wheels:this.wheels };
  get telemetry(): VehicleTelemetry { return this.sample; }
  private clock = 0;
  private lastImpact = -Infinity;
  private readonly contacts = new WeakMap<object, { seen: number; started: number; emittedAt: number }>();
  private stepImpulse = 0;
  private stepTarget: VehicleTelemetry["impactTarget"] = "other";
  private readonly collisionObserver;

  private readonly mounts: Vector3[];
  private readonly peakTorque:number;
  constructor(private readonly world: PhysicsWorld, spawn: Vector3, yaw: number, private readonly config=sedanConfig) {
    this.mounts=wheelMounts(config);
    this.peakTorque=Math.max(...config.engineTorque.map(entry=>entry[1]));
    this.sample.rpm=this.rpm=config.idleRpm;
    this.wheelHeights.fill(config.tireRadius);
    for(const wheel of this.wheels) wheel.height=config.tireRadius;
    const bodyPosition = new Vector3(spawn.x, spawn.y + this.config.chassisOffset, spawn.z);
    this.chassis = world.box("sedan chassis", bodyPosition,
      new Vector3(this.config.width, this.config.chassisHeight, this.config.length), this.config.mass, yaw);
    this.chassis.shape.material = { friction: 0.34, restitution: 0.03 };
    this.chassis.body.setLinearDamping(0.025);
    this.chassis.body.setAngularDamping(0.52);
    this.root = new TransformNode("sedan contact anchor", world.scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    this.query = { ignoreBody: this.chassis.body, shouldHitTriggers: false };
    this.chassis.body.setCollisionCallbackEnabled(true);
    this.collisionObserver = this.chassis.body.getCollisionObservable().add(event => {
      const other = event.collidedAgainst;
      const name = other.transformNode.name;
      if (name === "district-road-foundation") return;
      // Havok can report several contact points for one body in a single step.
      // The first point may carry zero impulse. Use the strongest initial hit.
      let contact = this.contacts.get(other);
      if (!contact || this.clock - contact.seen >= .35) {
        contact = { seen: this.clock, started: this.clock, emittedAt: -Infinity };
        this.contacts.set(other, contact);
      }
      contact.seen = this.clock;
      if (event.impulse < 160 || this.clock - contact.started > .12 ||
          (contact.emittedAt !== -Infinity && contact.emittedAt !== this.clock) ||
          this.clock - this.lastImpact < .16) return;
      contact.emittedAt = this.clock;
      if (event.impulse <= this.stepImpulse) return;
      this.stepImpulse = event.impulse;
      this.stepTarget = name.startsWith("vehicle-building-walls/") ? "building"
        : name.startsWith("vehicle-obstacle/traffic/") ? "parked-car"
        : name.startsWith("vehicle-boundary-") ? "boundary" : name.startsWith("vehicle-obstacle/") ? "fixture" : "other";
    });
    this.afterStep();
  }

  private surveyVelocity?: {linear:Vector3; angular:Vector3};
  holdForSurvey(hold:boolean) {
    const body=this.chassis.body;
    if (hold && !this.surveyVelocity) {
      this.surveyVelocity={linear:body.getLinearVelocity(),angular:body.getAngularVelocity()};
      body.setMotionType(PhysicsMotionType.STATIC);
    } else if (!hold && this.surveyVelocity) {
      body.setMotionType(PhysicsMotionType.DYNAMIC);
      body.setLinearVelocity(this.surveyVelocity.linear);
      body.setAngularVelocity(this.surveyVelocity.angular);
      this.surveyVelocity=undefined;
    }
  }

  setControls(controls: SedanControls) {
    this.input.throttle = clamp(controls.throttle, -1, 1);
    this.input.steering = clamp(controls.steering, -1, 1);
    this.input.brake = clamp(Number(controls.brake), 0, 1);
  }

  readonly beforeStep = () => {
    if (this.disposed) return;
    const chassisSpeed = Math.abs(this.speed);
    const opposite = this.input.throttle * this.speed < 0 && chassisSpeed > this.config.brakeChangeDirectionSpeed;
    const brake = Math.max(this.input.brake, opposite ? Math.abs(this.input.throttle) : 0);
    this.braking = brake > 0.04;
    const accelerator = brake > 0 ? 0 : this.input.throttle;
    const fade = clamp(chassisSpeed / this.config.steeringFadeSpeed, 0, 1);
    const steerLimit = this.config.maximumSteeringAngle
      + (this.config.highSpeedSteeringAngle - this.config.maximumSteeringAngle) * fade;
    this.steering += (this.input.steering * steerLimit - this.steering)
      * (1 - Math.exp(-this.config.steeringResponse * PHYSICS_STEP));
    const driveForce = this.drivetrain(accelerator, chassisSpeed);
    this.sample.brake = brake;
    this.sample.throttle = this.input.throttle;
    this.sample.steer = this.input.steering;
    this.sample.slip = 0;
    this.sample.brakeSaturation = 0;
    this.clock += PHYSICS_STEP;
    this.chassis.body.getAngularVelocityToRef(this.angularVelocity);
    this.groundedWheels = 0;
    for (let i = 0; i < this.mounts.length; i++) this.applyWheel(i, driveForce, brake);
    this.force.set(-this.velocity.x * this.horizontalSpeed * this.config.drag, 0,
      -this.velocity.z * this.horizontalSpeed * this.config.drag);
    this.chassis.body.applyForce(this.force, this.chassis.node.position);
    this.wheelAngle = (this.wheelAngle + this.speed / this.config.tireRadius * PHYSICS_STEP) % tau;
  };

  /** Updates the visual-only anchor after Havok synchronizes its dynamic chassis. */
  readonly afterStep = () => {
    if (this.disposed) return;
    if (this.stepImpulse > 0) {
      this.sample.impactImpulse = this.stepImpulse;
      this.sample.impactTarget = this.stepTarget;
      this.sample.impactSerial++;
      this.lastImpact = this.clock;
      this.stepImpulse = 0;
    }
    const node = this.chassis.node;
    const transform = node.computeWorldMatrix(true);
    Vector3.TransformNormalToRef(Vector3.LeftHandedForwardReadOnly, transform, this.forward).normalize();
    Vector3.TransformNormalToRef(Vector3.RightReadOnly, transform, this.right).normalize();
    Vector3.TransformNormalToRef(Vector3.UpReadOnly, transform, this.up).normalize();
    this.up.scaleToRef(this.config.chassisOffset, this.root.position);
    node.position.subtractToRef(this.root.position, this.root.position);
    this.root.rotationQuaternion!.copyFrom(node.rotationQuaternion!);
    this.root.computeWorldMatrix(true);
    this.chassis.body.getLinearVelocityToRef(this.velocity);
    this.speed = Vector3.Dot(this.velocity, this.forward);
    const previousSpeed = this.horizontalSpeed;
    this.horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const t = this.sample, p = this.root.position;
    const deceleration = Math.max(0, (previousSpeed - this.horizontalSpeed) / PHYSICS_STEP);
    t.deceleration += .16 * (deceleration - t.deceleration);
    t.x=p.x; t.y=p.y; t.z=p.z; t.yaw=Math.atan2(this.forward.x,this.forward.z);
    t.forwardSpeed=this.speed; t.horizontalSpeed=this.horizontalSpeed; t.kmh=dashboardSpeed(this.horizontalSpeed);
    t.rpm=this.rpm; t.gear=this.gear === "D" ? "D"+this.gearNumber : this.gear;
    t.grounded=this.groundedWheels; t.shifting=this.shiftRemaining>0;
  };

  private drivetrain(accelerator: number, speed: number) {
    const pedal = Math.abs(accelerator);
    const nextGear = this.speed < -0.32 || (accelerator < 0 && speed < this.config.brakeChangeDirectionSpeed)
      ? "R" : this.speed > 0.32 || accelerator > 0 ? "D" : "N";
    if (nextGear !== this.gear) {
      this.gear = nextGear;
      this.gearNumber = nextGear === "D" ? 1 : nextGear === "R" ? -1 : 0;
      this.shiftRemaining = 0;
    }

    const wheelRpm = speed * 60 / (tau * this.config.tireRadius);
    this.shiftRemaining = Math.max(0, this.shiftRemaining - PHYSICS_STEP);
    if (this.gear === "D" && this.shiftRemaining === 0) {
      const gearedRpm = wheelRpm * this.config.finalDrive * this.config.gears[this.gearNumber - 1];
      if (gearedRpm > 2750 + 1800 * pedal && this.gearNumber < this.config.gears.length) {
        this.gearNumber++;
        this.shiftRemaining = this.config.shiftDuration;
      } else if (gearedRpm < 1370 + 600 * pedal && this.gearNumber > 1) {
        this.gearNumber--;
        this.shiftRemaining = this.config.shiftDuration;
      }
    }

    const ratio = this.gear === "R" ? this.config.reverseGear : this.gear === "D" ? this.config.gears[this.gearNumber - 1] : 0;
    const gearedRpm = wheelRpm * this.config.finalDrive * ratio;
    const freeRpm = this.config.idleRpm + pedal * 1400;
    const targetRpm = clamp(Math.max(gearedRpm, freeRpm), this.config.idleRpm, this.config.redlineRpm);
    this.rpm += (targetRpm - this.rpm) * (1 - Math.exp(-12 * PHYSICS_STEP));
    const maxSpeed = accelerator < 0 ? this.config.reverseSpeedLimit : this.config.forwardSpeedLimit;
    const speedFade = clamp((maxSpeed - speed) / (accelerator < 0 ? 1.7 : 3.4), 0, 1);
    const rpmFade = clamp((this.config.redlineRpm - this.rpm) / 450, 0, 1);
    const shiftBlend = Math.max(0.20, 1 - this.shiftRemaining / this.config.shiftDuration);
    this.sample.load = pedal * torqueAt(this.rpm,this.config) / this.peakTorque * speedFade * rpmFade * shiftBlend;
    return accelerator * torqueAt(this.rpm,this.config) * ratio * this.config.finalDrive * this.config.driveEfficiency
      * speedFade * rpmFade * shiftBlend / this.config.tireRadius;
  }

  private applyWheel(index: number, driveForce: number, brake: number) {
    const { body, node } = this.chassis;
    const point = this.mounts[index];
    const state = this.wheels[index];
    const front = index < 2;
    const turn = Math.tan(this.steering);
    const wheelbase = this.config.halfWheelbase * 2;
    state.steering = front ? Math.atan(wheelbase * turn / (wheelbase - point.x * turn)) : 0;
    const mount = Vector3.TransformCoordinatesToRef(point, node.getWorldMatrix(), this.mount);
    const reach = this.config.tireRadius + this.config.springLength + this.config.springDroop;
    this.up.scaleToRef(-reach, this.rayEnd).addInPlace(mount);
    this.world.engine.raycastToRef(mount, this.rayEnd, this.ray, this.query);
    const normal = this.ray.hitNormalWorld;
    state.grounded = this.ray.hasHit && normal.y > 0.36 && Vector3.Dot(normal, this.up) > 0.38;
    const travel = state.grounded
      ? clamp(this.ray.hitDistance - this.config.tireRadius, 0.04, this.config.springLength + this.config.springDroop)
      : this.config.springLength + this.config.springDroop;
    state.height = this.config.chassisOffset + this.config.mountHeight - travel;
    this.wheelHeights[index] = state.height;
    state.compression = Math.max(0, this.config.springLength - travel);
    state.radiansPerSecond = 0;
    if (!state.grounded) return;
    this.groundedWheels++;

    mount.subtractToRef(node.position, this.lever);
    Vector3.CrossToRef(this.angularVelocity, this.lever, this.wheelVelocity).addInPlace(this.velocity);
    const rate = Vector3.Dot(this.wheelVelocity, this.up);
    const support = clamp(state.compression * this.config.springRate - rate * this.config.damperRate, 0, this.config.springForceLimit);
    if (support < 1) return;
    this.up.scaleToRef(support, this.force);
    body.applyForce(this.force, mount);

    this.forward.scaleToRef(Math.cos(state.steering), this.tireForward);
    this.right.scaleAndAddToRef(Math.sin(state.steering), this.tireForward);
    normal.scaleAndAddToRef(-Vector3.Dot(normal, this.tireForward), this.tireForward);
    this.tireForward.normalize();
    Vector3.CrossToRef(normal, this.tireForward, this.tireRight).normalize();
    const hitPoint = this.ray.hitPointWorld;
    hitPoint.subtractToRef(node.position, this.lever);
    Vector3.CrossToRef(this.angularVelocity, this.lever, this.wheelVelocity).addInPlace(this.velocity);
    const long = Vector3.Dot(this.wheelVelocity, this.tireForward);
    const lateral = Vector3.Dot(this.wheelVelocity, this.tireRight);
    state.radiansPerSecond = long / this.config.tireRadius;
    this.sample.slip = Math.max(this.sample.slip, clamp(Math.abs(lateral) / Math.max(3, Math.abs(long)), 0, 1));
    const brakeLimit = brake * this.config.brakeForce * (front ? 0.31 : 0.19);
    const traction = driveForce * (front ? 0.30 : 0.20)
      - clamp(long * this.config.mass * 0.25 / PHYSICS_STEP, -brakeLimit, brakeLimit)
      - this.config.rollingResistance * support * clamp(long / 0.80, -1, 1);
    const cornering = -lateral * this.config.lateralStiffness;
    const grip = Math.min(1, this.config.tireGrip * support / Math.max(1, Math.hypot(traction, cornering)));
    // Wheel roll follows the contact patch. This is a force-budget estimate, not measured wheel lock.
    if (brake > 0) {
      const longitudinalShare = Math.abs(traction) / Math.max(1, Math.hypot(traction, cornering));
      this.sample.brakeSaturation = Math.max(this.sample.brakeSaturation, (1 - grip) * longitudinalShare);
    }
    this.tireForward.scaleToRef(traction * grip, this.force);
    this.tireRight.scaleAndAddToRef(cornering * grip, this.force);
    body.applyForce(this.force, hitPoint);
    state.rotation = (state.rotation + long / this.config.tireRadius * PHYSICS_STEP) % tau;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.chassis.body.getCollisionObservable().remove(this.collisionObserver);
    this.chassis.body.setCollisionCallbackEnabled(false);
    this.chassis.dispose();
    this.root.dispose();
  }
}
