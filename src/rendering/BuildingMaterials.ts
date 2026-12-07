import { graphicsFor } from "./GraphicsQuality";
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { applyScannedFacades } from './FacadeSurfaceMaps'

const palette = {
  limestone: ['#bbad90', 0.84, 0],
  paleConcrete: ['#c7c7bc', 0.91, 0],
  warmConcrete: ['#b0a188', 0.89, 0],
  brick: ['#ffffff', 0.92, 0],
  charcoal: ['#494e51', 0.68, 0.29],
  aluminum: ['#979995', 0.46, 0.48],
  trim: ['#363e43', 0.51, 0.33],
  roof: ['#6e7271', 0.91, 0],
  rooftopSteel: ['#8d9697', 0.58, 0.44],
  glassBlue: ['#425d6d', 0.15, 0],
  glassGrey: ['#58666c', 0.27, 0],
  glassGreen: ['#4c665f', 0.18, 0],
  glassShadow: ['#354652', 0.24, 0],
  glassPale: ['#667982', 0.13, 0],
  glassBlind: ['#53646a', 0.31, 0],
  gtGlass: ['#314c61', 0.13, 0],
  gtFin: ['#333e47', 0.39, 0.52],
  araStone: ['#aa8b76', 0.85, 0.04],
  araGranite: ['#4a4545', 0.42, 0.14],
  meritzGlass: ['#506c6d', 0.16, 0],
  meritzGranite: ['#46454a', 0.66, 0.09],
  samsungSteel: ['#9caeb5', 0.39, 0.6],
  stoneSpandrel: ['#a5a99c', 0.71, 0],
  curtainSpandrel: ['#434d55', 0.53, 0.11],
  tileAccent: ['#b1a690', 0.46, 0],
  rainscreen: ['#a0a6a5', 0.44, 0.61],
  rainscreenDark: ['#626a6a', 0.54, 0.62],
  serviceWall: ['#555c5b', 0.65, 0.43],
  displayInterior: ['#ece5dc', .86, 0],
  shopDark: ['#242b2d', 0.51, 0.12],
  shopWarm: ['#ecc491', 0.51, 0.07],
  shopInterior: ['#6d5040', 0.68, 0.02],
  shopPorcelain: ['#c2c3a3', 0.42, 0.06],
  shopGlass: ['#577784', 0.29, 0.32],
  awningGreen: ['#355c4d', 0.85, 0],
  awningRed: ['#853f38', 0.8, 0],
  wood: ['#826750', 0.87, 0],
  plantSoil: ['#504b3c', 0.99, 0],
  plantLeaf: ['#506444', 0.83, 0],
  westCurtainGlass: ['#d3e4ef', 1, 1],
  westStoneBays: ['#e4d5bd', 1, 1],
  westBrickBays: ['#f0e5d4', 1, 1],
  distantCurtain: ['#ffffff', 0.39, 0.17],
  distantLimestone: ['#ffffff', 0.83, 0.06],
  distantConcrete: ['#ffffff', 0.80, 0.06],
  sign: ['#ffffff', 0.7, 0],
  signBlade: ['#ffffff', 0.63, 0],
} as const

export type BuildingMaterial = keyof typeof palette
type Library = Record<BuildingMaterial, PBRMaterial>
const libraries = new WeakMap<Scene, Library>()
const masonry = new Set<BuildingMaterial>([
  'limestone', 'paleConcrete', 'warmConcrete', 'brick', 'roof', 'wood', 'araStone',
  'araGranite', 'meritzGranite', 'stoneSpandrel', 'tileAccent',
])

function grain(x: number, y: number): number {
  const value = Math.imul(x + y * 15731, 0x45d9f3b)
  return (Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 24) / 255
}

function makeGrain(scene: Scene) {
  const size = 128
  const color = new Uint8Array(size * size * 4)
  const normal = new Uint8Array(size * size * 4)
  function elevation(x: number, y: number) {
    return grain((x + size) % size, (y + size) % size)
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4
      const mottling = elevation(x, y) * 0.58 + grain(x >> 3, y >> 3) * 0.42
      const value = 215 + Math.floor(mottling * 40)
      color.set([value, value, value, 255], index)
      const nx = (elevation(x - 1, y) - elevation(x + 1, y)) * 32
      const ny = (elevation(x, y - 1) - elevation(x, y + 1)) * 32
      normal.set([128 + nx, 128 + ny, 252, 255], index)
    }
  }
  const colorMap = RawTexture.CreateRGBATexture(color, size, size, scene)
  colorMap.name = 'Architecture aggregate'
  colorMap.gammaSpace = true
  const normalMap = RawTexture.CreateRGBATexture(normal, size, size, scene)
  normalMap.name = 'Architecture aggregate normal'
  normalMap.gammaSpace = false
  normalMap.level = 0.31
  return { colorMap, normalMap }
}

function brickwork(scene: Scene) {
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    const row = y >> 3
    const stagger = row % 2 === 0 ? 0 : 8
    for (let x = 0; x < size; x++) {
      const offset = (x + stagger) % 128
      const weather = grain(offset >> 4, row) * 22 + grain(x, y) * 13
      const pointing = y % 8 === 0 || offset % 16 === 0
      const shade = pointing ? [119, 108, 94] : [113 + weather, 64 + weather, 49 + weather]
      pixels.set([...shade, 255], (y * size + x) * 4)
    }
  }
  const map = RawTexture.CreateRGBATexture(pixels, size, size, scene, true)
  map.name = 'Tinted and pointed masonry'
  return map
}

const distantFacades = {
  distantCurtain: { frame: [117, 132, 139], pane: [72, 107, 123], sidelight: [57, 83, 98], jamb: 3, floor: 7 },
  distantLimestone: { frame: [170, 149, 115], pane: [60, 78, 81], sidelight: [71, 82, 86], jamb: 10, floor: 11 },
  distantConcrete: { frame: [171, 171, 164], pane: [74, 94, 98], sidelight: [65, 78, 83], jamb: 8, floor: 13 },
}

function makeDistantWall(scene: Scene, key: keyof typeof distantFacades): RawTexture {
  const size = 64
  const { frame, pane, sidelight, jamb, floor } = distantFacades[key]
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const window = y > floor && y < size - floor / 2 && x > jamb && x < size - jamb && x !== 43
      const profile = window ? (x < 43 ? pane : sidelight) : frame
      const shade = window ? 0.85 + 0.20 * y / size : 0.94 + grain(x, y) * 0.08
      const index = (y * size + x) * 4
      pixels.set([profile[0] * shade, profile[1] * shade, profile[2] * shade, 255], index)
    }
  }
  const texture = RawTexture.CreateRGBATexture(pixels, size, size, scene, true)
  texture.name = key
  texture.gammaSpace = true
  return texture
}

export function getBuildingMaterials(scene: Scene): Library {
  const existing = libraries.get(scene)
  if (existing) return existing

  const grainMaps = makeGrain(scene)
  const materials = {} as Library
  for (const key of Object.keys(palette) as BuildingMaterial[]) {
    const [color, roughness, metallic] = palette[key]
    const material = new PBRMaterial(`architecture-${key}`, scene)
    material.albedoColor = Color3.FromHexString(color).toLinearSpace()
    material.roughness = roughness
    material.metallic = metallic
    // Railings and the brise-soleil are thin sections visible from both sides.
    const closedCladding = masonry.has(key) || key.startsWith('west') || key.startsWith('distant')
    material.backFaceCulling = closedCladding
    material.twoSidedLighting = !closedCladding
    if (key.startsWith('glass') || key.endsWith('Glass')) {
      material.metallicF0Factor = 1.2
      material.indexOfRefraction = 1.48
    }
    if (masonry.has(key)) {
      material.albedoTexture = grainMaps.colorMap
      material.bumpTexture = grainMaps.normalMap
    }
    materials[key] = material
  }
  for (const key of Object.keys(distantFacades) as Array<keyof typeof distantFacades>) {
    materials[key].albedoTexture = makeDistantWall(scene, key)
  }
  materials.brick.albedoTexture = brickwork(scene)
  materials.shopGlass.alpha = 0.27
  materials.shopGlass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND
  materials.shopGlass.environmentIntensity = 0.85

  for (const [key, file] of [['sign', 'storefront-signs'], ['signBlade', 'storefront-blades']] as const) {
    const atlas = new Texture(`${import.meta.env.BASE_URL}assets/textures/${file}.png`, scene, false, true)
    atlas.wrapU = Texture.CLAMP_ADDRESSMODE
    atlas.wrapV = Texture.CLAMP_ADDRESSMODE
    materials[key].albedoTexture = atlas
    materials[key].emissiveTexture = atlas
    materials[key].emissiveColor = new Color3(0.29, 0.27, 0.24)
  }
  const roomSize = Math.min(2048, graphicsFor(scene).maxTextureSize)
  const rooms = new Texture(import.meta.env.BASE_URL + 'assets/textures/seocho/display-rooms-' + roomSize + '.webp', scene)
  const interior = materials.displayInterior
  interior.albedoTexture = rooms
  interior.emissiveTexture = rooms
  interior.emissiveColor = new Color3(.39,.36,.32)
  interior.environmentIntensity = .38
  materials.shopWarm.emissiveColor = new Color3(0.23, 0.15, 0.065)
  applyScannedFacades(scene, materials)
  for (const [key, file] of [['westCurtainGlass','Facade006'],['westStoneBays','Facade019A'],['westBrickBays','Facade018A']] as const) {
    const mat = materials[key]
    const size = Math.min(2048,graphicsFor(scene).maxTextureSize)
    const map = (channel: string, color = false) => {
      const texture = new Texture(import.meta.env.BASE_URL + 'assets/textures/seocho/' + file + '/' + channel + '-' + size + '.webp',scene)
      texture.gammaSpace = color
      return texture
    }
    mat.albedoTexture = map('color',true)
    mat.bumpTexture = map('normal')
    mat.metallicTexture = map('orm')
    mat.useRoughnessFromMetallicTextureAlpha = false
    mat.useRoughnessFromMetallicTextureGreen = true
    mat.useMetallnessFromMetallicTextureBlue = true
    mat.useAmbientOcclusionFromMetallicTextureRed = true
  }
  libraries.set(scene, materials)
  return materials
}
