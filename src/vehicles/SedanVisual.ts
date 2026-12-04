import { attachMirrors } from "../rendering/SideMirrors";
import { graphicsFor } from "../rendering/GraphicsQuality";
import { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { districtReflectionAt } from "../rendering/DistrictReflections";
import { applyFinish } from "./AutomotiveFinish";
import type { VehicleDefinition } from "./VehicleDefinition";
import "@babylonjs/loaders/glTF";
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

const wheelNames = ["fl", "fr", "rl", "rr"] as const;
const bakedRadius = .34;

export interface SedanRigDimensions {
  frontAxleZ?: number;
  rearAxleZ?: number;
  trackHalfWidth?: number;
  tireRadius?: number;
}

export interface SedanWheelPose {
  steering: number;
  rotation: number;
  height: number;
}

interface WheelNodes {
  steering: TransformNode;
  rotation: TransformNode;
}

/** A glTF attachment to the physics-owned, +Z-forward ground-contact transform. */
export class SedanVisual {
  readonly meshes: AbstractMesh[];

  private instruments: { pivot: TransformNode; signal: "kmh" | "rpm"; maximum: number; sweep: number }[] = [];
  bindInstruments(layout: VehicleDefinition["instruments"] = []) {
    this.instruments = layout.map(entry => {
      const pivot = this.modelRoot.getChildTransformNodes().find(n => n.name === entry.node)
        ?? this.interior?.transformNodes.find(n => n.name === entry.node);
      if (!pivot) throw new Error("Missing instrument pivot: " + entry.node);
      pivot.rotationQuaternion = null;
      return { pivot, signal: entry.signal, maximum: entry.maximum, sweep: entry.sweepDegrees * Math.PI / 180 };
    });
  }
  updateInstruments(kmh: number, rpm: number) {
    for (const dial of this.instruments) {
      const value = dial.signal === "rpm" ? rpm : kmh;
      dial.pivot.rotation.z = (Math.max(0, Math.min(1, value / dial.maximum)) - .5) * dial.sweep;
    }
  }

  private probe?: ReflectionProbe;
  private glazing?: PBRMaterial;
  private interior?: AssetContainer;
  private paint?: ReturnType<typeof applyFinish>;
  private constructor(
    private readonly source: AssetContainer,
    private readonly modelRoot: TransformNode,
    private readonly wheels: WheelNodes[],
    private readonly handwheel: TransformNode,
    private readonly steerSign: number,
    private readonly tireRadius: number,
  ) {
    this.meshes = modelRoot.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
    for (const mesh of this.meshes) {
      mesh.isPickable = false;
      mesh.checkCollisions = false;
      mesh.receiveShadows = true;
    }
  }

  static async load(scene: Scene, anchor: TransformNode, dimensions: SedanRigDimensions = {}, model: {exterior:string;interior?:string}={exterior:"assets/models/driving-sedan.glb"}, finish?:VehicleDefinition["finish"]) {
    const file = `${import.meta.env.BASE_URL}${model.exterior}`;
    const result = await LoadAssetContainerAsync(file, scene);
    try {
      if (scene.isDisposed || anchor.isDisposed()) throw new Error("The sedan was disposed while loading.");
      const {
        frontAxleZ = 1.39, rearAxleZ = -1.39, trackHalfWidth = .80, tireRadius = bakedRadius,
      } = dimensions;
      const wheels = wheelNames.map((name, index) => {
        const steering = result.transformNodes.find(node => node.name === `steer_${name}`);
        const rotation = result.transformNodes.find(node => node.name === `roll_${name}`);
        if (!steering || !rotation) throw new Error(`The sedan asset is missing wheel ${name}.`);
        steering.rotationQuaternion = null;
        rotation.rotationQuaternion = null;
        steering.position.set(index % 2 === 0 ? trackHalfWidth : -trackHalfWidth, tireRadius,
          index < 2 ? frontAxleZ : rearAxleZ);
        rotation.scaling.y = rotation.scaling.z = tireRadius / bakedRadius;
        return { steering, rotation };
      });
      const handwheel = result.transformNodes.find(node => node.name === "driver_steer");
      if (!handwheel) throw new Error("The sedan asset is missing its steering wheel.");
      handwheel.rotationQuaternion = null;
      const root = result.createRootMesh();
      root.name = "driving-sedan-visual";
      result.addAllToScene();
      root.parent = anchor;
      root.computeWorldMatrix(true);

      // Babylon mirrors glTF's X axis to render it in the map's left-handed frame.
      const view=new SedanVisual(result, root, wheels, handwheel, scene.useRightHandedSystem ? 1 : -1, tireRadius);
      if (finish) view.paint = applyFinish(result, finish);
      attachMirrors(view.meshes, root);
      const glass = result.materials.find(m => m.name === "Clear laminated glazing");
      if (glass instanceof PBRMaterial) view.glazing = glass;
      if (view.paint && graphicsFor(scene).tier === "ultra") {
        const probe = view.probe = new ReflectionProbe("touring surroundings",128,scene,true,true,true);
        probe.refreshRate = 24;
        probe.cubeTexture.renderListPredicate = mesh => mesh.layerMask !== 0 && mesh.isVisible && !mesh.isDescendantOf(root);
        view.paint.reflectionTexture = probe.cubeTexture;
        if (view.glazing) view.glazing.reflectionTexture = probe.cubeTexture;
      }
      if(model.interior){
        const interior=await LoadAssetContainerAsync(import.meta.env.BASE_URL+model.interior,scene);
        view.interior=interior;
        const cabin=interior.createRootMesh(); interior.addAllToScene(); cabin.parent=anchor;
        for(const m of cabin.getChildMeshes()){m.isPickable=false; m.receiveShadows=true;view.meshes.push(m);}
      }
      return view;
    } catch (error) {
      result.dispose();
      throw error;
    }
  }

  updateReflection(x: number, z: number) {
    if (this.probe) this.probe.position.set(x,1.45 + this.modelRoot.getAbsolutePosition().y,z);
    else if (this.paint) {
      const capture = districtReflectionAt(this.source.scene, x, z);
      this.paint.reflectionTexture = capture;
      if (this.glazing) this.glazing.reflectionTexture = capture;
    }
  }

  /** Heights are relative to the visual anchor, ordered front-left through rear-right. */
  update(steering: number, rotation: number, heights?: ArrayLike<number>) {
    this.handwheel.rotation.y = steering * 4.4;
    for (const [index, wheel] of this.wheels.entries()) {
      this.pose(wheel, index < 2 ? steering : 0, rotation, heights?.[index] ?? this.tireRadius);
    }
  }

  /** Applies the solver's individual wheel poses in FL, FR, RL, RR order. */
  updateWheels(poses: readonly SedanWheelPose[]) {
    this.handwheel.rotation.y = ((poses[0]?.steering ?? 0) + (poses[1]?.steering ?? 0)) * 2.2;
    for (const [index, wheel] of this.wheels.entries()) {
      const pose = poses[index];
      if (pose) this.pose(wheel, pose.steering, pose.rotation, pose.height);
    }
  }

  private pose(wheel: WheelNodes, steering: number, rotation: number, height: number) {
    wheel.steering.rotation.y = steering * this.steerSign;
    wheel.steering.position.y = height;
    wheel.rotation.rotation.x = rotation;
  }

  dispose() {
    this.probe?.dispose();
    this.modelRoot.parent = null;
    this.interior?.dispose();
    this.source.dispose();
  }
}
