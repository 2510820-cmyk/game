import {cityRandom,citySeed,fleet,lanePose} from './CityPopulation'
import {Quaternion} from '@babylonjs/core/Maths/math.vector'
import { IntersectionSignal } from './IntersectionSignal'
import {Color3} from '@babylonjs/core/Maths/math.color'
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial'
import {PhysicsMotionType} from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin'
import {PhysicsRaycastResult} from '@babylonjs/core/Physics/physicsRaycastResult'
import {Vector3} from '@babylonjs/core/Maths/math.vector'
import type {AssetPlacement} from '../assets/AssetRegistry'
import type {PhysicsWorld} from '../physics/PhysicsWorld'

type Tick=(dt:number, car:Vector3, walker:Vector3)=>void
// Chunk-local set pieces advance on the same pause-aware clock as the player.
export class SeochoStreetLife {
  private readonly actors=new Set<Tick>()
  private readonly crossingWalkers = new Set<Vector3>()
  private readonly queuePositions = new Set<Vector3>()
  readonly seed: number
  constructor(private readonly physics?:PhysicsWorld, seed = citySeed(globalThis.location?.search)){
    this.seed = seed
  }
  update(dt:number, car:Vector3, walker:Vector3){
    if(this.physics)IntersectionSignal.for(this.physics.scene).advance(dt)
    for(const tick of this.actors)tick(dt,car,walker)
  }
  // Through lanes follow the mapped westbound and northbound carriageways.
  private approachQueue(physics:PhysicsWorld, axis:'east'|'north', southbound=false):AssetPlacement[] {
    const signal=IntersectionSignal.for(physics.scene)
    const vertical = axis === 'north'
    const dx = southbound ? .351 : vertical ? -.36 : -.934
    const dz = southbound ? -.936 : vertical ? .933 : -.357
    // Northern arm of Gangnam-daero follows the five-lane OSM segment
    // (-57.37,128) → (-11.27,4.92); the inbound stop bar is above the crossing.
    const startX = southbound ? -39.1 : vertical ? 33.8 : 62
    const startZ = southbound ? 79.2 : vertical ? -64 : 36.26
    // Adjacent through lane is staggered behind the lead at the same signal.
    const laneSlots = southbound ? [[0,0],[9,3.25]] : [[0,0],[13,0],[6,3.25]]
    const random = cityRandom(this.seed, axis + southbound)
    const permutation = (this.seed % 8 + (southbound ? 6 : vertical ? 3 : 0)) % 8
    return laneSlots.map(([baseSpacing,lateral],index)=>{
      const model = fleet[(permutation + index) % fleet.length]
      const spacing = baseSpacing + (index === 0 ? 0 : 1 + random()*4)
      const cruise = 5.8 + random()*2.3
      const turns = index === laneSlots.length-1 && model.id !== 'citybus' && random() < .72
      const bend = turns ? Math.hypot(startX,startZ) - 22 + spacing : Infinity
      const radius = 14
      const pose = {along:0,side:0,angle:0}
      const x = startX - spacing*dx - lateral*dz
      const z = startZ - spacing*dz + lateral*dx
      return {asset:model.id,position:[x,.018,z],yaw:Math.atan2(dx,dz),onReady:root=>{
        const yaw=Math.atan2(dx,dz)
        const orientation = Quaternion.RotationYawPitchRoll(yaw,0,0)
        let forwardX=dx, forwardZ=dz
        const obstacle=physics.box('vehicle-obstacle/traffic/'+axis+(southbound?'-south-':'-')+index,root.position.add(new Vector3(0,model.height/2,0)),new Vector3(model.width,model.height,model.length),0,yaw)
        obstacle.body.setMotionType(PhysicsMotionType.ANIMATED)
        const target=obstacle.node.position.clone(), rayStart=target.clone(), rayEnd=target.clone()
        const hit = new PhysicsRaycastResult()
        this.queuePositions.add(root.position)
        let progress=0, speed=0, blocked=false
        // Keep the animated Havok body on the fixed step. Only the forward
        // obstacle query is staggered; cached range is consumed as the car moves.
        let senseIn = 0, sensedAt = 0, sensedClearance = 0
        const senseInterval = (5 + index) / 60
        const tick:Tick=(_dt,car,walker)=>{
          const ahead=(p:Vector3)=>{
            const a=p.x-root.position.x,b=p.z-root.position.z
            return a*forwardX+b*forwardZ>0 && a*forwardX+b*forwardZ<model.length/2+8 && Math.abs(a*forwardZ-b*forwardX)<2.4
          }
          blocked=ahead(car)||ahead(walker)
          for (const person of this.crossingWalkers) if (ahead(person)) blocked=true
        }
        this.actors.add(tick)
        const observer=physics.beforeStep.add(dt=>{
          const limit=(southbound ? 191 : vertical ? 184 : 178) + spacing
          const stop=(southbound ? 35 : vertical ? 21 : 18.2) + spacing
          let clearance=limit-progress
          if(progress<=stop && !signal.green(axis))clearance=Math.min(clearance,stop-progress)
          senseIn -= dt
          if (senseIn <= 0) {
            senseIn = senseInterval
            sensedAt = progress
            rayStart.set(root.position.x+forwardX*(model.length/2+.12),.8,root.position.z+forwardZ*(model.length/2+.12))
            rayEnd.set(rayStart.x+forwardX*13,.8,rayStart.z+forwardZ*13)
            physics.engine.raycastToRef(rayStart,rayEnd,hit)
            sensedClearance = hit.hasHit ? Math.max(0, hit.hitDistance - 1.4) : 13
          }
          clearance = Math.min(clearance, Math.max(0, sensedClearance - (progress - sensedAt)))
          const desired=blocked?0:Math.min(cruise,Math.sqrt(4*Math.max(0,clearance)))
          speed+=Math.max(-4*dt,Math.min(1.7*dt,desired-speed))
          progress+=Math.min(Math.max(0,clearance),speed*dt)
          lanePose(progress,bend,radius,pose)
          forwardX = dx*Math.cos(pose.angle) + dz*Math.sin(pose.angle)
          forwardZ = dz*Math.cos(pose.angle) - dx*Math.sin(pose.angle)
          root.position.set(x+dx*pose.along+dz*pose.side,.018,z+dz*pose.along-dx*pose.side)
          root.rotation.y = yaw + pose.angle
          Quaternion.RotationYawPitchRollToRef(root.rotation.y,0,0,orientation)
          target.set(root.position.x,.018+model.height/2,root.position.z)
          obstacle.body.setTargetTransform(target,orientation)
        })
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);this.queuePositions.delete(root.position);physics.beforeStep.remove(observer);obstacle.dispose()})
      }}
    })
  }
  placements(chunk:string):AssetPlacement[]{
    if(chunk==='0_0' && this.physics) return this.approachQueue(this.physics,'east')
    if(chunk==='0_-1' && this.physics) return this.approachQueue(this.physics,'north')
    if(chunk!=='-1_-1' && chunk!=='-1_0')return []
    const routes=chunk==='-1_-1'
      ? [[-79,-52,1.17,.99],[-65,-46,.92,1.05]]
      : [[-85,1,1.32,.94],[-71,9,.98,1.02]]
    const style = cityRandom(this.seed,chunk+'/wardrobe')
    const people:AssetPlacement[]=routes.map(([x,z,speed,size],index)=>{
      const appearance = Math.floor(style()*36)
      const tint = Math.floor(appearance/12)
      return {asset:(['commuter','maya','harper'] as const)[appearance%3],
        outfit:Math.floor(appearance/3)%4,
        position:[x,.15,z], scale:size*(.95+style()*.1),yaw:1.20,
      onReady:(root,entries)=>{
        const stride=entries.animationGroups.find(g=>g.name.endsWith('Walk_Brisk'))
        const idle=entries.animationGroups.find(g=>g.name.endsWith('Idle_Standing'))
        if(!stride||!idle)return
        for(const clip of entries.animationGroups)clip.stop()
        for(const clip of [stride,idle]){clip.start(true);clip.pause()}
        const owned=new Map<PBRMaterial,PBRMaterial>()
        for(const mesh of root.getChildMeshes()){
          const mat=mesh.material
          if(!(mat instanceof PBRMaterial)||!/original top|plum satin|business fabric/.test(mat.name))continue
          let variant=owned.get(mat)
          if(!variant){
            variant=mat.clone('commuter coat '+index)
            variant.albedoColor=Color3.FromHexString(['#aa8e81','#899fa7','#94917c'][tint]).toLinearSpace()
            owned.set(mat,variant)
          }
          mesh.material=variant
        }
        const crossing = index === 0 && this.physics ? IntersectionSignal.for(this.physics.scene) : undefined
        const half = 21.3, crossSpeed = 1.55
        let side = chunk === '-1_0' ? 1 : -1
        const sideOfStripe = side * .65
        let distanceAcross = 0, crossingNow = false
        const placeAtCrossing = () => {
          const offset = side * (half - distanceAcross)
          root.position.set(-41 - offset * .357 + sideOfStripe * .934, crossingNow ? .035 : .15, -13.8 + offset * .934 + sideOfStripe * .357)
          root.rotation.y = Math.atan2(side * .357, -side * .934)
        }
        if (crossing) placeAtCrossing()
        let time=index*8, poseTime=0
        const tick:Tick=(dt,car,walker)=>{
          if(!crossing && Vector3.DistanceSquared(root.position,walker)>110**2 && Vector3.DistanceSquared(root.position,car)>110**2)return
          let walking: boolean, local: number
          if (crossing) {
            if (!crossingNow && crossing.mayStartWestCrossing(2*half/crossSpeed)) {
              const approaching = (p: Vector3) => {
                const x = p.x + 41, z = p.z + 13.8
                return Math.abs(x * .934 + z * .357) < 10 && Math.abs(-x * .357 + z * .934) < 17
              }
              let clear = !approaching(car)
              for (const p of this.queuePositions) if (approaching(p)) clear=false
              if (clear) {
                crossingNow=true
                this.crossingWalkers.add(root.position)
              }
            }
            if (crossingNow) {
              distanceAcross += dt*crossSpeed
              if (distanceAcross >= 2*half) {
                side *= -1; distanceAcross = 0; crossingNow = false
                this.crossingWalkers.delete(root.position)
              }
              placeAtCrossing()
            }
            time += dt; walking = crossingNow; local = time
          } else {
            const leg=12/speed, period=2*(leg+3)
            time=(time+dt)%period
            const reverse=time>=leg+3; local=time%(leg+3)
            const distance=(reverse?leg-Math.min(leg,local):Math.min(leg,local))*speed
            root.position.set(x+distance*.933,.15,z+distance*.36)
            root.rotation.y=1.203+(reverse?Math.PI:0)+Math.PI*Math.max(0,Math.min(1,(local-leg-2)/1))
            walking=local<leg
          }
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
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);this.crossingWalkers.delete(root.position);for(const m of owned.values())m.dispose()})
      }
    }})
    if(chunk==='-1_0' && this.physics) people.push(...this.approachQueue(this.physics,'north',true))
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
