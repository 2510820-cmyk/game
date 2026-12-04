import HavokPhysics from "@babylonjs/havok";
import "@babylonjs/core/Physics/joinedPhysicsEngineComponent";
import { Observable } from "@babylonjs/core/Misc/observable";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";

export const PHYSICS_STEP = 1 / 60;

export class PhysicsWorld {
  readonly beforeStep = new Observable<number>();
  private readonly owned = new Set<() => void>();
  private accumulator = 0;
  private disposed = false;

  static async create(scene: Scene, load = HavokPhysics) {
    try {
      const wasm = await load();
      if (scene.isDisposed) throw new Error("Scene was disposed during physics startup");
      const plugin = new HavokPlugin(true, wasm);
      if (!scene.enablePhysics(new Vector3(0, -9.81, 0), plugin)) {
        plugin.dispose();
        throw new Error("Babylon.js could not attach Havok");
      }
      // Only advance from the game clock, including during slow frames and pause.
      scene.physicsEnabled = false;
      return new PhysicsWorld(scene, plugin);
    } catch (cause) {
      throw new Error("차량 물리 엔진을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.", { cause });
    }
  }

  private constructor(readonly scene: Scene, readonly plugin: HavokPlugin) {}
  get engine() { return this.scene.getPhysicsEngine() as PhysicsEngine; }

  box(name: string, position: Vector3, dimensions: Vector3, mass = 0, yaw = 0) {
    const node = new TransformNode(name, this.scene);
    node.position.copyFrom(position);
    node.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
    const shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), dimensions, this.scene);
    const body = new PhysicsBody(node, mass ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.STATIC, false, this.scene);
    body.shape = shape;
    if (mass) body.setMassProperties({ mass });
    const dispose = () => {
      if (!this.owned.delete(dispose)) return;
      body.dispose();
      shape.dispose();
      node.dispose();
    };
    this.owned.add(dispose);
    return { node, body, shape, dispose };
  }

  advance(dt: number, beforeStep?: () => void, afterStep?: () => void) {
    this.accumulator += Math.min(Math.max(dt, 0), PHYSICS_STEP * 6);
    while (this.accumulator + 1e-10 >= PHYSICS_STEP) {
      this.beforeStep.notifyObservers(PHYSICS_STEP);
      beforeStep?.();
      this.plugin.executeStep(PHYSICS_STEP, this.engine.getBodies());
      afterStep?.();
      this.accumulator = Math.max(0, this.accumulator - PHYSICS_STEP);
    }
    return this.accumulator / PHYSICS_STEP;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.beforeStep.clear();
    for (const release of this.owned) release();
    this.scene.disablePhysicsEngine();
  }
}
