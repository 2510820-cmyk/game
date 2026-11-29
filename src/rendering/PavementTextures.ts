import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { graphicsFor } from './GraphicsQuality'

export type Pavement = 'asphalt' | 'sidewalk' | 'plaza'

const size = 512

function hash(x: number, z: number) {
  let n = Math.imul(x + 17, 1597334677) ^ Math.imul(z + 93, 3812015801)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function noise(u: number, v: number, cells: number) {
  const x = u * cells
  const z = v * cells
  const i = Math.floor(x)
  const j = Math.floor(z)
  const tx = smooth(x - i)
  const tz = smooth(z - j)
  const at = (a: number, b: number) => hash(a % cells, b % cells)
  const low = at(i, j) * (1 - tx) + at(i + 1, j) * tx
  const high = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx
  return low * (1 - tz) + high * tz
}

function createTexture(scene: Scene, label: string, pixels: Uint8ClampedArray, color: boolean, dimension = size) {
  const tex = RawTexture.CreateRGBATexture(pixels, dimension, dimension, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
  tex.name = label
  tex.wrapU = Texture.WRAP_ADDRESSMODE
  tex.wrapV = Texture.WRAP_ADDRESSMODE
  tex.gammaSpace = color
  tex.anisotropicFilteringLevel = 8
  return tex
}

export function asphaltMaps(scene: Scene) {
  const source = import.meta.env.BASE_URL + 'assets/textures/pavement/'
  const resolution = graphicsFor(scene).maxTextureSize <= 512 ? '512' : '1k'
  const load = (pass: string, srgb: boolean) => {
    const tex = new Texture(source + `asphalt_01_${pass}_${resolution}.jpg`, scene)
    tex.gammaSpace = srgb
    tex.wrapU = Texture.WRAP_ADDRESSMODE
    tex.wrapV = Texture.WRAP_ADDRESSMODE
    tex.uScale = tex.vScale = 4 / 2.1
    tex.anisotropicFilteringLevel = 8
    return tex
  }
  const macroSize = 128
  const pixels = new Uint8ClampedArray(macroSize * macroSize * 4)
  for (let z = 0; z < macroSize; z++) {
    for (let x = 0; x < macroSize; x++) {
      const u = x / macroSize
      const v = z / macroSize
      const weathering = 30 * (noise(u, v, 5) - .5) + 16 * (noise(u, v, 13) - .5)
      pixels.set([127.5 + weathering, 128, 128, 128], (z * macroSize + x) * 4)
    }
  }
  const macro = createTexture(scene, 'asphalt broad wear', pixels, false, macroSize)
  macro.uScale = 4 / 92.0
  macro.vScale = 4 / 83.0
  const normal = load('nor_gl', false)
  normal.level = .58
  return { color: load('diff', true), normal, roughness: load('rough', false), macro }
}

export function pavementMaps(scene: Scene, style: Exclude<Pavement, 'asphalt'>) {
  const color = new Uint8ClampedArray(size * size * 4)
  const orm = new Uint8ClampedArray(color.length)
  const normal = new Uint8ClampedArray(color.length)
  const height = new Float32Array(size * size)
  const plaza = style === 'plaza'
  const blockWidth = plaza ? 64 : 32
  const courseHeight = plaza ? 64 : 16

  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x
      const p = i * 4
      const u = x / size
      const v = z / size
      const grit = hash(x, z)
      const mottling = noise(u, v, 5) - 0.5
      const mineral = noise(u, v, 61) - 0.5
      const row = Math.floor(z / courseHeight)
      const staggeredX = (x + (row % 2) * blockWidth / 2) % size
      const column = Math.floor(staggeredX / blockWidth)
      const dx = staggeredX % blockWidth
      const dz = z % courseHeight
      const edge = Math.min(dx, dz, blockWidth - 1 - dx, courseHeight - 1 - dz)
      const bevel = Math.min(1, edge / (plaza ? 2.5 : 1.6))
      const stone = hash(column, row)
      const slab = (plaza ? 148 : 135) + (stone - 0.5) * 15 + 14 * mottling + 13 * mineral + 10 * (grit - 0.5)
      const tone = 105 + (slab - 105) * bevel
      height[i] = bevel * (0.60 + 0.085 * stone + 0.055 * grit)
      const ao = 201 + 54 * bevel
      const rough = 231 - 24 * bevel + 17 * mineral
      color.set([tone * 1.04, tone * 1.025, tone, 255], p)
      orm.set([ao, rough, 0, 255], p)
    }
  }

  const sample = (x: number, z: number) => height[((z + size) % size) * size + ((x + size) % size)]
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x - 1, z) - sample(x + 1, z)) * .29
      const dz = (sample(x, z - 1) - sample(x, z + 1)) * .29
      const strength = 127 / Math.hypot(dx, dz, 1)
      normal.set([128 + dx * strength, 128 + dz * strength, 128 + strength, 255], (z * size + x) * 4)
    }
  }

  return {
    color: createTexture(scene, `${style} albedo`, color, true),
    orm: createTexture(scene, `${style} surface response`, orm, false),
    normal: createTexture(scene, `${style} normal`, normal, false),
  }
}
