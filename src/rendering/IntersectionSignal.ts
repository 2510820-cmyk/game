import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'

type Axis = 'east'|'north'
const phases = new WeakMap<Scene, IntersectionSignal>()
export class IntersectionSignal {
  private elapsed=0
  private phase=-1
  private readonly lamps=new Map<string,{surface:PBRMaterial;axis:Axis;green:boolean}>()
  static for(scene:Scene){
    let signal=phases.get(scene)
    if(!signal){signal=new IntersectionSignal();phases.set(scene,signal)}
    return signal
  }
  green(axis:Axis){return axis==='east'?this.elapsed<17:this.elapsed>=21&&this.elapsed<59}
  // The west-arm crossing runs parallel to north–south traffic.
  mayStartWestCrossing(seconds: number) {
    return this.green('north') && this.elapsed + seconds + 2 <= 59
  }
  advance(dt:number){
    this.elapsed=(this.elapsed+dt)%63
    const phase=this.green('east')?0:this.green('north')?1:2
    if(this.phase===phase)return
    this.phase=phase
    for(const lamp of this.lamps.values())this.set(lamp)
  }
  lens(scene:Scene,axis:Axis,green:boolean){
    const key=axis+green
    let lamp=this.lamps.get(key)
    if(!lamp){
      lamp={surface:new PBRMaterial('intersection signal '+key,scene),axis,green}
      lamp.surface.metallic=0;lamp.surface.roughness=.35
      this.lamps.set(key,lamp);this.set(lamp)
    }
    return lamp.surface
  }
  private set(lamp:{surface:PBRMaterial;axis:Axis;green:boolean}){
    const on=this.green(lamp.axis)===lamp.green
    const color=Color3.FromHexString(lamp.green?'#42dd8b':'#fa4838').toLinearSpace()
    color.scaleToRef(on?1:.07,lamp.surface.albedoColor)
    color.scaleToRef(on?1.6:0,lamp.surface.emissiveColor)
  }
}
