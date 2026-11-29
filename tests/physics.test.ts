import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { expect, it } from 'vitest'
import HavokPhysics from '@babylonjs/havok'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { PhysicsWorld, PHYSICS_STEP } from '../src/physics/PhysicsWorld'

it('drops a rigid body onto static ground in fixed steps and releases both', async () => {
  const engine = new NullEngine(), scene = new Scene(engine)
  const binary = await readFile(join(dirname(createRequire(import.meta.url).resolve('@babylonjs/havok')), 'HavokPhysics.wasm'))
  const world = await PhysicsWorld.create(scene, () => HavokPhysics({ wasmBinary: Uint8Array.from(binary).buffer }))
  try {
    world.box('floor', new Vector3(0, -0.5, 0), new Vector3(8, 1, 8))
    const cube = world.box('cube', new Vector3(0, 4, 0), Vector3.One(), 10)
    for (let i=0; i<15; i++) world.advance(PHYSICS_STEP)
    expect(cube.body.getLinearVelocity().y).toBeLessThan(-2)
    for (let i=0; i<120; i++) world.advance(PHYSICS_STEP)
    expect(cube.node.position.y).toBeCloseTo(0.5, 1)
    cube.dispose()
    expect(world.engine.getBodies()).toHaveLength(1)
    world.dispose()
    expect(scene.isPhysicsEnabled()).toBe(false)
  } finally { world.dispose(); scene.dispose(); engine.dispose() }
})
