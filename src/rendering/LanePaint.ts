import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'

/** Transparent support around a 144 mm stripe; mipmaps conserve its area at distance. */
export function lanePaint(scene: Scene) {
  const width=128, height=256, pixels=new Uint8Array(width*height*4)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=255
    const across=Math.max(0,Math.min(1,width*.072+.5-Math.abs(x+.5-width/2)))
    const along=Math.max(0,Math.min(1,height*3.6/8-y))
    pixels[i+3]=Math.round(255*across*along)
  }
  const map=RawTexture.CreateRGBATexture(pixels,width,height,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE)
  map.hasAlpha=true;map.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy)
  map.wrapU=Texture.CLAMP_ADDRESSMODE
  map.wrapV=Texture.WRAP_ADDRESSMODE
  const paint=new PBRMaterial('coverage-filtered lane paint',scene)
  paint.albedoColor=Color3.FromHexString('#e9e7da').toLinearSpace()
  paint.roughness=.85;paint.metallic=0;paint.albedoTexture=map;paint.useAlphaFromAlbedoTexture=true
  paint.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND
  paint.disableDepthWrite=true;paint.zOffset=-1
  return paint
}
