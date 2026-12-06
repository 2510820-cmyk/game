import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial'
import {Texture} from '@babylonjs/core/Materials/Textures/texture'
import type {Scene} from '@babylonjs/core/scene'
import {graphicsFor} from './GraphicsQuality'
type Scan = 'rectangular_paving' | 'worn_asphalt' | 'japanese_zelkova_bark'
export function applyStreetScan(scene:Scene, material:PBRMaterial, scan:Scan, repeat:number) {
  const budget = graphicsFor(scene).maxTextureSize
  const size = scan === 'japanese_zelkova_bark' ? Math.min(1024,budget) : Math.min(2048,budget)
  const load=(channel:string, color:boolean)=>{
    const texture=new Texture(import.meta.env.BASE_URL+'assets/textures/seocho/'+scan+'-'+channel+'-'+size+'.webp',scene)
    texture.gammaSpace=color
    texture.uScale=texture.vScale=repeat
    texture.anisotropicFilteringLevel=Math.min(size >= 2048 ? 16 : 8, scene.getEngine().getCaps().maxAnisotropy || 1)
    return texture
  }
  material.albedoTexture=load(scan === 'worn_asphalt' ? 'neutral' : 'Diffuse',true)
  material.bumpTexture=load('nor_gl',false)
  material.bumpTexture.level=.7
  material.metallicTexture=load('arm',false)
  material.useAmbientOcclusionFromMetallicTextureRed=true
  material.useRoughnessFromMetallicTextureAlpha=false
  material.useRoughnessFromMetallicTextureGreen=true
  material.useMetallnessFromMetallicTextureBlue=true
  material.metallic=1
}
