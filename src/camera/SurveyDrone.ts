import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { ExploreInput } from '../input/ExploreInput'
import { clamp, movementAxes } from '../player/PlayerMovement'
import type { WorldBounds } from '../world/types'

const speeds = [4, 14, 48]
// Preserve centimetre-scale paint/deck separation hundreds of metres below the camera.
export function surveyNearPlane(height: number) {
  return clamp((height - 4) * .025, .15, 6)
}
export class SurveyDrone {
  active = false
  readonly velocity = new Vector3()
  private readonly target = new Vector3()
  private readonly origin = new Vector3()
  private readonly rotation = new Vector3()
  private savedNear = .15
  private savedFov = 1
  private ceiling = 270
  private yaw = 0
  private pitch = 0
  private lens = 1
  private level = 1
  private pinch = 0
  private readonly fingers = new Map<number, [number,number]>()
  constructor(private readonly camera: FreeCamera, private readonly bounds: WorldBounds, canvas: HTMLCanvasElement, signal: AbortSignal) {
    canvas.addEventListener('wheel', e => {
      if (!this.active) return
      e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY,-200,200)*.002))
    }, {signal,passive:false})
    const gap = () => {
      const [a,b] = [...this.fingers.values()]
      return b ? Math.hypot(a[0]-b[0],a[1]-b[1]) : 0
    }
    canvas.addEventListener('pointerdown',e=>{
      if (!this.active || e.pointerType!=='touch') return
      this.fingers.set(e.pointerId,[e.clientX,e.clientY]); canvas.setPointerCapture(e.pointerId); this.pinch=gap()
    },{signal})
    canvas.addEventListener('pointermove',e=>{
      if (!this.fingers.has(e.pointerId)) return
      this.fingers.set(e.pointerId,[e.clientX,e.clientY]); const distance=gap()
      if (distance>8 && this.pinch>8) this.zoom(this.pinch/distance)
      this.pinch=distance
    },{signal})
    const release=(e:PointerEvent)=>{this.fingers.delete(e.pointerId);this.pinch=gap()}
    for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(event,release,{signal})
  }
  clear(){this.fingers.clear();this.pinch=0;this.velocity.setAll(0)}
  toggle(){
    const c=this.camera
    this.clear()
    if(this.active){c.position.copyFrom(this.origin);c.rotation.copyFrom(this.rotation);c.fov=this.savedFov;c.minZ=this.savedNear}
    else{
      this.savedNear=c.minZ;this.origin.copyFrom(c.position);this.rotation.copyFrom(c.rotation);this.lens=this.savedFov=c.fov
      this.pitch=c.rotation.x;this.yaw=c.rotation.y;c.cameraDirection.setAll(0)
    }
    this.active=!this.active
  }
  zoom(ratio:number){this.lens=clamp(this.lens*ratio,.23,1.38)}
  cycleSpeed(){this.level=(this.level+1)%speeds.length;return speeds[this.level]}
  overhead() {
    if (!this.active) return
    const {minX, maxX, minZ, maxZ} = this.bounds
    const aspect = this.camera.getEngine().getAspectRatio(this.camera)
    const span = Math.max(maxZ - minZ, (maxX - minX) / aspect)
    // Frame the playable district regardless of the previous zoom and altitude.
    const height = Math.max(265, span * .54 / Math.tan(1.38 / 2))
    this.ceiling = Math.max(270, height)
    this.lens = clamp(2 * Math.atan(span * .54 / height), .23, 1.38)
    this.velocity.setAll(0)
    this.camera.position.set((minX + maxX) / 2, height, (minZ + maxZ) / 2)
    this.camera.minZ = surveyNearPlane(height)
    this.yaw = 0
    this.pitch = Math.PI / 2 - .001
  }
  advance(input: ExploreInput, dt:number, sensitivity:number){
    const c=this.camera,look=input.consumeLook(),axes=movementAxes(input.keys,input.stick)
    if(this.fingers.size<2){this.yaw+=look.x*.0026*sensitivity;this.pitch=clamp(this.pitch+look.y*.0026*sensitivity,-1.569,1.569)}
    const blend=1-Math.exp(-14*dt)
    c.rotation.y+=Math.atan2(Math.sin(this.yaw-c.rotation.y),Math.cos(this.yaw-c.rotation.y))*blend
    c.rotation.x+=(this.pitch-c.rotation.x)*blend;c.fov+=(this.lens-c.fov)*blend
    const sin=Math.sin(c.rotation.y),cos=Math.cos(c.rotation.y)
    const up=Number(input.keys.has('KeyE')||input.keys.has('Space'))-Number(input.keys.has('KeyQ')||input.keys.has('ControlLeft'))
    this.target.set(sin*axes.forward+cos*axes.strafe,up,cos*axes.forward-sin*axes.strafe)
    this.target.scaleInPlace(speeds[this.level]/Math.max(1,this.target.length()))
    Vector3.LerpToRef(this.velocity,this.target,1-Math.exp(-8*dt),this.velocity)
    const p=c.position,b=this.bounds
    p.set(clamp(p.x+this.velocity.x*dt,b.minX+1,b.maxX-1),clamp(p.y+this.velocity.y*dt,1.55,this.ceiling),clamp(p.z+this.velocity.z*dt,b.minZ+1,b.maxZ-1))
    c.minZ=surveyNearPlane(p.y)
  }
}
