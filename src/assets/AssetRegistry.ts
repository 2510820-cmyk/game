import "@babylonjs/loaders/glTF";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { graphicsFor, mobileGraphics } from "../rendering/GraphicsQuality";
import "@babylonjs/core/Meshes/instancedMesh";
import type { AssetContainer, InstantiatedEntries } from "@babylonjs/core/assetContainer";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

const models = {
  maya: "commuter-maya.glb",
  harper: "commuter-harper.glb",
  commuter: "seocho-commuter.glb",
  hatch: "traffic-hatch.glb",
  crossover: "traffic-crossover.glb",
  coupe: "traffic-coupe.glb",
  fastback: "traffic-fastback.glb",
  van: "traffic-van.glb",
  boxtruck: "traffic-boxtruck.glb",
  citybus: "traffic-citybus.glb",
  boulevardSedan: "traffic-touring.glb",
  boulevardTree: "seocho-canopy.glb",
  parkedSedan: "parked-sedan.glb",
  retailStorefront: "retail-storefront.glb",
  streetBench: "street-bench.glb",
  streetTree: "street-tree.glb",
};

export type AssetId = keyof typeof models;

export interface AssetPlacement {
  asset: AssetId;
  position: readonly [number, number, number];
  yaw: number;
  outfit?: number;
  scale?: number | readonly [number, number, number];
  onReady?: (root: TransformNode, entries: InstantiatedEntries) => void;
}

interface AssetInstance {
  root: TransformNode;
  entries: InstantiatedEntries;
}

/** Shares detached glTF templates between the live chunks of one scene. */
export class AssetRegistry {
  private readonly requests = new Map<string, Promise<AssetContainer | undefined>>();
  private readonly templates = new Map<AssetId, AssetContainer>();
  private readonly pending = new Set<Promise<void>>();
  private readonly attachments = new Set<() => void>();
  private activeInstances = 0;
  private failedModels = 0;
  private disposed = false;

  constructor(private readonly scene: Scene) {}

  get stats() {
    return {
      loadedModels: this.templates.size,
      activeInstances: this.activeInstances,
      failedModels: this.failedModels,
    };
  }

  attach(chunkId: string, placements: readonly AssetPlacement[], shadows?: ShadowGenerator) {
    const instances: AssetInstance[] = [];
    let live = true;
    const dispose = () => {
      if (!live) return;
      live = false;
      this.attachments.delete(dispose);
      for (const { root, entries } of instances) {
        for (const mesh of root.getChildMeshes()) shadows?.removeShadowCaster(mesh, false);
        entries.dispose();
        root.dispose();
      }
      this.activeInstances -= instances.length;
      instances.length = 0;
      shadows?.getShadowMap()?.resetRefreshCounter();
    };
    this.attachments.add(dispose);

    for (const [index, placement] of placements.entries()) {
      const pending = this.load(placement.asset).then(template => {
        if (!template || !live || this.disposed || this.scene.isDisposed) return;
        const name = `asset/${chunkId}/${placement.asset}/${index}`;
        const entries = template.instantiateModelsToScene(source => `${name}/${source}`, false, {
          doNotInstantiate: false,
          predicate: placement.outfit === undefined ? undefined : node =>
            !node.name.startsWith("Wardrobe ") || node.name === "Wardrobe " + placement.outfit,
        });
        const root = new TransformNode(name, this.scene);
        for (const child of entries.rootNodes) child.parent = root;
        instances.push({ root, entries });
        this.activeInstances++;
        root.position.set(...placement.position);
        root.rotation.y = placement.yaw;
        if (typeof placement.scale === "number") root.scaling.setAll(placement.scale);
        else if (placement.scale) root.scaling.set(...placement.scale);

        const stationary = !placement.onReady && !entries.animationGroups.length && !entries.skeletons.length;
        if (stationary) root.freezeWorldMatrix();
        const meshes = root.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
        const timber = placement.asset === "boulevardTree";
        const distanceRig = meshes.find(mesh => mesh.name.endsWith(timber ? "/District timber LOD" : "/District distance rig"));
        const crown = timber ? meshes.find(mesh => mesh.name.endsWith("/District crown")) : undefined;
        const nearMeshes = meshes.filter(mesh => mesh !== distanceRig && mesh !== crown);
        const tier = graphicsFor(this.scene).tier;
        const economize = mobileGraphics(tier) || tier === "balanced";
        for (const mesh of meshes) {
          if (stationary) mesh.freezeWorldMatrix();
          mesh.isPickable = false;
          mesh.checkCollisions = false;
          mesh.receiveShadows = true;
          if (mesh === crown || !distanceRig || (economize ? mesh === distanceRig : mesh !== distanceRig)) {
            shadows?.addShadowCaster(mesh, false);
          }
        }
        if (distanceRig) {
          const mask = distanceRig.layerMask;
          const cutoff = economize ? 35 : tier === "ultra" ? 95 : 65;
          let distant: boolean | undefined;
          let nextCheck = 0;
          const update = () => {
            const frame = this.scene.getFrameId();
            if (frame < nextCheck || !this.scene.activeCamera) return;
            nextCheck = frame + 5 + index % 3;
            const range = cutoff + (distant ? -3 : 3);
            const far = Vector3.DistanceSquared(root.position,this.scene.activeCamera.globalPosition) > range*range;
            if (far === distant) return;
            distant = far;
            distanceRig.layerMask = far ? mask : 0;
            for (const mesh of nearMeshes) mesh.setEnabled(!far);
            if (!economize && shadows) {
              if (far) shadows.addShadowCaster(distanceRig,false);
              else shadows.removeShadowCaster(distanceRig,false);
            }
          };
          update();
          const observer = this.scene.onBeforeRenderObservable.add(update);
          root.onDisposeObservable.addOnce(() => this.scene.onBeforeRenderObservable.remove(observer));
        }
        placement.onReady?.(root, entries);
        shadows?.getShadowMap()?.resetRefreshCounter();
      }).catch(error => {
        console.warn(`Unable to place ${placement.asset} in ${chunkId}`, error);
      });
      this.pending.add(pending);
      void pending.then(() => this.pending.delete(pending));
    }

    return { dispose };
  }

  async whenReady() {
    await Promise.all(this.pending);
  }

  private load(id: AssetId) {
    const existing = this.requests.get(models[id]);
    if (existing) return existing;

    const url = `${import.meta.env.BASE_URL}assets/models/${models[id]}`;
    const request = LoadAssetContainerAsync(url, this.scene)
      .then(template => {
        if (this.disposed || this.scene.isDisposed) {
          template.dispose();
          return;
        }
        for (const mesh of template.meshes) {
          mesh.isPickable = false;
          mesh.checkCollisions = false;
          mesh.receiveShadows = true;
        }
        this.templates.set(id, template);
        return template;
      })
      .catch(error => {
        if (!this.disposed) {
          this.failedModels++;
          console.warn(`Unable to load ${models[id]}`, error);
        }
        return undefined;
      });
    this.requests.set(models[id], request);
    return request;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const dispose of this.attachments) dispose();
    for (const template of this.templates.values()) template.dispose();
    this.templates.clear();
    this.requests.clear();
    this.pending.clear();
  }
}
