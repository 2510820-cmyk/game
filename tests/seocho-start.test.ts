import { readFile } from 'node:fs/promises'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import HavokPhysics from '@babylonjs/havok'
import { expect, it } from 'vitest'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { VehicleObstacles } from '../src/physics/VehicleObstacles'
import { SedanPhysics } from '../src/vehicles/SedanPhysics'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { InstantiatedEntries } from '@babylonjs/core/assetContainer'
import { SeochoStreetLife } from '../src/rendering/SeochoStreetLife'
import { touringSedan } from '../src/vehicles/VehicleDefinition'

it('keeps the west approach start parked and lets the driver accelerate along the actual street', async () => {
  const engine = new NullEngine(), scene = new Scene(engine)
  const bytes = await readFile(new URL('./HavokPhysics.wasm', import.meta.resolve('@babylonjs/havok')))
  const physics = await PhysicsWorld.create(scene, () => HavokPhysics({wasmBinary: Uint8Array.from(bytes).buffer}))
  const obstacles = new VehicleObstacles(physics, {minX:-128, maxX:128, minZ:-128, maxZ:128})
  physics.box('district-road-foundation', new Vector3(0,-.51,0), new Vector3(256,1,256))
  const spawn = new Vector3(-100,.018,-45.8)
  const car = new SedanPhysics(physics, spawn, Math.atan2(.933,.36), touringSedan.physics)
  try {
    for (const id of ['-1_-1','-1_0','0_-1','0_0']) {
      const data = JSON.parse(await readFile(new URL('../public/world/chunks/'+id+'.json',import.meta.url),'utf8'))
      obstacles.retainChunk(data)
    }
    const life = new SeochoStreetLife(physics)
    const traffic = life.placements('-1_-1').find(p => p.asset === 'boulevardSedan')!
    const actor = new TransformNode('west approach traffic', scene)
    actor.position.set(...traffic.position)
    traffic.onReady!(actor, new InstantiatedEntries())
    const walk = new Vector3(-43,0,-34)
    const frame = () => {
      physics.advance(.1,car.beforeStep,car.afterStep)
      life.update(.1,car.root.position,walk)
    }
    for(let i=0;i<40;i++) frame()
    expect(Math.hypot(spawn.x-car.root.position.x,spawn.z-car.root.position.z)).toBeLessThan(.25)
    car.setControls({throttle:1,steering:0,brake:false})
    for(let i=0;i<15;i++) frame()
    expect(car.speed).toBeGreaterThan(3)
    expect(car.groundedWheels).toBe(4)
    actor.dispose()
  } finally {
    car.dispose(); obstacles.dispose(); physics.dispose(); scene.dispose(); engine.dispose()
  }
})
