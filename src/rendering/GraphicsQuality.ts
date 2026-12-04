import type { Scene } from "@babylonjs/core/scene";

const presets = {
  mobile: {
    tier: "mobile", scale: 1.62, dpi: 1.15, softwareScale: 1.75, shadowMapSize: 512,
    shadowDistance: 82, shadowCascades: 2, maxTextureSize: 512, reflectionSize: 32,
    reflectionRegions: 1, detailDistance: 56, skylineRadius: 530, postProcess: false,
  },
  balanced: {
    tier: "balanced", scale: 1, dpi: 1.4, softwareScale: 1.55, shadowMapSize: 1024,
    shadowDistance: 145, shadowCascades: 2, maxTextureSize: 1024, reflectionSize: 64,
    reflectionRegions: 2, detailDistance: 112, skylineRadius: 760, postProcess: false,
  },
  high: {
    tier: "high", scale: 0.90, dpi: 1.9, softwareScale: 1.28, shadowMapSize: 1536,
    shadowDistance: 220, shadowCascades: 3, maxTextureSize: 2048, reflectionSize: 128,
    reflectionRegions: 3, detailDistance: 160, skylineRadius: 980, postProcess: true,
  },
  ultra: {
    tier: "ultra", scale: .8, dpi: 2, softwareScale: 1.28, shadowMapSize: 2048,
    shadowDistance: 250, shadowCascades: 4, maxTextureSize: 4096, reflectionSize: 128,
    reflectionRegions: 3, detailDistance: 180, skylineRadius: 980, postProcess: true,
  },
} as const;

export type GraphicsTier = keyof typeof presets;
export type GraphicsPreset = (typeof presets)[GraphicsTier];

const perScene = new WeakMap<Scene, GraphicsPreset>();

export function isGraphicsTier(value: unknown): value is GraphicsTier {
  return typeof value === "string" && Object.hasOwn(presets, value);
}

export function graphicsPreset(tier: GraphicsTier): GraphicsPreset {
  return presets[tier];
}

export function configureGraphics(scene: Scene, quality: GraphicsPreset) {
  perScene.set(scene, quality);
}

export function graphicsFor(scene: Scene): GraphicsPreset {
  return perScene.get(scene) ?? presets.balanced;
}
