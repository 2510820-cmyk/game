import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Building, Point, Road, WorldBounds } from '../world/types'
import { capTriangles, cleanFootprint, FacadeEdge } from './BuildingGeometry'

export interface SkylineManifest {
  schemaVersion: number
  visualOnly: boolean
  origin: { latitude: number; longitude: number }
  bounds: WorldBounds
  nearBounds: WorldBounds
  tileSize: number
  buildings: number
  roads: number
  data: string
}

export interface SkylineTile {
  id: string
  bounds: WorldBounds
  buildings: Pick<Building, 'id' | 'name' | 'footprint' | 'height' | 'heightSource'>[]
  roads: Pick<Road, 'id' | 'name' | 'kind' | 'points' | 'width' | 'widthSource'>[]
}

type Vertex = [x: number, y: number, z: number]
type Tint = [red: number, green: number, blue: number]
const quad = [0, 1, 2, 0, 2, 3]
const groundLevel = -0.048
const streetsLevel = 0.008
const groundTint: Tint = [0.48, 0.49, 0.47]
const quietStreet: Tint = [0.36, 0.375, 0.38]
const arterialStreet: Tint = [0.33, 0.35, 0.37]
const concreteTints: Tint[] = [
  [0.62, 0.59, 0.54], [0.65, 0.65, 0.61], [0.55, 0.51, 0.47], [0.57, 0.60, 0.60], [0.52, 0.55, 0.54],
]
const glassTints: Tint[] = [[0.42, 0.52, 0.57], [0.46, 0.54, 0.54], [0.52, 0.57, 0.61], [0.39, 0.47, 0.51]]

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform mat4 view;
varying vec4 vColor;
varying vec3 vViewPosition;
varying vec2 vGround;
varying float vHeight;
varying vec2 vRoad;
void main() {
  vRoad = uv;
  vColor = color;
  vGround = position.xz;
  vHeight = position.y;
  vViewPosition = (view * vec4(position, 1.0)).xyz;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`

const fragmentSource = `
precision highp float;
uniform vec3 hazeColor;
uniform float hazeFar;
uniform vec2 cameraXZ;
varying vec4 vColor;
varying vec3 vViewPosition;
varying vec2 vGround;
varying float vHeight;
varying vec2 vRoad;
// Integral of a periodic stripe over the pixel footprint, including multiple periods.
float pulseIntegral(float x, float duty) { return floor(x)*duty + min(fract(x),duty); }
float pixelCoverage(float x, float width, float duty) {
  float left = x + .5*duty - .5*width;
  return clamp((pulseIntegral(left+width,duty)-pulseIntegral(left,duty))/width,0.,1.);
}
void main() {
  float distanceFromEye = length(vViewPosition);
  float horizontalDistance = length(vGround - cameraXZ);
  float haze = smoothstep(250.0, hazeFar, mix(horizontalDistance,distanceFromEye,.32));
  float blocks = sin(vGround.x * 0.053 + vGround.y * 0.031)
    * cos(vGround.y * 0.07 - vGround.x * 0.018);
  float storey = abs(fract(vHeight / 3.55) - 0.5);
  float aa = clamp(fwidth(vHeight) / 3.55, 0.025, 0.44);
  float bands = 1.0 - smoothstep(0.24 - aa, 0.24 + aa, storey);
  float facade = (1.0 - vColor.a) * smoothstep(2.0, 6.0, vHeight) * (1.0 - haze);
  float daylight = clamp((hazeColor.b - .155) / .695, 0., 1.);
  vec3 color = mix(vec3(.13,.17,.24),vec3(1.),daylight) * vColor.rgb * (1.0 - 0.13 * facade * bands) + vec3(vColor.a * blocks * 0.012);
  // Interpolated lane units, with footprint filtering on both axes.
  // A negative longitudinal coordinate marks non-arterial geometry.
  // Evaluate derivatives for the entire fragment quad before applying the
  // arterial mask. A varying branch here makes the translated WGSL invalid.
  vec2 roadFootprint = fwidth(vRoad);
  float w = max(roadFootprint.x, .001);
  float stripe = pixelCoverage(vRoad.x, w, .044);
  float dash = pixelCoverage(vRoad.y / 8., max(.001,roadFootprint.y / 8.), .45);
  color += vec3(.44,.43,.39) * stripe * dash * daylight * step(0.0,vRoad.y);
  // Street-level aerosols thin out above the roofs. Preserve nearby facade contrast.
  float lowerAir = exp(-max(vHeight, 0.0) / 62.0);
  haze *= .73 + .27 * lowerAir;
  vec2 office = floor(vec2((vGround.x + vGround.y) / 4.2, vHeight / 3.55));
  float lit = step(.76, fract(sin(dot(office, vec2(17.13, 47.77))) * 3187.2));
  // Keep facade bays legible at a distance without adding meshes or aliasing
  // subpixel mullions. Roofs and paved surfaces keep their original colour.
  vec2 wallNormal = abs(vec2(dFdx(vGround.y)*dFdy(vHeight)-dFdy(vGround.y)*dFdx(vHeight),
    dFdx(vGround.x)*dFdy(vHeight)-dFdy(vGround.x)*dFdx(vHeight)));
  float horizontal = wallNormal.x>wallNormal.y ? vGround.y : vGround.x;
  float unit = horizontal/3.2;
  float jamb = abs(fract(unit)-.5);
  float bay = 1.-smoothstep(.36-clamp(fwidth(unit),.015,.3),.48,jamb);
  float glazing = facade*bands*bay;
  float room = fract(sin(dot(office, vec2(12.73,37.41))) * 2184.);
  color = mix(color, color*vec3(.61,.76,.90)+vec3(.012,.026,.04)*room,glazing*daylight*.86);
  color += vec3(.36,.265,.15) * (1.0 - daylight) * facade * bands * lit;
  gl_FragColor = vec4(mix(color, hazeColor, 0.90 * haze), 1.0);
}`

function tileDistance({ minX, minZ, maxX, maxZ }: WorldBounds) {
  return Math.hypot(Math.max(minX, -maxX, 0), Math.max(minZ, -maxZ, 0))
}

function stableColor(id: string) {
  let seed = 2166136261
  for (const character of id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619)
  return seed >>> 0
}

class SkylineBatch {
  private readonly positions: number[] = []
  private readonly indices: number[] = []
  private readonly colors: number[] = []
  private readonly roadUv: number[] = []

  add(vertices: Vertex[], indices: number[], tint: Tint, ground = false, markings?: Point[]) {
    const first = this.positions.length / 3
    for (const [i,corner] of vertices.entries()) {
      this.roadUv.push(...(markings?.[i] ?? [0,-1]))
      this.positions.push(...corner)
      this.colors.push(...tint, ground ? 1 : 0)
    }
    for (const index of indices) this.indices.push(first + index)
  }

  mesh(scene: Scene, material: ShaderMaterial, id: string) {
    const geometry = new VertexData()
    geometry.positions = this.positions
    geometry.indices = this.indices
    geometry.colors = this.colors
    geometry.uvs = this.roadUv
    const mesh = new Mesh(`skyline-${id}`, scene)
    geometry.applyToMesh(mesh)
    mesh.material = material
    mesh.isPickable = false
    mesh.freezeWorldMatrix()
    return mesh
  }
}

function emitBuilding(batch: SkylineBatch, building: SkylineTile['buildings'][number]) {
  const ring = cleanFootprint(building.footprint)
  if (ring.length < 3) return
  const seed = stableColor(building.id)
  const tints = building.height > 42 && seed % 4 !== 0 ? glassTints : concreteTints
  const tint = tints[seed % tints.length]
  // Keep the mapped height. Set back the mechanical floor inside convex quadrilateral roofs.
  const corners = ring.map(([x, z], i) => {
    const b = ring[(i + 1) % ring.length], c = ring[(i + 2) % ring.length]
    return (b[0] - x) * (c[1] - b[1]) - (b[1] - z) * (c[0] - b[0])
  })
  const crown = building.height > 34 && ring.length === 4 && seed % 3 !== 0 &&
    (corners.every(v => v > 0) || corners.every(v => v < 0))
  const parapet = building.height - (crown ? Math.min(8, building.height * .09) : 0)
  for (let i = 0; i < ring.length; i++) {
    const edge = new FacadeEdge(ring[i], ring[(i + 1) % ring.length])
    const sun = Math.max(0, -0.63 * edge.dz + 0.40 * edge.dx)
    const shade = 0.78 + 0.27 * sun
    batch.add([
      edge.at(0, groundLevel, 0), edge.at(edge.length, groundLevel, 0),
      edge.at(edge.length, parapet, 0), edge.at(0, parapet, 0),
    ], quad, [tint[0] * shade, tint[1] * shade, tint[2] * shade + 0.015 * (1 - sun)])
  }
  const roof = capTriangles(ring)
  if (roof.length > 0) {
    batch.add(ring.map(([x, z]) => [x, parapet, z]), roof,
      [tint[0] * 0.90 + 0.07, tint[1] * 0.89 + 0.07, tint[2] * 0.87 + 0.07], true)
    if (crown) {
      const cx = ring.reduce((sum, p) => sum + p[0], 0) / 4
      const cz = ring.reduce((sum, p) => sum + p[1], 0) / 4
      const penthouse = ring.map(([x, z]): Point => [cx + (x - cx) * .63, cz + (z - cz) * .63])
      for (let i = 0; i < 4; i++) {
        const edge = new FacadeEdge(penthouse[i], penthouse[(i + 1) % 4])
        const shade = .65 + .2 * Math.abs(edge.dx)
        batch.add([edge.at(0, parapet, 0), edge.at(edge.length, parapet, 0),
          edge.at(edge.length, building.height, 0), edge.at(0, building.height, 0)], quad,
          [tint[0] * shade, tint[1] * shade, tint[2] * shade], true)
      }
      batch.add(penthouse.map(([x, z]) => [x, building.height, z]), roof, tint, true)
    }
  }
}

function emitRoad(batch: SkylineBatch, road: SkylineTile['roads'][number]) {
  const tint = road.width > 10 ? arterialStreet : quietStreet
  const directions = road.points.slice(1).map((point, i): Point => {
    const from = road.points[i]
    const distance = Math.hypot(point[0] - from[0], point[1] - from[1])
    return [(point[0] - from[0]) / distance, (point[1] - from[1]) / distance]
  })
  const offsets = road.points.map((_, i): Point => {
    const previous = directions[Math.max(0, i - 1)]
    const next = directions[Math.min(directions.length - 1, i)]
    const width = road.width * 0.5 / Math.max(0.70, 1 + previous[0] * next[0] + previous[1] * next[1])
    return [-(previous[1] + next[1]) * width, (previous[0] + next[0]) * width]
  })
  const edge = (i: number, side: number): Vertex => [
    road.points[i][0] + offsets[i][0] * side, streetsLevel, road.points[i][1] + offsets[i][1] * side,
  ]
  const lanes = road.width >= 13 ? Math.round(road.width / 3.4) : 0
  let run = 0
  for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i-1], b = road.points[i]
    const next = run + Math.hypot(b[0]-a[0], b[1]-a[1])
    const uv: Point[] | undefined = lanes ? [[0,run],[0,next],[lanes,next],[lanes,run]] : undefined
    batch.add([edge(i - 1, -1), edge(i, -1), edge(i, 1), edge(i - 1, 1)], quad, tint, true, uv)
    run = next
  }
}

function buildTile(scene: Scene, material: ShaderMaterial, tile: SkylineTile) {
  const batch = new SkylineBatch()
  const { minX, minZ, maxX, maxZ } = tile.bounds
  batch.add([
    [minX, groundLevel, minZ], [maxX, groundLevel, minZ],
    [maxX, groundLevel, maxZ], [minX, groundLevel, maxZ],
  ], quad, groundTint, true)
  for (const road of tile.roads) emitRoad(batch, road)
  for (const building of tile.buildings) emitBuilding(batch, building)
  return batch.mesh(scene, material, tile.id)
}

/** An independent backdrop. Its meshes participate in neither collisions nor gameplay. */
export async function loadSkyline(scene: Scene, radius: number, signal?: AbortSignal) {
  const read = async <T>(path: string) => {
    const response = await fetch(import.meta.env.BASE_URL + path, { signal })
    if (!response.ok) throw new Error(`Cannot load skyline data: ${response.status}`)
    return await response.json() as T
  }
  const manifest = await read<SkylineManifest>('world/metadata/skyline.json')
  if (manifest.schemaVersion !== 1 || !manifest.visualOnly) throw new Error('Unsupported skyline manifest')
  const tiles = await read<SkylineTile[]>(manifest.data)
  signal?.throwIfAborted()

  const material = new ShaderMaterial('distant-district', scene, { vertexSource, fragmentSource }, {
    attributes: ['position', 'color', 'uv'],
    uniforms: ['worldViewProjection', 'view', 'hazeColor', 'hazeFar', 'cameraXZ'],
  })
  material.onBindObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition
    if (eye) material.getEffect()?.setFloat2('cameraXZ',eye.x,eye.z)
  })
  material.setColor3('hazeColor', scene.fogColor)
  const meshes = new Map<string, Mesh>()
  let disposed = false
  function setRadius(distance: number) {
    if (disposed) return
    material.setFloat('hazeFar', Math.max(420, distance))
    for (const tile of tiles) {
      const enabled = distance > 0 && tileDistance(tile.bounds) <= distance
      const mesh = meshes.get(tile.id)
      if (mesh) mesh.setEnabled(enabled)
      else if (enabled) meshes.set(tile.id, buildTile(scene, material, tile))
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const mesh of meshes.values()) mesh.dispose()
    meshes.clear()
    material.dispose()
  }
  try {
    setRadius(radius)
  } catch (error) {
    dispose()
    throw error
  }
  return { setRadius, dispose }
}
