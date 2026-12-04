import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import { graphicsFor } from "./GraphicsQuality";

const surfaces = [
  { folder: "concrete", metres: 2.71, normal: 0.51, metal: 0, keys: ["paleConcrete", "warmConcrete", "tileAccent"] },
  { folder: "granite", metres: 1.802, normal: 0.36, metal: 0, keys: ["araGranite", "meritzGranite", "stoneSpandrel"] },
  { folder: "brick", metres: 1.70, normal: 0.76, metal: 0, keys: ["brick"] },
  { folder: "painted-metal", metres: 2.5, normal: 0.30, metal: 1, keys: ["rainscreen", "rainscreenDark", "serviceWall"] },
] as const;

// Default façade geometry emits 0.39 UV units per world metre.
const BASE_UV_PER_METRE = 0.39;

export function applyScannedFacades(scene: Scene, materials: Record<string, PBRMaterial>) {
  const maxTextureSize = Math.min(2048,graphicsFor(scene).maxTextureSize);
  for (const surface of surfaces) {
    const targets = surface.keys.map(key => materials[key]).filter((entry): entry is PBRMaterial => !!entry);
    if (!targets.length) continue;
    const directory = `${import.meta.env.BASE_URL}assets/textures/facades/${surface.folder}/`;
    const texture = (channel: string, color = false) => {
      const map = new Texture(`${directory}${channel}-${maxTextureSize}.webp`, scene);
      map.name = `${surface.folder} ${channel}`;
      map.gammaSpace = color;
      map.uScale = map.vScale = 1 / (BASE_UV_PER_METRE * surface.metres);
      map.anisotropicFilteringLevel = maxTextureSize === 512 ? 4 : 8;
      return map;
    };
    const albedo = texture("color", true);
    const normal = texture("normal");
    normal.level = surface.normal;
    const orm = texture("orm");
    for (const material of targets) {
      material.albedoTexture = albedo;
      material.bumpTexture = normal;
      material.metallicTexture = orm;
      material.useRoughnessFromMetallicTextureAlpha = false;
      material.useRoughnessFromMetallicTextureGreen = true;
      material.useMetallnessFromMetallicTextureBlue = true;
      material.useAmbientOcclusionFromMetallicTextureRed = true;
      material.metallic = surface.metal;
      material.roughness = 1;
    }
  }
}
