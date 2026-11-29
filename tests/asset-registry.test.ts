import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { Scene } from "@babylonjs/core/scene";
import { expect, it, vi } from "vitest";
import { AssetRegistry, type AssetPlacement } from "../src/assets/AssetRegistry";

vi.mock("@babylonjs/core/Loading/sceneLoader", async importOriginal => {
  const loader = await importOriginal<typeof import("@babylonjs/core/Loading/sceneLoader")>();
  return {
    ...loader,
    LoadAssetContainerAsync: vi.fn(async (_source, scene) => {
      const model = await readFile(new URL("../public/assets/models/street-bench.glb", import.meta.url));
      return loader.LoadAssetContainerAsync(model, scene, { pluginExtension: ".glb" });
    }),
  };
});

it("shares the GLB template and skips an attachment disposed before it finishes loading", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const assets = new AssetRegistry(scene);
  const canceled = vi.fn();
  const ready = vi.fn();
  const placement: AssetPlacement = {
    asset: "streetBench", position: [2, 0, 8], yaw: 0, onReady: ready,
  };

  try {
    assets.attach("removed", [{ ...placement, onReady: canceled }]).dispose();
    const attachment = assets.attach("active", [placement, { ...placement, position: [3, 0, 9] }]);
    await assets.whenReady();

    expect(LoadAssetContainerAsync).toHaveBeenCalledTimes(1);
    expect(assets.stats).toEqual({ loadedModels: 1, activeInstances: 2, failedModels: 0 });
    expect(canceled).not.toHaveBeenCalled();
    expect(ready).toHaveBeenCalledTimes(2);
    expect(scene.meshes.filter(mesh => mesh.getClassName() === "InstancedMesh")).toHaveLength(10);

    attachment.dispose();
    expect(assets.stats.activeInstances).toBe(0);
    expect(scene.meshes).toHaveLength(0);
  } finally {
    assets.dispose();
    scene.dispose();
    engine.dispose();
  }
});
