import { readFile } from 'node:fs/promises'
import HavokPhysics from '@babylonjs/havok'
import { InstantiatedEntries } from '@babylonjs/core/assetContainer'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Scene } from '@babylonjs/core/scene'
import { expect, it } from 'vitest'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { SeochoStreetLife } from '../src/rendering/SeochoStreetLife'

it('holds the northbound lead sedan at red until the signal admits it', async () => {
  const engine = new NullEngine(), scene = new Scene(engine)
  const binary = await readFile(new URL('./HavokPhysics.wasm', import.meta.resolve('@babylonjs/havok')))
  const world = await PhysicsWorld.create(scene, () => HavokPhysics({ wasmBinary: Uint8Array.from(binary).buffer }))
  const life = new SeochoStreetLife(world)
  const [placement] = life.placements('0_-1')
  const sedan = new TransformNode('northbound lead',scene)
  sedan.position.set(...placement.position)
  const start = sedan.position.clone()
  const observer = new Vector3(-100, 0, -100)
  const advance = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      life.update(1/60, observer, observer)
      world.advance(1/60)
    }
  }
  try {
    placement.onReady!(sedan, new InstantiatedEntries())
    advance(14)
    expect(Vector3.Distance(sedan.position,start)).toBeCloseTo(21,1)
    const stopped = sedan.position.clone()
    advance(6)
    expect(Vector3.Distance(stopped,sedan.position)).toBeLessThan(.01)
    advance(5)
    expect(Vector3.Distance(stopped,sedan.position)).toBeGreaterThan(5)
  } finally {
    sedan.dispose()
    world.dispose()
    scene.dispose()
    engine.dispose()
  }
})

it.each([false,true])('merges behind a clearing obstruction only with an open adjacent lane (occupied=%s)', async occupied => {
  const engine=new NullEngine(), scene=new Scene(engine)
  const binary=await readFile(new URL('./HavokPhysics.wasm',import.meta.resolve('@babylonjs/havok')))
  const physics=await PhysicsWorld.create(scene,()=>HavokPhysics({wasmBinary:Uint8Array.from(binary).buffer}))
  const life=new SeochoStreetLife(physics,42019)
  const placement=life.placements('0_0')[1]
  const car=new TransformNode('following car',scene)
  car.position.set(...placement.position)
  const origin=car.position.clone(), forward=new Vector3(-.934,0,-.357)
  const adjacent=new Vector3(.357,0,-.934)
  const distant=new Vector3(-120,0,120)
  const obstacle=physics.box('lead vehicle',origin.add(forward.scale(12)).add(new Vector3(0,.8,0)),new Vector3(1.8,1.6,4.4),0,placement.yaw)
  try {
    placement.onReady!(car,new InstantiatedEntries())
    for(let i=0;i<420;i++){
      if(i===50)obstacle.dispose()
      life.update(1/60,occupied?car.position.add(adjacent.scale(3.25)):distant,distant)
      physics.advance(1/60)
    }
    expect(Vector3.Dot(car.position.subtract(origin),adjacent)).toBeCloseTo(occupied?0:3.25,1)
  } finally {car.dispose();physics.dispose();scene.dispose();engine.dispose()}
})
