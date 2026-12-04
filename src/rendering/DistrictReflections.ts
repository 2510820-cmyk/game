import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture";
import type { Scene } from "@babylonjs/core/scene";
import type { GraphicsPreset } from "./GraphicsQuality";

const center = { file: "gangnam-reflections", x: 0, z: 0 };
const approach = { file: "seocho-driver", x: -93, z: -43 };
const west = { file: "gangnam-reflections-west", x: -89, z: -28 };
const east = { file: "gangnam-reflections-east", x: 72, z: 27 };

interface Region {
  x: number;
  z: number;
  texture: HDRCubeTexture;
  variants: Map<PBRMaterial, PBRMaterial>;
}

const districts = new WeakMap<Scene, Region[]>();

export function configureDistrictReflections(scene: Scene, quality: GraphicsPreset, westApproach = false) {
  const westProbe = westApproach ? approach : west;
  const probes = quality.reflectionRegions === 1 ? [westApproach ? approach : center]
    : quality.reflectionRegions === 2 ? [westProbe, east] : [center, westProbe, east];
  districts.set(scene, probes.map(probe => ({
    x: probe.x,
    z: probe.z,
    texture: new HDRCubeTexture(
      `${import.meta.env.BASE_URL}assets/textures/${probe.file}.hdr`,
      scene, quality.reflectionSize, false, true,
    ),
    variants: new Map(),
  })));
}

function nearestDistrict(scene: Scene, x: number, z: number) {
  const zones = districts.get(scene);
  return zones?.reduce((a, b) =>
    (a.x - x) ** 2 + (a.z - z) ** 2 <= (b.x - x) ** 2 + (b.z - z) ** 2 ? a : b,
  );
}

export function districtReflectionAt(scene: Scene, x: number, z: number) {
  return nearestDistrict(scene, x, z)?.texture ?? scene.environmentTexture;
}

export function districtMaterial(scene: Scene, material: PBRMaterial, x: number, z: number): PBRMaterial {
  if (!/glass/i.test(material.name)) return material;
  const zone = nearestDistrict(scene, x, z);
  if (!zone) return material;
  const existing = zone.variants.get(material);
  if (existing) return existing;

  const variant = material.clone(`${material.name}-probe-${zone.x}`);
  variant.reflectionTexture = zone.texture;
  zone.variants.set(material, variant);
  return variant;
}
