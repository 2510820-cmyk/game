import { readFile } from 'node:fs/promises'
import HavokPhysics from '@babylonjs/havok'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Animation } from '@babylonjs/core/Animations/animation'
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup'
import { InstantiatedEntries } from '@babylonjs/core/assetContainer'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Scene } from '@babylonjs/core/scene'
import { expect,it } from 'vitest'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { SeochoStreetLife } from '../src/rendering/SeochoStreetLife'

it('moves residents through shops and the signal crossing while traffic turns and a bus dwells',async()=>{
  const engine=new NullEngine(), scene=new Scene(engine)
  const wasm=await readFile(new URL('./HavokPhysics.wasm',import.meta.resolve('@babylonjs/havok')))
  const physics=await PhysicsWorld.create(scene,()=>HavokPhysics({wasmBinary:Uint8Array.from(wasm).buffer}))
  const life=new SeochoStreetLife(physics,42019)
  const roots:TransformNode[]=[]
  let stopBus: TransformNode | undefined
  const observer=new Vector3(-125,0,96)
  try {
    for(const id of ['-1_-1','-1_0','0_0','0_-1']){
      for(const placement of life.placements(id)){
        const root=new TransformNode(placement.asset,scene),entries=new InstantiatedEntries()
        root.position.set(...placement.position);roots.push(root)
        if(id==='-1_-1' && root.name==='citybus' && !stopBus)stopBus=root
        if(placement.outfit!==undefined){
          for(const name of ['Walk_Brisk','Idle_Standing']){
            const group=new AnimationGroup(name,scene)
            const clip=new Animation(name,'weight',20,Animation.ANIMATIONTYPE_FLOAT)
            clip.setKeys([{frame:0,value:0},{frame:20,value:1}])
            group.addTargetedAnimation(clip,{weight:0})
            entries.animationGroups.push(group)
          }
        }
        placement.onReady?.(root,entries)
      }
    }
    expect(stopBus).toBeDefined()
    const busTrack: Vector3[]=[]
    for(let frame=0;frame<60*340;frame++){
      life.update(1/60,observer,observer)
      physics.advance(1/60)
      if(frame%60===0 && frame<=60*16)busTrack.push(stopBus!.position.clone())
    }
    // Survey actual world positions at the mapped stop.
    expect(Math.hypot(busTrack[6].x+70.05,busTrack[6].z+42.67)).toBeLessThan(2)
    expect(Vector3.Distance(busTrack[6],busTrack[9])).toBeLessThan(.1)
    expect(Vector3.Distance(busTrack[9],busTrack[16])).toBeGreaterThan(15)
    const events=life.survey().events
    expect(events.arrivals).toBeGreaterThan(30)
    expect(events.crossings).toBeGreaterThan(0)
    expect(events.leftTurns).toBeGreaterThan(0)
    expect(events.rightTurns).toBeGreaterThan(0)
    expect(events.busStops).toBe(1)
  }finally{
    for(const root of roots)root.dispose()
    expect(life.survey().traffic).toHaveLength(0)
    expect(life.survey().pedestrians).toHaveLength(0)
    physics.dispose();scene.dispose();engine.dispose()
  }
},30000)
