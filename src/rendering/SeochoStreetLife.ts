import { graphicsFor } from './GraphicsQuality'
import {westPavement,nextPavementLink} from './SidewalkJourneys'
import {cityRandom,citySeed,fleet,lanePose,laneBend} from './CityPopulation'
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
  private readonly inJunction = new Map<Vector3,{axis:'east'|'north';left:boolean}>()
  private readonly pedestrians = new Set<Vector3>()
  period = 'afternoon'
  private readonly journeyStats = {leftTurns:0,rightTurns:0,crossings:0,busStops:0,arrivals:0,respawns:0}
  readonly seed: number
  constructor(private readonly physics?:PhysicsWorld, seed = citySeed(globalThis.location?.search)){
    this.seed = seed
  }
  survey(){
    const points=(set:Set<Vector3>)=>Array.from(set,p=>[p.x,p.z])
    return {seed:this.seed,events:{...this.journeyStats},traffic:points(this.queuePositions),pedestrians:points(this.pedestrians),
      crossing:points(this.crossingWalkers),admitted:this.inJunction.size}
  }
  update(dt:number, car:Vector3, walker:Vector3){
    if(this.physics)IntersectionSignal.for(this.physics.scene).advance(dt)
    for(const tick of this.actors)tick(dt,car,walker)
  }
  // Through lanes follow the mapped westbound and northbound carriageways.
  private approachQueue(physics:PhysicsWorld, axis:'east'|'north', southbound=false, west=false):AssetPlacement[] {
    const signal=IntersectionSignal.for(physics.scene)
    const vertical = axis === 'north'
    const dx = west ? .934 : southbound ? .351 : vertical ? -.36 : -.934
    const dz = west ? .357 : southbound ? -.936 : vertical ? .933 : -.357
    // Northern arm of Gangnam-daero follows the five-lane OSM segment
    // (-57.37,128) → (-11.27,4.92); the inbound stop bar is above the crossing.
    const startX = west ? -92 : southbound ? -39.1 : vertical ? 33.8 : 62
    const startZ = west ? -44.5 : southbound ? 79.2 : vertical ? -64 : 36.26
    // Adjacent through lane is staggered behind the lead at the same signal.
    const laneSlots = west ? [[0,0],[15,-4.8],[-11,-4.8],[-38,3.25],[-22,3.25]] : southbound ? [[0,0],[9,3.25]] : [[0,0],[13,0],[6,3.25]]
    if(this.period==='morning' || this.period==='sunset')laneSlots.push([41,-3.25])
    const random = cityRandom(this.seed, axis + southbound + west)
    const permutation = (this.seed % 8 + (southbound ? 6 : vertical ? 3 : 0)) % 8
    return laneSlots.map(([baseSpacing,lateral],index)=>{
      const model = west && index===2 ? fleet[7] : fleet[west && index===0 ? 0 : (permutation + index) % fleet.length]
      const spacing = baseSpacing + (index === 0 ? 0 : 1 + random()*4)
      const cruise = 5.8 + random()*2.3
      const pose = {along:0,side:0,angle:0}
      const laneOffset = lateral + (random()-.5)*.44
      const x = startX - spacing*dx - laneOffset*dz
      const z = startZ - spacing*dz + laneOffset*dx
      const turnDirection:1|-1 = lateral>0 ? -1 : 1
      const radius = turnDirection===1 ? 15 : 24
      const chooseBend=()=> {
        const eligible = index===0 || lateral>0
        if (!eligible || model.id==='citybus' || random()>.66) return Infinity
        return laneBend(x,z,dx,dz,turnDirection,radius,turnDirection===1?11.5:5.2)
      }
      let bend=chooseBend()
      return {asset:model.id,position:[x,.018,z],yaw:Math.atan2(dx,dz),onReady:root=>{
        const yaw=Math.atan2(dx,dz)
        const orientation = Quaternion.RotationYawPitchRoll(yaw,0,0)
        let forwardX=dx, forwardZ=dz
        const spawnBody=()=>physics.box('vehicle-obstacle/traffic/'+axis+(southbound?'-south-':'-')+index,root.position.add(new Vector3(0,model.height/2,0)),new Vector3(model.width,model.height,model.length),0,yaw)
        let obstacle=spawnBody()
        obstacle.body.setMotionType(PhysicsMotionType.ANIMATED)
        const target=obstacle.node.position.clone(), rayStart=target.clone(), rayEnd=target.clone()
        const hit = new PhysicsRaycastResult()
        this.queuePositions.add(root.position)
        let progress=0, speed=0, blocked=false, actorClearance=Infinity
        let mergeStart=Infinity, mergeOffset=0
        const mergeLength=17
        const alternate = west ? -4.8 : 3.25
        // Keep the animated Havok body on the fixed step. Only the forward
        // obstacle query is staggered; cached range is consumed as the car moves.
        let senseIn = 0, sensedAt = 0, sensedClearance = 0
        const senseInterval = (5 + index) / 60
        let outsideDelay=0
        const entrance = new Vector3(x,.75,z)
        const limit=(west ? 212 : southbound ? 191 : vertical ? 184 : 178) + spacing
        const outsideView=(p:Vector3)=>physics.scene.frustumPlanes?.some(plane=>plane.dotCoordinate(p)<-model.length) ?? false
        const tick:Tick=(_dt,car,walker)=>{
          if(progress>=limit-.1 && outsideView(root.position) && outsideView(entrance)) {
            outsideDelay+=_dt
            if(outsideDelay>2 && Vector3.DistanceSquared(entrance,car)>22**2 && Vector3.DistanceSquared(entrance,walker)>18**2){
              let free=true
              for(const queued of this.queuePositions)if(queued!==root.position && Vector3.DistanceSquared(entrance,queued)<12**2)free=false
              if(free){
                obstacle.dispose()
                this.journeyStats.respawns++
                mergeStart=Infinity;mergeOffset=0;admitted=false;served=false;dwell=0;turnCounted=false;progress=0;speed=0;senseIn=0;outsideDelay=0
                bend=chooseBend()
                root.position.set(x,.018,z);root.rotation.y=yaw
                forwardX=dx;forwardZ=dz
                obstacle=spawnBody();obstacle.body.setMotionType(PhysicsMotionType.ANIMATED)
              }
            }
          }else outsideDelay=0
          const ahead=(p:Vector3)=>{
            const a=p.x-root.position.x,b=p.z-root.position.z
            const along=a*forwardX+b*forwardZ
            if(along<=0 || along>=model.length/2+8 || Math.abs(a*forwardZ-b*forwardX)>=2.4)return false
            actorClearance=Math.min(actorClearance,Math.max(0,along-model.length/2-1))
            return true
          }
          actorClearance=Infinity
          blocked=ahead(car)
          if(ahead(walker))blocked=true
          for (const person of this.crossingWalkers) if (ahead(person)) blocked=true
          if (index===1 && !blocked && !Number.isFinite(mergeStart) && signal.green(axis) &&
              sensedClearance<9 && sensedClearance>4 && progress+mergeLength+5<stop && Math.abs(lateral-alternate)>1) {
            const gap=(p:Vector3)=>{
              const ax=p.x-root.position.x,az=p.z-root.position.z
              return Math.abs(ax*dx+az*dz)<15 && Math.abs(-ax*dz+az*dx-(alternate-lateral))<3
            }
            let clear=!gap(car) && !gap(walker)
            for(const other of this.queuePositions)if(other!==root.position && gap(other))clear=false
            if(clear){mergeStart=progress;mergeOffset=alternate-lateral}
          }
        }
        const stop=(west ? 48 : southbound ? 35 : vertical ? 21 : 18.2) + spacing
        const busStop = west && lateral<0 && model.id==='citybus'
          ? (-70.05-x)*dx+(-42.67-z)*dz : Infinity // mapped 강남역, OSM 357834797
        let served=false, dwell=0, turnCounted=false
        let admitted=false
        this.actors.add(tick)
        const observer=physics.beforeStep.add(dt=>{

          let clearance=Math.min(limit-progress,actorClearance)
          if (!served && busStop>0 && Number.isFinite(busStop)){
            clearance=Math.min(clearance,Math.max(0,busStop-progress))
            if(progress>=busStop-.08){
              dwell+=dt
              if(dwell>=4.5){served=true;this.journeyStats.busStops++}
            }
          }
          if (!admitted && progress>=stop-.15 && signal.green(axis)) {
            const left=Number.isFinite(bend) && turnDirection===-1
            let conflict=false
            for(const member of this.inJunction.values()){
              if(member.axis!==axis || member.left || left){conflict=true;break}
            }
            if(!conflict && !blocked){
              admitted=true
              this.inJunction.set(root.position,{axis,left})
            }
          }
          // Never step past the gate even on a long frame before admission.
          if(!admitted)clearance=Math.min(clearance,Math.max(0,stop-progress))
          if(admitted && Math.hypot(root.position.x,root.position.z)>46 && progress>stop+28)this.inJunction.delete(root.position)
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
          actorClearance=Math.max(0,actorClearance-speed*dt)
          lanePose(progress,bend,radius,pose,turnDirection)
          if(!turnCounted && Math.abs(pose.angle)>=Math.PI/2-.001){
            this.journeyStats[turnDirection===1?'rightTurns':'leftTurns']++
            turnCounted=true
          }
          forwardX = dx*Math.cos(pose.angle) + dz*Math.sin(pose.angle)
          forwardZ = dz*Math.cos(pose.angle) - dx*Math.sin(pose.angle)
          root.position.set(x+dx*pose.along+dz*pose.side,.018,z+dz*pose.along-dx*pose.side)
          const merge=Math.min(1,Math.max(0,(progress-mergeStart)/mergeLength))
          const shift=mergeOffset*merge*merge*(3-2*merge)
          root.position.x-=dz*shift
          root.position.z+=dx*shift
          root.rotation.y = yaw + pose.angle - Math.atan(6*mergeOffset*merge*(1-merge)/mergeLength)
          if(merge>0 && merge<1){forwardX=Math.sin(root.rotation.y);forwardZ=Math.cos(root.rotation.y)}
          Quaternion.RotationYawPitchRollToRef(root.rotation.y,0,0,orientation)
          target.set(root.position.x,.018+model.height/2,root.position.z)
          obstacle.body.setTargetTransform(target,orientation)
        })
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);this.queuePositions.delete(root.position);this.inJunction.delete(root.position);physics.beforeStep.remove(observer);obstacle.dispose()})
      }}
    })
  }
  placements(chunk:string):AssetPlacement[]{
    if(chunk==='0_0' && this.physics) return this.approachQueue(this.physics,'east')
    if(chunk==='0_-1' && this.physics) return this.approachQueue(this.physics,'north')
    if(chunk!=='-1_-1' && chunk!=='-1_0')return []
    const side = chunk==='-1_0' ? 1 : -1
    const stops = westPavement(side)
    const style = cityRandom(this.seed,chunk+'/wardrobe')
    const busy = this.period==='morning' || this.period==='sunset'
    const baseCount = this.physics && ['ultra','high'].includes(graphicsFor(this.physics.scene).tier) ? 10 : 6
    const count = baseCount + (busy ? 2 : this.period==='night' ? -1 : 0)
    const people:AssetPlacement[]=Array.from({length:count},(_,index)=>{
      const random = cityRandom(this.seed,chunk+'/walker/'+index)
      const appearance = Math.floor(style()*36)
      const tint = Math.floor(appearance/12)
      const speed = .94 + random()*.63
      let node = 1+index%4
      const offset = (.12+random()*.73)*(index<4 ? 1 : -1)*4
      const lateral = (random()-.5)*1.15
      const spawn = stops[node]
      return {asset:(['commuter','maya','harper'] as const)[appearance%3],
        outfit:Math.floor(appearance/3)%4,
        position:[spawn.x+offset*.934-lateral*.357,.15,spawn.z+offset*.357+lateral*.934],
        scale:.91+style()*.16,yaw:1.20,
      onReady:(root,entries)=>{
        const group=(name:string)=>entries.animationGroups.find(g=>g.name.endsWith(name))
        const stride=(speed<1.18 ? group('Walk_Relaxed') : undefined) ?? group('Walk_Brisk')
        const idle=group('Idle_Standing')
        if(!stride||!idle)return
        for(const clip of entries.animationGroups)clip.stop()
        for(const clip of [stride,idle]){clip.start(true);clip.pause()}
        const carry=group('Walk_Carry')
        if(carry){carry.start(true);carry.pause();carry.weight=0}
        const phoneParts=root.getChildMeshes().filter(mesh=>/\/Phone($|_primitive)/.test(mesh.name))
        for(const part of phoneParts)part.isVisible=false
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
        const crossingObstructed = (p:Vector3) => {
          const x=p.x+41,z=p.z+13.8
          return Math.abs(x*.934+z*.357)<7 && Math.abs(-x*.357+z*.934)<20
        }
        const signal = this.physics ? IntersectionSignal.for(this.physics.scene) : undefined
        let pavement=stops
        let currentSide: -1 | 1=side
        let destination=node, next=node, travelClock=random()*7, idleTime=random()*2
        let poseTime=0, velocity=0, crossing=false, crossingIntent=false
        let checkingPhone=false
        let companion:Vector3 | undefined
        const phaseOffset=random()*11
        this.pedestrians.add(root.position)
        const tick:Tick=(dt,car,walker)=>{
          const current=root.position
          const rangeSq=Math.min(Vector3.DistanceSquared(current,walker),Vector3.DistanceSquared(current,car))
          const target=pavement[next]
          const x=target.x-lateral*.357-current.x, z=target.z+lateral*.934-current.z
          const distance=Math.hypot(x,z)
          idleTime=Math.max(0,idleTime-dt)
          if(distance<.14 && idleTime<=0) {
            node=next
            if(crossing){this.journeyStats.crossings++;crossing=false;this.crossingWalkers.delete(current);crossingIntent=false}
            if(node===destination){
              if(node===0 && crossingIntent && signal){
                let clear = !crossingObstructed(car)
                if(clear)for(const p of this.queuePositions)if(crossingObstructed(p)){clear=false;break}
                if(clear && signal.mayStartWestCrossing(43/1.65)){
                  currentSide=currentSide===1?-1:1
                  pavement=westPavement(currentSide)
                  crossing=true;this.crossingWalkers.add(current)
                }
              } else {
                this.journeyStats.arrivals++
                const kind=pavement[node].kind
                idleTime=kind==='shop'?3+random()*9:kind==='bus'?7+random()*17:kind==='seat'?5+random()*12:random()*1.2
                checkingPhone=phoneParts.length>0 && (kind==='bus' || kind==='shop') && random()<.72
                companion=undefined
                if(!checkingPhone && idleTime>3){
                  for(const other of this.pedestrians){
                    if(other!==current && Vector3.DistanceSquared(current,other)<2**2){companion=other;break}
                  }
                }
                destination=(node+1+Math.floor(random()*(pavement.length-1)))%pavement.length
                crossingIntent=destination===0
              }
            }
            if(!crossing)next=nextPavementLink(node,destination)
          }
          const dx=distance>.001?x/distance:0, dz=distance>.001?z/distance:0
          let targetSpeed=crossing?1.65:speed
          if(distance<.14 || idleTime>0)targetSpeed=0
          if(rangeSq<55**2){
            // Yield to the player. A sidestep within the mapped pavement keeps
            // opposite walkers from stopping face-to-face indefinitely.
            if(Vector3.DistanceSquared(walker,current)<.78**2 || Vector3.DistanceSquared(car,current)<2.8**2)targetSpeed=0
            for(const other of this.pedestrians){
              if(other===current)continue
              const ox=other.x-current.x,oz=other.z-current.z
              if(ox*ox+oz*oz<.8 && ox*dx+oz*dz>.06){
                const step = Math.min(.019,dt*.28)
                current.x+=dz*step;current.z-=dx*step
                targetSpeed*=.72
                break
              }
            }
          }
          velocity+=Math.max(-3*dt,Math.min(1.9*dt,targetSpeed-velocity))
          const advance=Math.min(distance,velocity*dt)
          if(advance>.0001){
            current.x+=dx*advance;current.z+=dz*advance
            const heading=Math.atan2(dx,dz)
            const turn=Math.atan2(Math.sin(heading-root.rotation.y),Math.cos(heading-root.rotation.y))
            root.rotation.y+=Math.max(-dt*4.5,Math.min(dt*4.5,turn))
          }
          current.y = crossing ? .035 : .15
          if(companion && idleTime>0 && Vector3.DistanceSquared(current,companion)<2.5**2) {
            const angle=Math.atan2(companion.x-current.x,companion.z-current.z)-root.rotation.y
            root.rotation.y+=Math.max(-dt*2,Math.min(dt*2,Math.atan2(Math.sin(angle),Math.cos(angle))))
          }
          const usingPhone=checkingPhone && idleTime>0 && !!carry
          for(const part of phoneParts)part.isVisible=usingPhone && rangeSq<36**2
          const walking=advance>.001
          travelClock+=walking?advance:dt
          const local=phaseOffset+travelClock
          stride.weight+=Math.max(-dt*5,Math.min(dt*5,Number(walking)-stride.weight))
          if(carry)carry.weight+=Math.max(-dt*5,Math.min(dt*5,Number(usingPhone)-carry.weight))
          idle.weight=Math.max(0,1-stride.weight-(carry?.weight ?? 0))
          poseTime+=dt
          const range = Math.min(Vector3.DistanceSquared(root.position,walker),Vector3.DistanceSquared(root.position,car))
          if(poseTime<(range>55**2 ? 1/8 : 1/24))return
          poseTime=0
          const clip=usingPhone && carry ? carry : walking?stride:idle
          const fps=clip.targetedAnimations[0].animation.framePerSecond
          clip.goToFrame(clip.from+(usingPhone ? .16*(clip.to-clip.from) : (local*fps*(walking?1/1.6:1))%(clip.to-clip.from)),true)
        }
        this.actors.add(tick);tick(0,root.position,root.position)
        root.onDisposeObservable.addOnce(()=>{this.actors.delete(tick);this.pedestrians.delete(root.position);this.crossingWalkers.delete(root.position);for(const m of owned.values())m.dispose()})
      }
    }})
    if(chunk==='-1_0' && this.physics) people.push(...this.approachQueue(this.physics,'north',true))
    if(chunk==='-1_-1' && this.physics) people.push(...this.approachQueue(this.physics,'east',false,true))
    return people
  }
}
