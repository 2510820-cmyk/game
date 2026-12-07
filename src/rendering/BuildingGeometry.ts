import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Point } from '../world/types'
import { getBuildingMaterials, type BuildingMaterial } from './BuildingMaterials'
import { districtMaterial } from './DistrictReflections'

type Vertex = [number, number, number]
type UV = [number, number]
type Quad = [Vertex, Vertex, Vertex, Vertex]
type Sway = (height: number) => Point
const capUv: [UV, UV, UV, UV] = [[0, 0], [1, 0], [1, 1], [0, 1]]
const surfaceUv = (width: number, height: number): [UV, UV, UV, UV] => [
  [0, 0], [width * .39, 0], [width * .39, height * .39], [0, height * .39],
]

class BuildingSurface {
  positions: number[] = []
  normals: number[] = []
  indices: number[] = []
  uvs: number[] = []

  append(vertices: Vertex[], triangles: number[], normal: Vertex, uvs: UV[], sway?: Sway) {
    const offset = this.positions.length / 3
    for (let index = 0; index < vertices.length; index++) {
      const [x, y, z] = vertices[index]
      if (sway) {
        const [shiftX, shiftZ] = sway(y)
        const [nextX, nextZ] = sway(y + 0.025)
        const adjustedY = normal[1] - 40 * (normal[0] * (nextX - shiftX) + normal[2] * (nextZ - shiftZ))
        const length = Math.hypot(normal[0], adjustedY, normal[2])
        this.positions.push(x + shiftX, y, z + shiftZ)
        this.normals.push(normal[0] / length, adjustedY / length, normal[2] / length)
      } else {
        this.positions.push(x, y, z)
        this.normals.push(...normal)
      }
      this.uvs.push(...uvs[index])
    }
    for (const index of triangles) this.indices.push(offset + index)
  }
}

function side(a: Point, b: Point, c: Point) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

export function cleanFootprint(footprint: Point[]): Point[] {
  let area = 0
  const ring = footprint.filter((point, index) => {
    const next = footprint[(index + 1) % footprint.length]
    area += point[0] * next[1] - next[0] * point[1]
    return Math.hypot(point[0] - next[0], point[1] - next[1]) > 0.025
  })
  const simplified = ring.filter((point, index) => {
    const previous = ring[(index + ring.length - 1) % ring.length]
    const next = ring[(index + 1) % ring.length]
    return Math.abs(side(previous, point, next)) > 0.002
  })
  return area < 0 ? simplified.reverse() : simplified
}

export function capTriangles(ring: Point[]) {
  const remaining = ring.map((_, index) => index)
  const triangles: number[] = []
  while (remaining.length > 3) {
    const windingPoint = remaining.findIndex((center, index) => {
      const left = remaining[(index + remaining.length - 1) % remaining.length]
      const right = remaining[(index + 1) % remaining.length]
      const a = ring[left]
      const b = ring[center]
      const c = ring[right]
      if (side(a, b, c) <= 0) return false

      return !remaining.some((point) => point !== left && point !== center && point !== right
        && side(a, b, ring[point]) >= -0.0001
        && side(b, c, ring[point]) >= -0.0001
        && side(c, a, ring[point]) >= -0.0001)
    })
    if (windingPoint < 0) return []
    triangles.push(
      remaining[(windingPoint + remaining.length - 1) % remaining.length],
      remaining[windingPoint],
      remaining[(windingPoint + 1) % remaining.length],
    )
    remaining.splice(windingPoint, 1)
  }
  return triangles.concat(remaining)
}

export class FacadeEdge {
  readonly length: number
  readonly dx: number
  readonly dz: number

  constructor(readonly start: Point, end: Point, readonly index = 0) {
    this.length = Math.hypot(end[0] - start[0], end[1] - start[1])
    this.dx = (end[0] - start[0]) / this.length
    this.dz = (end[1] - start[1]) / this.length
  }

  at(distance: number, elevation: number, projection: number): Vertex {
    return [
      this.start[0] + this.dx * distance + this.dz * projection,
      elevation,
      this.start[1] + this.dz * distance - this.dx * projection,
    ]
  }
}

export class BuildingGeometry {
  sway?: Sway
  private readonly collider = new BuildingSurface()
  private readonly surfaces = new Map<string, {
    material: BuildingMaterial
    collision: boolean
    data: BuildingSurface
  }>()

  private surface(material: BuildingMaterial, collision = false) {
    const id = collision ? `shell-${material}` : material
    let surface = this.surfaces.get(id)
    if (!surface) {
      surface = { material, collision, data: new BuildingSurface() }
      this.surfaces.set(id, surface)
    }
    return surface.data
  }

  panel(
    edge: FacadeEdge,
    start: number,
    end: number,
    bottom: number,
    top: number,
    projection: number,
    material: BuildingMaterial,
    collision = false,
    texture?: { sign: number } | { tiles: UV; vOffset?: number },
  ) {
    if (end - start < 0.01 || top - bottom < 0.01) return
    const [u, v] = texture && 'tiles' in texture ? texture.tiles : [(end - start) * 0.39, (top - bottom) * 0.39]
    const bottomV = texture && 'tiles' in texture ? texture.vOffset ?? 0 : 0
    let uv: [UV, UV, UV, UV] = [[0, bottomV], [u, bottomV], [u, v + bottomV], [0, v + bottomV]]
    if (texture && 'sign' in texture) {
      const { sign } = texture
      const inset = 0.006
      const [columns, rows] = material === 'signBlade' ? [8, 4] : [4, 8]
      const left = (sign % columns) / columns + inset
      const right = left + 1 / columns - inset * 2
      const upper = 1 - Math.floor(sign / columns) / rows - inset
      const lower = upper - 1 / rows + inset * 2
      uv = [[left, lower], [right, lower], [right, upper], [left, upper]]
    }

    this.face(material, [
      edge.at(start, bottom, projection), edge.at(end, bottom, projection),
      edge.at(end, top, projection), edge.at(start, top, projection),
    ], [edge.dz, 0, -edge.dx], uv, collision)
  }

  /** Five surfaces form a walk-by room. The offset walls give the interior
   * real parallax as the camera passes its glazing. */
  displayRoom(edge: FacadeEdge, left: number, right: number, floor: number, ceiling: number,
    rear: number, front: number, room: number) {
    const wall = (column: number, points: Quad, normal: Vertex) => {
      const u = column / 4, v = 1 - (room + 1) / 4
      const lo = 6 / 2048, hi = .25 - lo
      this.face('displayInterior', points, normal, [[u+lo,v+lo],[u+hi,v+lo],[u+hi,v+hi],[u+lo,v+hi]])
    }
    const a = edge.at(left,floor,rear), b = edge.at(right,floor,rear)
    const c = edge.at(right,ceiling,rear), d = edge.at(left,ceiling,rear)
    const e = edge.at(left,floor,front), f = edge.at(right,floor,front)
    const g = edge.at(right,ceiling,front), h = edge.at(left,ceiling,front)
    wall(0,[a,b,c,d],[edge.dz,0,-edge.dx])
    wall(1,[e,a,d,h],[edge.dx,0,edge.dz])
    wall(2,[b,f,g,c],[-edge.dx,0,-edge.dz])
    wall(3,[d,c,g,h],[0,-1,0])
    this.face('araGranite',[e,f,b,a],[0,1,0],surfaceUv(right-left,front-rear))
  }

  /** Preserve footprint collision where the visual façade has recessed openings. */
  collisionWall(edge: FacadeEdge, bottom: number, top: number) {
    this.collider.append([
      edge.at(0, bottom, 0), edge.at(edge.length, bottom, 0),
      edge.at(edge.length, top, 0), edge.at(0, top, 0),
    ], [0, 1, 2, 0, 2, 3], [edge.dz, 0, -edge.dx], capUv, this.sway)
  }

  /** Return faces of a window opening, with the frame extending into the wall. */
  reveal(
    edge: FacadeEdge, from: number, to: number, bottom: number, top: number,
    setback: number, wall: number, material: BuildingMaterial,
  ) {
    const z = wall - setback
    const height = top - bottom
    const width = to - from
    const a = edge.at(from, bottom, wall), b = edge.at(to, bottom, wall)
    const c = edge.at(to, top, wall), d = edge.at(from, top, wall)
    const e = edge.at(from, bottom, z), f = edge.at(to, bottom, z)
    const g = edge.at(to, top, z), h = edge.at(from, top, z)
    this.face(material, [a, e, h, d], [edge.dx, 0, edge.dz], surfaceUv(setback, height))
    this.face(material, [f, b, c, g], [-edge.dx, 0, -edge.dz], surfaceUv(setback, height))
    this.face(material, [a, b, f, e], [0, 1, 0], surfaceUv(width, setback))
    this.face(material, [h, g, c, d], [0, -1, 0], surfaceUv(width, setback))
  }

  box(
    edge: FacadeEdge,
    start: number,
    end: number,
    bottom: number,
    top: number,
    rear: number,
    front: number,
    material: BuildingMaterial,
    frontRise = 0,
  ) {
    if (end - start < 0.01 || top - bottom < 0.01 || front - rear < 0.01) return
    const a = edge.at(start, bottom, rear)
    const b = edge.at(end, bottom, rear)
    const c = edge.at(end, bottom + frontRise, front)
    const d = edge.at(start, bottom + frontRise, front)
    const e = edge.at(start, top, rear)
    const f = edge.at(end, top, rear)
    const g = edge.at(end, top + frontRise, front)
    const h = edge.at(start, top + frontRise, front)
    const faceUv = surfaceUv(end - start, top - bottom)
    const endUv = surfaceUv(front - rear, top - bottom)
    const lengthUv = surfaceUv(end - start, front - rear)
    this.face(material, [d, c, g, h], [edge.dz, 0, -edge.dx], faceUv)
    this.face(material, [b, a, e, f], [-edge.dz, 0, edge.dx], faceUv)
    this.face(material, [a, d, h, e], [-edge.dx, 0, -edge.dz], endUv)
    this.face(material, [c, b, f, g], [edge.dx, 0, edge.dz], endUv)
    const slope = frontRise / (front - rear)
    const length = Math.hypot(slope, 1)
    const topNormal: Vertex = [-slope * edge.dz / length, 1 / length, slope * edge.dx / length]
    this.face(material, [e, h, g, f], topNormal, lengthUv)
    this.face(material, [a, b, c, d], [-topNormal[0], -topNormal[1], -topNormal[2]], lengthUv)
  }

  roof(ring: Point[], elevation: number | ((point: Point) => number), material: BuildingMaterial, underside = false) {
    const vertices: Vertex[] = ring.map((point) => [
      point[0], typeof elevation === 'number' ? elevation : elevation(point), point[1],
    ])
    const triangles = capTriangles(ring)
    if (triangles.length === 0) return
    const [a, b, c] = triangles.slice(0, 3).map(index => vertices[index])
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const normal: Vertex = [
      ac[1] * ab[2] - ac[2] * ab[1], ac[2] * ab[0] - ac[0] * ab[2], ac[0] * ab[1] - ac[1] * ab[0],
    ]
    if (underside) {
      for (let i = 0; i < triangles.length; i += 3) [triangles[i], triangles[i + 2]] = [triangles[i + 2], triangles[i]]
    }
    const length = Math.hypot(...normal) * (underside ? -1 : 1)
    this.surface(material, !underside).append(vertices, triangles, [normal[0] / length, normal[1] / length, normal[2] / length],
      ring.map(([x, z]) => [x * 0.39, z * 0.39]), this.sway)
  }

  roofEdge(edge: FacadeEdge, height: (point: Point) => number, depth: number, material: BuildingMaterial) {
    const [x0, , z0] = edge.at(0, 0, 0)
    const [x1, , z1] = edge.at(edge.length, 0, 0)
    const top0 = height([x0, z0])
    const top1 = height([x1, z1])
    this.face(material, [
      [x0, top0 - depth, z0], [x1, top1 - depth, z1], [x1, top1, z1], [x0, top0, z0],
    ], [edge.dz, 0, -edge.dx])
  }

  private face(material: BuildingMaterial, points: Quad, normal: Vertex, uvs = capUv, collision = false) {
    this.surface(material, collision).append(points, [0, 1, 2, 0, 2, 3], normal, uvs, this.sway)
  }

  finish(scene: Scene, chunkId: string, collisionEnabled: boolean): Mesh[] {
    const materials = getBuildingMaterials(scene)
    const batches = [...this.surfaces]
    if (collisionEnabled && this.collider.indices.length > 0) {
      batches.push(['collision', { material: 'charcoal', collision: true, data: this.collider }])
    }
    return batches.map(([id, { material, data, collision }]) => {
      const mesh = new Mesh(`architecture-${chunkId}-${id}`, scene)
      const vertices = new VertexData()
      vertices.positions = data.positions
      vertices.indices = data.indices
      vertices.normals = data.normals
      vertices.uvs = data.uvs
      vertices.applyToMesh(mesh, false)
      const bounds = mesh.getBoundingInfo().boundingBox.center
      mesh.material = districtMaterial(scene, materials[material], bounds.x, bounds.z)
      mesh.isVisible = id !== 'collision'
      mesh.receiveShadows = mesh.isVisible
      mesh.checkCollisions = collision && collisionEnabled
      mesh.isPickable = collision
      mesh.freezeWorldMatrix()
      return mesh
    })
  }
}
