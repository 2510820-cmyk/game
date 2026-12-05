import { graphicsFor, mobileGraphics } from './GraphicsQuality'
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import type { Material } from '@babylonjs/core/Materials/material'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreatePlaneVertexData } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'

type Tint = [number, number, number]
export type TextureRegion = [number, number, number, number]

const box = CreateBoxVertexData({ size: 1 })
const cylinder = CreateCylinderVertexData({ height: 1, diameter: 1, tessellation: 10 })
const taper = CreateCylinderVertexData({
  height: 1, diameterTop: .59, diameterBottom: 1, tessellation: 9,
})
const plate = CreatePlaneVertexData({ size: 1 })
const identity = Quaternion.Identity()

interface Geometry {
  positions: number[]
  normals: number[]
  indices: number[]
  uvs: number[]
  colors: number[]
}

export class StreetPropBatch {
  private readonly buckets = new Map<Material, Geometry>()

  addBox(material: Material, center: Vector3, size: Vector3, yaw = 0, tint?: Tint) {
    this.add(box, material, center, size, Quaternion.RotationYawPitchRoll(yaw, 0, 0), tint)
  }

  addPipe(material: Material, a: Vector3, b: Vector3, width: number, tapered = false, tint?: Tint) {
    const direction = b.subtract(a)
    const length = direction.length()
    if (length < .001) return
    direction.scaleInPlace(1 / length)
    const rotation = new Quaternion()
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, direction, rotation)
    this.add(tapered ? taper : cylinder, material, a.add(b).scaleInPlace(.5),
      new Vector3(width, length, width), rotation, tint)
  }

  addPlate(
    material: Material,
    center: Vector3,
    width: number,
    height: number,
    yaw: number,
    pitch = 0,
    roll = 0,
    tint?: Tint,
    region?: TextureRegion,
  ) {
    this.add(plate, material, center, new Vector3(width, height, 1),
      Quaternion.RotationYawPitchRoll(yaw, pitch, roll), tint, region)
  }

  addQuad(material: Material, points: [Vector3, Vector3, Vector3, Vector3]) {
    const face = new VertexData()
    face.positions = points.flatMap(({ x, y, z }) => [x, y, z])
    face.indices = [0, 1, 2, 0, 2, 3]
    face.uvs = [0, 0, 1, 0, 1, 1, 0, 1]
    face.normals = []
    VertexData.ComputeNormals(face.positions, face.indices, face.normals)
    this.add(face, material, Vector3.ZeroReadOnly, Vector3.One())
  }

  finish(scene: Scene, parent: TransformNode, shadows?: ShadowGenerator, ...collisionMaterials: Material[]) {
    // The colour pass needs a draw per finish. Opaque street furniture can
    // share the same depth-only geometry in both tablet shadow cascades.
    const tier = graphicsFor(scene).tier
    const batchDepth = !!shadows && (mobileGraphics(tier) || tier === 'balanced')
    const depthPositions: number[] = [], depthNormals: number[] = [], depthIndices: number[] = []
    for (const [material, bucket] of this.buckets) {
      const mesh = new Mesh(`${parent.name}/${material.name}`, scene, parent)
      const data = new VertexData()
      data.positions = bucket.positions
      data.normals = bucket.normals
      data.indices = bucket.indices
      data.uvs = bucket.uvs
      data.colors = bucket.colors
      data.applyToMesh(mesh)
      mesh.material = material
      mesh.receiveShadows = true
      mesh.isPickable = false
      mesh.checkCollisions = collisionMaterials.includes(material)
      // Sub-centimetre gratings, sign glyphs and lamp lenses cannot resolve
      // into a tablet cascade. Keep their colour geometry and receiving shadows.
      const fineHardware = /tactile|bolt|lens|diffuser|number|sticker|grille|letter|wayfinding/.test(material.name)
      if (material.alpha < 1 || !shadows) continue
      if (!batchDepth || material.needAlphaTestingForMesh(mesh)) shadows.addShadowCaster(mesh, false)
      else if (!fineHardware) {
        const offset = depthPositions.length / 3
        for (const n of bucket.positions) depthPositions.push(n)
        for (const n of bucket.normals) depthNormals.push(n)
        for (const i of bucket.indices) depthIndices.push(offset+i)
      }
    }
    if (depthIndices.length) {
      const depth = new Mesh(parent.name + '/furniture-depth',scene,parent)
      const vertices = new VertexData()
      vertices.positions = depthPositions
      vertices.normals = depthNormals
      vertices.indices = depthIndices
      vertices.applyToMesh(depth)
      depth.layerMask = 0
      depth.isPickable = false
      depth.freezeWorldMatrix()
      shadows!.addShadowCaster(depth,false)
    }
    this.buckets.clear()
  }

  private add(
    shape: VertexData,
    material: Material,
    center: Vector3,
    size: Vector3,
    rotation = identity,
    tint: Tint = [1, 1, 1],
    region: TextureRegion = [0, 0, 1, 1],
  ) {
    const { positions, normals, uvs, indices } = shape
    if (!positions || !normals || !uvs || !indices) return
    let bucket = this.buckets.get(material)
    if (!bucket) {
      bucket = { positions: [], normals: [], indices: [], uvs: [], colors: [] }
      this.buckets.set(material, bucket)
    }
    const offset = bucket.positions.length / 3
    const transform = Matrix.Compose(size, rotation, center)
    const rotate = Matrix.FromQuaternionToRef(rotation, new Matrix())
    const vertex = new Vector3()
    const normal = new Vector3()
    for (let i = 0; i < positions.length; i += 3) {
      vertex.set(positions[i], positions[i + 1], positions[i + 2])
      Vector3.TransformCoordinatesToRef(vertex, transform, vertex)
      bucket.positions.push(vertex.x, vertex.y, vertex.z)
      normal.set(normals[i] / size.x, normals[i + 1] / size.y, normals[i + 2] / size.z)
      Vector3.TransformNormalToRef(normal, rotate, normal)
      normal.normalize()
      bucket.normals.push(normal.x, normal.y, normal.z)
      bucket.colors.push(tint[0], tint[1], tint[2], 1)
    }
    for (let i = 0; i < uvs.length; i += 2) {
      bucket.uvs.push(region[0] + uvs[i] * region[2], region[1] + uvs[i + 1] * region[3])
    }
    for (const index of indices) bucket.indices.push(index + offset)
  }
}
