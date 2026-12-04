import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import type { Scene } from "@babylonjs/core/scene";
import { streetPalette } from "./StreetSurfaces";

// Periodic drainage basins in road-space UVs. Red controls the water coat;
// green leaves a rough fringe around the smoother pool interiors.
export function applyRoadWater(scene: Scene, wet: boolean) {
  const roads = streetPalette(scene);
  if (wet && !roads.asphalt.clearCoat.texture) {
    const size = 128;
    const pixels = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const x = (i % size) * 2 * Math.PI / size;
      const z = Math.floor(i / size) * 2 * Math.PI / size;
      const basin = Math.sin(2*x + Math.sin(z)) + .64*Math.cos(3*z-x) + .31*Math.sin(x+5*z);
      const pool = Math.min(1, Math.max(0, (basin - .15) * 1.8));
      pixels.set([32 + pool*223, 95 - pool*88, 0, 255], i*4);
    }
    const texture = RawTexture.CreateRGBATexture(pixels,size,size,scene,true,false);
    texture.name = "road water coverage and roughness";
    texture.gammaSpace = false;
    texture.uScale = texture.vScale = .22;
    for (const material of [roads.asphalt, roads.asphaltRepair, roads.boulevard]) {
      material.clearCoat.texture = texture;
      material.clearCoat.useRoughnessFromMainTexture = true;
      material.clearCoat.indexOfRefraction = 1.333;
      material.clearCoat.roughness = 1;
    }
  }
  for (const material of [roads.asphalt, roads.asphaltRepair, roads.boulevard]) {
    material.clearCoat.isEnabled = wet;
    material.roughness = wet ? .71 : 1;
  }
}
