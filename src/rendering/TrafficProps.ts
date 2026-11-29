import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { AssetPlacement } from '../assets/AssetRegistry'
import type { ChunkData, Road } from '../world/types'

type Finish = 'ivory' | 'graphite' | 'blue' | 'silver' | 'wine'
type Placement = {
  way: string
  distance: number
  lane: number
  finish: Finish
  van?: boolean
  model?: boolean
}

// Fractions follow the source way's direction within its owning chunk.
// The positions are set dressing for the first district.
const traffic: Record<string, Placement[]> = {
  '-1_-1': [
    { way: '1117538957', distance: .60, lane: 2, finish: 'ivory' },
    { way: '472042764', distance: .23, lane: 1, finish: 'silver', model: true },
    { way: '480850873', distance: .47, lane: 2, finish: 'graphite' },
  ],
  '-1_0': [
    { way: '523141074', distance: .52, lane: 2, finish: 'silver', model: true },
    { way: '520307304', distance: .44, lane: 1, finish: 'blue', van: true },
  ],
  '0_-1': [
    { way: '521766182', distance: .43, lane: 2, finish: 'graphite', model: true },
    { way: '1229817205', distance: .40, lane: 1, finish: 'ivory', van: true },
  ],
  '0_0': [
    { way: '520307303', distance: .47, lane: 2, finish: 'ivory' },
    { way: '375049565', distance: .31, lane: 3, finish: 'wine' },
    { way: '975332778', distance: .56, lane: 1, finish: 'silver', model: true },
  ],
}

const finishColors: Record<Finish, string> = {
  ivory: '#D7DBD9',
  graphite: '#2D343B',
  blue: '#334C62',
  silver: '#939D9F',
  wine: '#6B3034',
}

interface CarMaterials {
  paint: Record<Finish, PBRMaterial>
  tire: PBRMaterial
  glass: PBRMaterial
  metal: PBRMaterial
  lamps: PBRMaterial
  tail: PBRMaterial
}
const sceneMaterials = new WeakMap<Scene, CarMaterials>()

function materialsFor(scene: Scene): CarMaterials {
  const cached = sceneMaterials.get(scene)
  if (cached) return cached
  const material = (name: string, color: string, metallic: number, roughness: number) => {
    const result = new PBRMaterial(`traffic/${name}`, scene)
    result.albedoColor = Color3.FromHexString(color).toLinearSpace()
    result.metallic = metallic
    result.roughness = roughness
    return result
  }
  const paint = {} as Record<Finish, PBRMaterial>
  for (const [name, color] of Object.entries(finishColors) as [Finish, string][]) {
    paint[name] = material(name, color, .45, .31)
    paint[name].clearCoat.isEnabled = true
    paint[name].clearCoat.roughness = .23
  }
  const materials = {
    paint,
    tire: material('rubber and trim', '#28292B', .04, .82),
    glass: material('tinted windows', '#283941', .48, .18),
    metal: material('alloy and plates', '#9BA7AA', .76, .4),
    lamps: material('headlamp lens', '#CFD9D5', .18, .25),
    tail: material('tail lamps', '#932738', .14, .31),
  }
  sceneMaterials.set(scene, materials)
  return materials
}

function roadPose(road: Road, fraction: number, lane: number) {
  const segments = road.points.slice(1).map(([x, z], index) => {
    const [startX, startZ] = road.points[index]
    return { startX, startZ, dx: x - startX, dz: z - startZ, length: Math.hypot(x - startX, z - startZ) }
  })
  let distance = segments.reduce((total, segment) => total + segment.length, 0) * fraction
  for (const { startX, startZ, dx, dz, length } of segments) {
    if (length < .001) continue
    if (distance > length) {
      distance -= length
      continue
    }
    const laneWidth = road.width / road.lanes
    const offset = (lane + .5) * laneWidth - road.width * .5
    return {
      position: new Vector3(startX + (dx * distance + dz * offset) / length, .018,
        startZ + (dz * distance - dx * offset) / length),
      heading: Math.atan2(dx, dz),
    }
  }
}

export function parkedTraffic(data: ChunkData) {
  return (traffic[data.id] ?? []).flatMap((placement, index) => {
    const road = data.roads.find(item => item.id.startsWith(`way/${placement.way}@`))
    const pose = road && roadPose(road, placement.distance, placement.lane)
    return pose ? [{ ...placement, ...pose, id: `traffic/${data.id}/${index}` }] : []
  })
}

type Profile = [height: number, halfWidth: number, front: number, rear: number]

function shell(scene: Scene, name: string, profiles: Profile[], cap: boolean) {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const normals: number[] = []
  for (const [height, half, front, rear] of profiles) {
    const taper = Math.min(.28, (front - rear) * .24)
    const ring = [
      [-half * .68, front], [half * .68, front],
      [half * .92, front - taper * .33], [half, front - taper],
      [half, rear + taper], [half * .92, rear + taper * .36],
      [half * .68, rear], [-half * .68, rear],
      [-half * .92, rear + taper * .36], [-half, rear + taper],
      [-half, front - taper], [-half * .92, front - taper * .33],
    ]
    for (const [x, z] of ring) {
      positions.push(x, height, z)
      uvs.push(x / 2 + .5, z / 5 + .5)
    }
  }
  const stride = 12
  for (let profile = 1; profile < profiles.length; profile++) {
    const bottom = (profile - 1) * stride
    const top = bottom + stride
    for (let i = 0; i < stride; i++) {
      const next = (i + 1) % stride
      indices.push(bottom + i, top + i, top + next, bottom + i, top + next, bottom + next)
    }
  }
  if (cap) {
    const [height, , front, rear] = profiles[profiles.length - 1]
    // Duplicate the rim so vertical panels do not bend the roof normals.
    const originalRim = (profiles.length - 1) * stride
    const rim = positions.length / 3
    positions.push(...positions.slice(originalRim * 3))
    uvs.push(...uvs.slice(originalRim * 2))
    const center = positions.length / 3
    positions.push(0, height, (front + rear) * .5)
    uvs.push(.5, .5)
    for (let i = 0; i < stride; i++) indices.push(rim + i, center, rim + (i + 1) % stride)
  }
  VertexData.ComputeNormals(positions, indices, normals)
  const mesh = new Mesh(name, scene)
  const data = new VertexData()
  data.positions = positions
  data.indices = indices
  data.normals = normals
  data.uvs = uvs
  data.applyToMesh(mesh)
  return mesh
}

export function buildTrafficProps(scene: Scene, data: ChunkData, lod: number, assets?: AssetPlacement[]): Mesh[] {
  const placements = parkedTraffic(data)
  if (!placements.length) return []
  const kit = materialsFor(scene)
  const sets = new Map<PBRMaterial, Mesh[]>()
  const modelFallbacks: { position: Vector3; yaw: number; sets: Map<PBRMaterial, Mesh[]> }[] = []
  const parents: TransformNode[] = []
  for (const placement of placements) {
    const car = new TransformNode(placement.id, scene)
    car.position.copyFrom(placement.position)
    car.rotation.y = placement.heading
    parents.push(car)
    const carSets = placement.model && assets ? new Map<PBRMaterial, Mesh[]>() : sets
    if (carSets !== sets) modelFallbacks.push({ position: placement.position, yaw: placement.heading, sets: carSets })
    const add = (mesh: Mesh, material: PBRMaterial) => {
      mesh.parent = car
      const set = carSets.get(material)
      if (set) set.push(mesh)
      else carSets.set(material, [mesh])
      return mesh
    }
    const box = (name: string, position: Vector3, size: Vector3, material: PBRMaterial) => {
      const mesh = CreateBox(name, { width: size.x, height: size.y, depth: size.z }, scene)
      mesh.position.copyFrom(position)
      return add(mesh, material)
    }
    const body = kit.paint[placement.finish]
    const van = placement.van
    const belt = van ? 1.02 : .96
    const roof = van ? 1.68 : 1.42
    const nose = van ? 2.39 : 2.34
    const rear = van ? -2.38 : -2.32
    add(shell(scene, 'body', [
      [.32, .80, nose - .20, rear + .14],
      [.53, .92, nose, rear],
      [.78, .94, nose, rear + .03],
      [belt, .87, nose - .26, rear + .19],
    ], true), body)
    add(shell(scene, 'windows', [
      [belt + .014, .81, van ? 1.44 : 1.05, van ? -2.12 : -1.62],
      [roof - .092, van ? .76 : .66, van ? .76 : .43, van ? -2.04 : -.90],
    ], false), kit.glass)
    add(shell(scene, 'roof', [
      [roof - .09, van ? .77 : .68, van ? .77 : .43, van ? -2.04 : -.90],
      [roof, van ? .72 : .64, van ? .65 : .35, van ? -1.98 : -.83],
    ], true), body)

    for (const side of [-1, 1]) {
      box('headlamp', new Vector3(side * .57, .73, nose - .018), new Vector3(.49, .09, .083), kit.lamps)
      box('tail lamp', new Vector3(side * .61, .74, rear - .006), new Vector3(.42, .10, .076), kit.tail)
      if (lod === 0) {
        box('wing mirror', new Vector3(side * .95, belt + .13, van ? 1.1 : .75),
          new Vector3(.21, .105, .20), body)
        box('door frame', new Vector3(side * (van ? .781 : .758), belt + .16, -.23),
          new Vector3(.035, .32, .065), kit.tire)
      }
      for (const axle of [van ? -1.51 : -1.43, van ? 1.47 : 1.42]) {
        const wheel = CreateCylinder('wheel', { height: .22, diameter: .65, tessellation: 16 }, scene)
        wheel.rotation.z = Math.PI * .5
        wheel.position.set(side * .846, .345, axle)
        add(wheel, kit.tire)
        if (lod === 0) {
          const rim = CreateCylinder('wheel alloy', { height: .034, diameter: .395, tessellation: 12 }, scene)
          rim.rotation.z = Math.PI * .5
          rim.position.set(side * .961, .345, axle)
          add(rim, kit.metal)
        }
      }
    }
    box('grille', new Vector3(0, .55, nose + .002), new Vector3(.72, .17, .035), kit.tire)
    box('rear plate', new Vector3(0, .52, rear - .008), new Vector3(.41, .114, .037), kit.lamps)
  }

  const merge = (partSets: Map<PBRMaterial, Mesh[]>, suffix = '') => {
    const merged: Mesh[] = []
    for (const [material, meshes] of partSets) {
      for (const mesh of meshes) mesh.computeWorldMatrix(true)
      const mesh = Mesh.MergeMeshes(meshes, true, true)
      if (!mesh) {
        for (const source of meshes) source.dispose()
        continue
      }
      mesh.name = `traffic/${data.id}${suffix}/${material.name}`
      mesh.material = material
      mesh.receiveShadows = true
      mesh.isPickable = false
      mesh.checkCollisions = Object.values(kit.paint).includes(material)
      merged.push(mesh)
    }
    return merged
  }
  const merged = merge(sets)
  for (const [index, fallback] of modelFallbacks.entries()) {
    const meshes = merge(fallback.sets, `/fallback-${index}`)
    merged.push(...meshes)
    assets?.push({
      asset: 'parkedSedan',
      position: [fallback.position.x, fallback.position.y, fallback.position.z],
      yaw: fallback.yaw,
      // Keep the existing body shell for character collisions.
      onReady: () => meshes.forEach(mesh => { mesh.isVisible = false }),
    })
  }
  for (const parent of parents) parent.dispose()
  return merged
}
