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
