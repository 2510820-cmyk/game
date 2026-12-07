import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Point } from '../world/types'

import { lanePaint } from './LanePaint'
import { applyStreetScan } from './SeochoMaterials'
import { asphaltMaps, pavementMaps, type Pavement } from './PavementTextures'

const streetPalettes = new WeakMap<Scene, ReturnType<typeof createPalette>>()

function material(scene: Scene, name: string, color: string, roughness: number, metallic = 0) {
  const surface = new PBRMaterial(name, scene)
  surface.albedoColor = Color3.FromHexString(color).toLinearSpace()
  surface.metallic = metallic
  surface.roughness = roughness
  return surface
}

function pavement(scene: Scene, name: string, style: Exclude<Pavement, 'asphalt'>) {
  const surface = material(scene, name, '#ffffff', 1)
  const maps = pavementMaps(scene, style)
  surface.albedoTexture = maps.color
  surface.metallicTexture = maps.orm
  surface.bumpTexture = maps.normal
  surface.useRoughnessFromMetallicTextureAlpha = false
  surface.useRoughnessFromMetallicTextureGreen = true
  surface.useAmbientOcclusionFromMetallicTextureRed = true
  return surface
}

function asphalt(scene: Scene, name: string, color: string, maps: ReturnType<typeof asphaltMaps>) {
  const surface = material(scene, name, color, 1)
  surface.albedoTexture = maps.color
  surface.bumpTexture = maps.normal
  surface.metallicTexture = maps.roughness
  surface.useRoughnessFromMetallicTextureAlpha = false
  surface.useRoughnessFromMetallicTextureGreen = true
  surface.useMetallnessFromMetallicTextureBlue = false
  surface.detailMap.texture = maps.macro
  surface.detailMap.diffuseBlendLevel = .56
  surface.detailMap.bumpLevel = 0
  surface.detailMap.roughnessBlendLevel = 0
  surface.detailMap.isEnabled = true
  return surface
}

function createPalette(scene: Scene) {
  const roadMaps = asphaltMaps(scene)
  const boulevard = material(scene, 'Seocho worn asphalt', '#eef0f2', 1)
  applyStreetScan(scene, boulevard, 'worn_asphalt', .85)
  const forecourt = material(scene, 'Seocho sidewalk pavers', '#ddddda', 1)
  applyStreetScan(scene, forecourt, 'rectangular_paving', 1.35)
  // The setback, edge paving and carriageway have different aggregate and scale.
  // Reuse the paving scan and its decoded data for the large plaza slabs.
  const plaza = forecourt.clone('station granite courses')
  plaza.albedoColor = Color3.FromHexString('#b9babc').toLinearSpace()
  return {
    boulevard, forecourt, lane: lanePaint(scene),
    asphalt: asphalt(scene, 'asphalt', '#e8edf4', roadMaps),
    asphaltRepair: asphalt(scene, 'asphalt repairs', '#d0d7df', roadMaps),
    sidewalk: pavement(scene, 'sidewalk pavers', 'sidewalk'),
    plaza,
    curb: material(scene, 'granite curb', '#9b9990', 0.86),
    curbBevel: material(scene, 'granite edge', '#bcb9ae', 0.81),
    white: material(scene, 'worn white road paint', '#e9e7da', 0.85),
    guide: material(scene, 'faded traffic guidance paint', '#cccbbf', 0.87),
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
type Buffers = { positions: number[]; indices: number[]; uvs: number[]; colors?: number[] }

export class StreetSurfaces {
  private readonly batches = new Map<PBRMaterial, Buffers>()

  face(surface: PBRMaterial, vertices: Vertex[], uvs?: Point[], tones?: number[]) {
    let batch = this.batches.get(surface)
    if (!batch) {
      batch = { positions: [], indices: [], uvs: [] }
      this.batches.set(surface, batch)
    }
    const start = batch.positions.length / 3
    if (tones && !batch.colors) batch.colors = new Array(start * 4).fill(1)
    for (let index = 0; index < vertices.length; index++) {
      const [x, y, z] = vertices[index]
      const uv = uvs?.[index] ?? [x / 4, z / 4]
      batch.positions.push(x, y, z)
      batch.uvs.push(...uv)
      const tone = tones?.[index] ?? 1
      batch.colors?.push(tone, tone, tone, 1)
      if (index >= 2) batch.indices.push(start, start + index - 1, start + index)
    }
  }

  flat(surface: PBRMaterial, points: Point[], y: number, uvs?: Point[], tones?: number[]) {
    this.face(surface, points.map(([x, z]) => [x, y, z]), uvs, tones)
  }

  finish(scene: Scene, parent: TransformNode) {
    for (const [surface, batch] of this.batches) {
      const data = new VertexData()
      data.positions = batch.positions
      data.indices = batch.indices
      data.uvs = batch.uvs
      if (batch.colors) data.colors = batch.colors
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
