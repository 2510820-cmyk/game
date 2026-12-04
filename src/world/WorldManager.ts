import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import type { Scene } from "@babylonjs/core/scene";
import { AssetRegistry, type AssetId, type AssetPlacement } from "../assets/AssetRegistry";
import type { PhysicsWorld } from "../physics/PhysicsWorld";
import { VehicleObstacles } from "../physics/VehicleObstacles";
import { SeochoStreetLife } from "../rendering/SeochoStreetLife";
import { buildingShadowShell } from "../rendering/BuildingShadowShell";
import { buildBuildings } from "../rendering/Buildings";
import { graphicsFor, mobileGraphics } from "../rendering/GraphicsQuality";
import { buildStreets } from "../rendering/Streets";
import { buildTrafficProps } from "../rendering/TrafficProps";
import { ChunkLoader } from "./ChunkLoader";
import { ChunkManager } from "./ChunkManager";
import type { ChunkData } from "./types";

const MOBILE_MODEL_LIMITS: Record<AssetId, number> = {
  boulevardTree: 10,
  commuter: 2,
  boulevardSedan: 1,
  parkedSedan: 1,
  retailStorefront: 2,
  streetBench: 2,
  streetTree: 3,
};

export class WorldManager {
  readonly life: SeochoStreetLife;
  readonly chunks: ChunkManager;
  private readonly assets: AssetRegistry;
  private readonly vehicleObstacles?: VehicleObstacles;

  constructor(
    private readonly scene: Scene,
    readonly manifest: Awaited<ReturnType<ChunkLoader["manifest"]>>,
    loader: ChunkLoader,
    private readonly shadows: ShadowGenerator,
    physics?: PhysicsWorld,
  ) {
    this.life = new SeochoStreetLife(physics);
    this.assets = new AssetRegistry(scene);
    const bounds = manifest.bounds;
    const ground = CreateGround("ground-beyond-slice", {
      width: bounds.maxX - bounds.minX + 300,
      height: bounds.maxZ - bounds.minZ + 300,
    }, scene);
    ground.position.set((bounds.minX + bounds.maxX) / 2, -0.09, (bounds.minZ + bounds.maxZ) / 2);
    ground.isPickable = false;
    ground.receiveShadows = true;
    const surface = new PBRMaterial("exposed urban ground", scene);
    surface.albedoColor = new Color3(0.24, 0.25, 0.24);
    surface.roughness = 1;
    surface.metallic = 0;
    ground.material = surface;
    if (physics) this.vehicleObstacles = new VehicleObstacles(physics, bounds);
    this.chunks = new ChunkManager(
      manifest, loader, scene, (data, lod) => this.buildChunk(data, lod), graphicsFor(scene).detailDistance,
    );
  }

  get assetStats() {
    return this.assets.stats;
  }

  readyAssets() {
    return this.assets.whenReady();
  }

  private buildChunk(data: ChunkData, lod: number) {
    const placements: AssetPlacement[] | undefined = lod === 0 ? [] : undefined;
    const street = buildStreets(this.scene, data, lod, this.shadows, this.manifest.chunkSize, placements);
    const built = buildBuildings(this.scene, data, lod, placements);
    built.push(...buildTrafficProps(this.scene, data, lod, placements));
    if (placements) placements.push(...this.life.placements(data.id));
    const counts = new Map<AssetId, number>();
    const useMobileLimits = mobileGraphics(graphicsFor(this.scene).tier);
    const assets = this.assets.attach(data.id, placements?.filter(({ asset }) => {
      if (!useMobileLimits) return true;
      const count = (counts.get(asset) ?? 0) + 1;
      counts.set(asset, count);
      return count <= MOBILE_MODEL_LIMITS[asset];
    }) ?? [], this.shadows);
    const cheapShadows = (useMobileLimits || graphicsFor(this.scene).tier === "balanced") && lod === 0;
    for (const mesh of built) {
      if (cheapShadows && mesh.name.startsWith("architecture-")) continue;
      const façadeDetail = /-(glass|sign|shop)/.test(mesh.name) && !mesh.checkCollisions;
      if (!façadeDetail && mesh.isVisible && mesh.getTotalVertices() > 0 && lod === 0) this.shadows.addShadowCaster(mesh);
    }
    if (cheapShadows && data.buildings.length) {
      const shell = buildingShadowShell(this.scene, data);
      this.shadows.addShadowCaster(shell, false);
      built.push(shell);
    }
    if (data.backgroundBuildings?.length) {
      const skyline = buildBuildings(this.scene, { ...data, buildings: data.backgroundBuildings }, 2);
      for (const mesh of skyline) mesh.checkCollisions = false;
      built.push(...skyline);
    }
    this.shadows.getShadowMap()?.resetRefreshCounter();
    const disposeVisuals = () => {
      assets.dispose();
      for (const mesh of street.getChildMeshes()) this.shadows.removeShadowCaster(mesh);
      street.dispose();
      for (const mesh of built) {
        this.shadows.removeShadowCaster(mesh);
        mesh.dispose();
      }
      this.shadows.getShadowMap()?.resetRefreshCounter();
    };
    try {
      const releaseObstacles = this.vehicleObstacles?.retainChunk(data);
      return {
        dispose: () => {
          releaseObstacles?.();
          disposeVisuals();
        },
      };
    } catch (error) {
      disposeVisuals();
      throw error;
    }
  }

  dispose() {
    this.chunks.dispose();
    this.vehicleObstacles?.dispose();
    this.assets.dispose();
  }
}
