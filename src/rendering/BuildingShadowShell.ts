// The mobile shadow map resolves the roof line and the wall envelope.
// Window reveals and shop interiors remain in the colour pass.
import {Mesh} from '@babylonjs/core/Meshes/mesh'
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData'
import type {Scene} from '@babylonjs/core/scene'
import type {ChunkData} from '../world/types'
import {capTriangles,cleanFootprint} from './BuildingGeometry'

export function buildingShadowShell(scene:Scene, chunk:ChunkData) {
  const positions:number[]=[], indices:number[]=[]
  for(const building of chunk.buildings) {
    const ring=cleanFootprint(building.footprint)
    if(ring.length<3)continue
    const base=positions.length/3, top=base+ring.length
    for(const y of [0,Math.max(2.7,building.height)])
      for(const [x,z] of ring)positions.push(x,y,z)
    for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length
      indices.push(base+i,base+j,top+j,base+i,top+j,top+i)
    }
    for(const i of capTriangles(ring))indices.push(top+i)
  }
  const mesh=new Mesh('shadow-envelope/'+chunk.id,scene)
  const vertices=new VertexData()
  vertices.positions=positions; vertices.indices=indices; vertices.normals=[]
  VertexData.ComputeNormals(positions,indices,vertices.normals)
  vertices.applyToMesh(mesh)
  mesh.layerMask=0
  mesh.isPickable=false
  mesh.freezeWorldMatrix()
  return mesh
}
