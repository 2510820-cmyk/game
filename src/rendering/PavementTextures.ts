import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'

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

function createTexture(scene: Scene, label: string, pixels: Uint8ClampedArray, color: boolean) {
  const tex = RawTexture.CreateRGBATexture(pixels, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
  tex.name = label
  tex.wrapU = Texture.WRAP_ADDRESSMODE
  tex.wrapV = Texture.WRAP_ADDRESSMODE
  tex.gammaSpace = color
  tex.anisotropicFilteringLevel = 8
  return tex
}

export function pavementMaps(scene: Scene, style: Pavement) {
  const color = new Uint8ClampedArray(size * size * 4)
  const orm = new Uint8ClampedArray(color.length)
  const normal = new Uint8ClampedArray(color.length)
  const height = new Float32Array(size * size)
  const asphalt = style === 'asphalt'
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
      let tone: number
      let rough: number
      let ao = 255

      if (asphalt) {
        const pebble = noise(u, v, 203)
        const chips = pebble > 0.76 ? (pebble - 0.76) * 96 : 0
        tone = 76 + 23 * mottling + 14 * mineral + 12 * (grit - 0.5) + chips
        height[i] = 0.4 * pebble + 0.12 * mineral + 0.15 * grit
        rough = 232 + 16 * mineral - 11 * (pebble - 0.5)
      } else {
        const row = Math.floor(z / courseHeight)
        const staggeredX = (x + (row % 2) * blockWidth / 2) % size
        const column = Math.floor(staggeredX / blockWidth)
        const dx = staggeredX % blockWidth
        const dz = z % courseHeight
        const edge = Math.min(dx, dz, blockWidth - 1 - dx, courseHeight - 1 - dz)
        const bevel = Math.min(1, edge / (plaza ? 2.5 : 1.6))
        const stone = hash(column, row)
        const slab = (plaza ? 147 : 132) + (stone - 0.5) * 16 + 17 * mottling + 14 * mineral + 10 * (grit - 0.5)
        tone = 94 + (slab - 94) * bevel
        height[i] = bevel * (0.60 + 0.085 * stone + 0.055 * grit)
        ao = 183 + 72 * bevel
        rough = 231 - 24 * bevel + 17 * mineral
      }

      color.set(asphalt ? [tone * 1.015, tone * 1.008, tone, 255]
        : [tone * 1.04, tone * 1.025, tone, 255], p)
      orm.set([ao, rough, 0, 255], p)
    }
  }

  const sample = (x: number, z: number) => height[((z + size) % size) * size + ((x + size) % size)]
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x - 1, z) - sample(x + 1, z)) * (asphalt ? 0.24 : 0.37)
      const dz = (sample(x, z - 1) - sample(x, z + 1)) * (asphalt ? 0.24 : 0.37)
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
