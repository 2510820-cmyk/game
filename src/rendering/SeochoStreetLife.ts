import { IntersectionSignal } from './IntersectionSignal'
import {Color3} from '@babylonjs/core/Maths/math.color'
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial'
import {PhysicsMotionType} from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin'
import {Vector3} from '@babylonjs/core/Maths/math.vector'
import type {AssetPlacement} from '../assets/AssetRegistry'
import type {PhysicsWorld} from '../physics/PhysicsWorld'

type Tick=(dt:number, car:Vector3, walker:Vector3)=>void
// Chunk-local set pieces advance on the same pause-aware clock as the player.
export class SeochoStreetLife {
  private readonly actors=new Set<Tick>()
  constructor(private readonly physics?:PhysicsWorld){}
  update(dt:number, car:Vector3, walker:Vector3){
    if(this.physics)IntersectionSignal.for(this.physics.scene).advance(dt)
    for(const tick of this.actors)tick(dt,car,walker)
  }
  // Westbound Teheran-ro approach. The two cars occupy one mapped through lane.
  // They stop behind the east crossing and advance along the continuing west arm.
  private westboundQueue(physics:PhysicsWorld):AssetPlacement[] {
    const signal=IntersectionSignal.for(physics.scene)
    return [62,75].map((initial,index)=>{
      const dx=-.934,dz=-.357, x=initial, z=11.96+(initial-7.13)*.381+3.4
      return {asset:'boulevardSedan',position:[x,.018,z],yaw:Math.atan2(dx,dz),onReady:root=>{
        const yaw=Math.atan2(dx,dz)
        const obstacle=physics.box('vehicle-obstacle/traffic/east-'+index,root.position.add(new Vector3(0,.70,0)),new Vector3(1.84,1.38,4.58),0,yaw)
        obstacle.body.setMotionType(PhysicsMotionType.ANIMATED)
        const target=obstacle.node.position.clone(), rayStart=target.clone(), rayEnd=target.clone()
        let progress=0, speed=0, blocked=false
        const tick:Tick=(_dt,car,walker)=>{
          const ahead=(p:Vector3)=>{
            const a=p.x-root.position.x,b=p.z-root.position.z
            return a*dx+b*dz>0 && a*dx+b*dz<10 && Math.abs(a*dz-b*dx)<2.4
          }
          blocked=ahead(car)||ahead(walker)
        }
        this.actors.add(tick)
        const observer=physics.beforeStep.add(dt=>{
          const limit=(initial+82)/-dx, stop=(initial-45)/-dx
          let clearance=limit-progress
          if(progress<stop && !signal.green('east'))clearance=Math.min(clearance,stop-progress)
          rayStart.set(root.position.x+dx*2.4,.8,root.position.z+dz*2.4)
          rayEnd.set(rayStart.x+dx*13,.8,rayStart.z+dz*13)
          const hit=physics.engine.raycast(rayStart,rayEnd)
          if(hit.hasHit)clearance=Math.min(clearance,Math.max(0,hit.hitDistance-1.4))
          const desired=blocked?0:Math.min(6.2,Math.sqrt(4*clearance))
          speed+=Math.max(-4*dt,Math.min(1.7*dt,desired-speed))
          progress+=Math.min(Math.max(0,clearance),speed*dt)
          root.position.set(x+dx*progress,.018,z+dz*progress)
          target.set(root.position.x,.718,root.position.z)
          obstacle.body.setTargetTransform(target,obstacle.node.rotationQuaternion!)
        })
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);physics.beforeStep.remove(observer);obstacle.dispose()})
      }}
    })
  }
  placements(chunk:string):AssetPlacement[]{
    if(chunk==='0_0' && this.physics) return this.westboundQueue(this.physics)
    if(chunk!=='-1_-1' && chunk!=='-1_0')return []
    const routes=chunk==='-1_-1'
      ? [[-79,-52,1.17,.99],[-65,-46,.92,1.05]]
      : [[-85,1,1.32,.94],[-71,9,.98,1.02]]
    const people:AssetPlacement[]=routes.map(([x,z,speed,size],index)=>({
      asset:'commuter',position:[x,.15,z],scale:size,yaw:1.20,
      onReady:(root,entries)=>{
        const stride=entries.animationGroups.find(g=>g.name.endsWith('Walk_Brisk'))
        const idle=entries.animationGroups.find(g=>g.name.endsWith('Idle_Standing'))
        if(!stride||!idle)return
        for(const clip of entries.animationGroups)clip.stop()
        for(const clip of [stride,idle]){clip.start(true);clip.pause()}
        const owned=new Map<PBRMaterial,PBRMaterial>()
        for(const mesh of root.getChildMeshes()){
          const mat=mesh.material
          if(!(mat instanceof PBRMaterial)||!mat.name.includes('original top'))continue
          let variant=owned.get(mat)
          if(!variant){
            variant=mat.clone('commuter coat '+index)
            variant.albedoColor=Color3.FromHexString((chunk==='-1_0'?['#807064','#3c5469']:['#86614f','#526260'])[index]).toLinearSpace()
            owned.set(mat,variant)
          }
          mesh.material=variant
        }
        let time=index*8, poseTime=0
        const tick:Tick=(dt,car,walker)=>{
          if(Vector3.DistanceSquared(root.position,walker)>110**2 && Vector3.DistanceSquared(root.position,car)>110**2)return
          const leg=12/speed, period=2*(leg+3)
          time=(time+dt)%period
          const reverse=time>=leg+3, local=time%(leg+3)
          const distance=(reverse?leg-Math.min(leg,local):Math.min(leg,local))*speed
          root.position.set(x+distance*.933,.15,z+distance*.36)
          root.rotation.y=1.203+(reverse?Math.PI:0)+Math.PI*Math.max(0,Math.min(1,(local-leg-2)/1))
          const walking=local<leg
          stride.weight=Number(walking);idle.weight=Number(!walking)
          poseTime+=dt
          const range = Math.min(Vector3.DistanceSquared(root.position,walker),Vector3.DistanceSquared(root.position,car))
          if(poseTime<(range>55**2 ? 1/8 : 1/24))return
          poseTime=0
          const clip=walking?stride:idle
          const fps=clip.targetedAnimations[0].animation.framePerSecond
          clip.goToFrame(clip.from+(local*fps*(walking?speed/1.6:1))%(clip.to-clip.from),true)
        }
        this.actors.add(tick);tick(0,root.position,root.position)
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);for(const m of owned.values())m.dispose()})
      }
    }))
    if(chunk==='-1_-1' && this.physics){
      const physics=this.physics
      people.push({asset:'boulevardSedan',position:[-92,.018,-44.5],yaw:1.202,onReady:root=>{
        const box=physics.box('seocho/approach-sedan',root.position.add(new Vector3(0,.73,0)),new Vector3(1.82,1.40,4.58),0,1.202)
        box.body.setMotionType(PhysicsMotionType.ANIMATED)
        const target=box.node.position.clone()
        let travelled=0
        // Havok target velocity lasts until the next physics step. Submit a
        // target on each step, including the stationary target when yielding.
        let yielding = true
        const tick:Tick=(_dt,car,walker)=>{
          yielding = Vector3.DistanceSquared(car,root.position)<8**2 || Vector3.DistanceSquared(walker,root.position)<5**2
        }
        const observer = physics.beforeStep.add(step=>{
          const remaining=43-travelled
          if (!yielding) travelled+=Math.min(remaining,step*Math.min(4.1,Math.sqrt(2.4*remaining)))
          root.position.set(-92+travelled*.933,.018,-44.5+travelled*.36)
          target.set(root.position.x,.748,root.position.z)
          box.body.setTargetTransform(target,box.node.rotationQuaternion!)
        })
        this.actors.add(tick)
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);physics.beforeStep.remove(observer);box.dispose()})
      }})
    }
    return people
  }
}
