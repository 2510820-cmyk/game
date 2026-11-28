import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Point } from '../world/types'

const textureSize = 256
const streetPalettes = new WeakMap<Scene, ReturnType<typeof createPalette>>()

function material(scene: Scene, name: string, color: string, roughness: number, metallic = 0) {
  const surface = new PBRMaterial(name, scene)
  surface.albedoColor = Color3.FromHexString(color).toLinearSpace()
  surface.metallic = metallic
  surface.roughness = roughness
  return surface
}

function texture(scene: Scene, name: string, pixels: Uint8ClampedArray, isColor: boolean) {
  const result = new DynamicTexture(name, textureSize, scene, true, Texture.TRILINEAR_SAMPLINGMODE)
  const context = result.getContext() as CanvasRenderingContext2D
  const image = context.createImageData(textureSize, textureSize)
  image.data.set(pixels)
  context.putImageData(image, 0, 0)
  result.wrapU = Texture.WRAP_ADDRESSMODE
  result.wrapV = Texture.WRAP_ADDRESSMODE
  result.anisotropicFilteringLevel = 8
  result.gammaSpace = isColor
  result.update(false)
  return result
}

function seededNoise(x: number, y: number) {
  let value = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return ((value ^ (value >>> 16)) >>> 0) / 0xffffffff
}

function profileTextures(scene: Scene, style: 'asphalt' | 'pavers') {
  const count = textureSize * textureSize
  const color = new Uint8ClampedArray(count * 4)
  const height = new Float32Array(count)
  const normals = new Uint8ClampedArray(count * 4)
  const roughness = new Uint8ClampedArray(count * 4)
  for (let z = 0; z < textureSize; z++) {
    for (let x = 0; x < textureSize; x++) {
      const index = z * textureSize + x
      const pixel = index * 4
      const fine = seededNoise(x, z)
      const coarse = seededNoise(x >> 2, z >> 2)
      let value: number
      let tint: [number, number, number]
      if (style === 'asphalt') {
        const aggregate = fine > 0.91 ? 16 : fine < 0.09 ? -14 : 0
        const patch = Math.sin(0.025 * (x - z)) * Math.cos(0.05 * x) * 4
        value = 74 + aggregate + 9 * (coarse - 0.5) + patch
        height[index] = 0.65 * fine + 0.3 * coarse
        tint = [1.05, 1.02, 1]
      } else {
        const row = z >> 5
        const column = (x + 16 * (row % 2)) >> 5
        const localX = (x + 16 * (row % 2)) % 32
        const localZ = z % 32
        const seam = localX === 0 || localZ === 0
        const bevel = localX === 1 || localZ === 1 || localX === 31 || localZ === 31
        value = seam ? 103 : 147 + 29 * seededNoise(column % 8, row) + 11 * (fine - 0.5) - (bevel ? 12 : 0)
        height[index] = seam ? 0.15 : bevel ? 0.62 : 0.8 + 0.13 * fine
        tint = [1.02, 1, 0.95]
      }
      color.set([value * tint[0], value * tint[1], value * tint[2], 255], pixel)
      roughness.set([255, (style === 'asphalt' ? 226 : 210) + (fine - 0.5) * 24, 0, 255], pixel)
    }
  }
  const sample = (x: number, z: number) =>
    height[((z + textureSize) % textureSize) * textureSize + ((x + textureSize) % textureSize)]
  for (let z = 0; z < textureSize; z++) {
    for (let x = 0; x < textureSize; x++) {
      const nx = 0.27 * (sample(x - 1, z) - sample(x + 1, z))
      const ny = 0.27 * (sample(x, z - 1) - sample(x, z + 1))
      const scale = 127 / Math.hypot(nx, ny, 1)
      normals.set([128 + nx * scale, 128 + ny * scale, 128 + scale, 255], (z * textureSize + x) * 4)
    }
  }
  return {
    color: texture(scene, `${style} albedo`, color, true),
    roughness: texture(scene, `${style} roughness`, roughness, false),
    normal: texture(scene, `${style} normal`, normals, false),
  }
}

function pavement(scene: Scene, style: 'asphalt' | 'pavers') {
  const surface = material(scene, style, '#ffffff', 1)
  const maps = profileTextures(scene, style)
  surface.albedoTexture = maps.color
  surface.metallicTexture = maps.roughness
  surface.bumpTexture = maps.normal
  surface.useRoughnessFromMetallicTextureAlpha = false
  surface.useRoughnessFromMetallicTextureGreen = true
  return surface
}

function createPalette(scene: Scene) {
  return {
    asphalt: pavement(scene, 'asphalt'),
    sidewalk: pavement(scene, 'pavers'),
    curb: material(scene, 'granite curb', '#9b9990', 0.86),
    curbBevel: material(scene, 'granite edge', '#bcb9ae', 0.81),
    white: material(scene, 'worn white road paint', '#e9e7da', 0.85),
    warm: material(scene, 'amber center lines', '#dba34c', 0.79),
    blue: material(scene, 'transit lane blue', '#597f9b', 0.88),
    iron: material(scene, 'cast iron covers', '#474a46', 0.81, 0.17),
    dark: material(scene, 'drain recess', '#292c2a', 0.89),
    tactile: material(scene, 'tactile warning tiles', '#bd9848', 0.88),
  }
}

export function streetPalette(scene: Scene) {
  let palette = streetPalettes.get(scene)
  if (!palette) {
    palette = createPalette(scene)
    streetPalettes.set(scene, palette)
  }
  return palette
}

type Vertex = [x: number, y: number, z: number]
type Buffers = { positions: number[]; indices: number[]; uvs: number[] }

export class StreetSurfaces {
  private readonly batches = new Map<PBRMaterial, Buffers>()

  face(surface: PBRMaterial, vertices: Vertex[], uvs?: Point[]) {
    let batch = this.batches.get(surface)
    if (!batch) {
      batch = { positions: [], indices: [], uvs: [] }
      this.batches.set(surface, batch)
    }
    const start = batch.positions.length / 3
    for (let index = 0; index < vertices.length; index++) {
      const [x, y, z] = vertices[index]
      const uv = uvs?.[index] ?? [x / 4, z / 4]
      batch.positions.push(x, y, z)
      batch.uvs.push(...uv)
      if (index >= 2) batch.indices.push(start, start + index - 1, start + index)
    }
  }

  flat(surface: PBRMaterial, points: Point[], y: number, uvs?: Point[]) {
    this.face(surface, points.map(([x, z]) => [x, y, z]), uvs)
  }

  finish(scene: Scene, parent: TransformNode) {
    for (const [surface, batch] of this.batches) {
      const data = new VertexData()
      data.positions = batch.positions
      data.indices = batch.indices
      data.uvs = batch.uvs
      data.normals = []
      VertexData.ComputeNormals(batch.positions, batch.indices, data.normals, {
        useRightHandedSystem: scene.useRightHandedSystem,
      })
      const mesh = new Mesh(`${parent.name} ${surface.name}`, scene)
      data.applyToMesh(mesh)
      mesh.parent = parent
      mesh.material = surface
      mesh.receiveShadows = true
      mesh.isPickable = false
      mesh.freezeWorldMatrix()
    }
  }
}
