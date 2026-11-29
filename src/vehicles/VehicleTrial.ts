import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { PhysicsWorld } from "../physics/PhysicsWorld";
import { movementAxes } from "../player/PlayerMovement";
import { contactShadow } from "../rendering/ContactShadow";
import { SedanPhysics } from "./SedanPhysics";
import { SedanVisual } from "./SedanVisual";

// Teheran-ro westbound at the OSM join between ways 520307303 and 472042766.
const spawn = new Vector3(7.13, .012, 11.96);
const heading = Math.atan2(-5.57, -2.13);

export class VehicleTrial {
  private readonly target = new Vector3();
  private readonly shade;
  private readonly observerOffset = new Vector3(-Math.sin(heading) * 7, 3.1, -Math.cos(heading) * 7);

  static async create(world: PhysicsWorld, shadows: ShadowGenerator) {
    const car = new SedanPhysics(world, spawn, heading);
    try {
      const visual = await SedanVisual.load(world.scene, car.root);
      return new VehicleTrial(world, car, visual, shadows);
    } catch (cause) {
      car.dispose();
      throw new Error("시운전 차량을 불러오지 못했습니다. 새로고침하거나 도보 탐험을 선택하세요.", { cause });
    }
  }

  private constructor(private readonly world: PhysicsWorld, readonly car: SedanPhysics,
    private readonly visual: SedanVisual, private readonly shadows: ShadowGenerator) {
    for (const mesh of visual.meshes) shadows.addShadowCaster(mesh, false);
    this.shade = contactShadow(world.scene, "sedan tire contact", 2.35, 4.72);
  }

  advance(dt: number, keys: ReadonlySet<string>) {
    const { forward, strafe } = movementAxes(keys);
    this.car.setControls({ throttle: forward, steering: strafe, brake: keys.has("Space") });
    this.world.advance(dt, this.car.beforeStep, this.car.afterStep);
  }

  present(camera: FreeCamera) {
    const { car } = this;
    this.visual.updateWheels(car.wheels);
    const p = car.root.position;
    this.shade.mesh.position.set(p.x, .023, p.z);
    this.shade.mesh.rotation.y = car.root.rotationQuaternion!.toEulerAngles().y;
    this.shade.mesh.setEnabled(car.groundedWheels > 0);
    // Fixed viewing direction lets testers see the chassis turn relative to the street.
    p.addToRef(this.observerOffset, camera.position);
    this.target.set(p.x, p.y + .86, p.z);
    camera.setTarget(this.target);
  }

  dispose() {
    for (const mesh of this.visual.meshes) this.shadows.removeShadowCaster(mesh, false);
    this.shade.dispose();
    this.visual.dispose();
    this.car.dispose();
  }
}
