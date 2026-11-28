import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'
import type { TextureRegion } from './StreetPropBatch'

// Original illustrations using local place names and Line 2's station number.
const tileIndex = { station: 0, east: 1, west: 2, north: 3, south: 4, bus: 5 }
export type WayfindingKey = keyof typeof tileIndex

export function region(key: WayfindingKey): TextureRegion {
  const index = tileIndex[key]
  const gutter = 7 / 1024
  const column = index % 2
  const row = Math.floor(index / 2)
  return [column * .5 + gutter, (3 - row) * .25 + gutter, .5 - 2 * gutter, .25 - 2 * gutter]
}

const materials = new WeakMap<Scene, PBRMaterial>()

export function getGangnamWayfinding(scene: Scene) {
  const existing = materials.get(scene)
  if (existing) return existing
  const material = new PBRMaterial('gangnam-wayfinding', scene)
  const atlas = new Texture(import.meta.env.BASE_URL + 'assets/textures/gangnam-wayfinding.png', scene)
  atlas.anisotropicFilteringLevel = 8
  atlas.wrapU = Texture.CLAMP_ADDRESSMODE
  atlas.wrapV = Texture.CLAMP_ADDRESSMODE
  material.albedoTexture = atlas
  material.emissiveTexture = atlas
  material.emissiveColor = Color3.White()
  material.emissiveIntensity = .18
  material.roughness = .62
  material.metallic = 0
  materials.set(scene, material)
  return material
}
