import { expect, it } from 'vitest'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { VehicleCamera } from '../src/camera/VehicleCamera'
import { angleDelta } from '../src/player/PlayerMovement'

it('follows chassis yaw through both turns, a U turn and reverse; orbit retains a world bearing', () => {
  const engine = new NullEngine(), scene = new Scene(engine), cam = new FreeCamera('camera',Vector3.Zero(),scene)
  const controller = new VehicleCamera(), origin = Vector3.Zero()
  const frame = (yaw: number, speed=0, dx=0) => controller.update(cam,origin,Quaternion.RotationYawPitchRoll(yaw,0,0),speed,1/60,dx)
  try {
    frame(0)
    for (const yaw of [.8,-.8,3.06,-3.06]) {
      for(let i=0;i<65;i++) frame(yaw,8)
      expect(Math.abs(angleDelta(yaw,controller.yaw))).toBeLessThan(.01)
    }
    for(let i=0;i<60;i++) frame(-3.06,-5)
    expect(Math.abs(angleDelta(-3.06,controller.yaw))).toBeLessThan(.01)
    controller.cycle()
    const start=controller.yaw
    for(let i=0;i<100;i++) frame(i/30, i<50?0:4,12)
    expect(controller.yaw-start).toBeGreaterThan(Math.PI*2)
    const orbit=controller.yaw
    frame(2,7); frame(-2,-5)
    expect(controller.yaw).toBe(orbit)
    controller.reset(); frame(0)
    expect(controller.mode).toBe('chase')
  } finally { scene.dispose(); engine.dispose() }
})

it('retracts before an obstructing wall and recovers clearance gradually', () => {
  const engine=new NullEngine(), scene=new Scene(engine), cam=new FreeCamera('camera',Vector3.Zero(),scene)
  try {
    const rig=new VehicleCamera()
    const frame=()=>rig.update(cam,Vector3.Zero(),Quaternion.Identity(),0,1/60)
    frame()
    const wall=CreateBox('wall',{width:20,height:6,depth:.4},scene)
    wall.material=new StandardMaterial('stone',scene); wall.position.z=-3; wall.checkCollisions=true; wall.computeWorldMatrix(true)
    frame(); expect(cam.position.z).toBeGreaterThan(-2.8)
    wall.dispose(); frame(); expect(cam.position.z).toBeGreaterThan(-4)
    for(let i=0;i<100;i++) frame()
    expect(cam.position.z).toBeLessThan(-6)
  } finally {scene.dispose(); engine.dispose()}
})
