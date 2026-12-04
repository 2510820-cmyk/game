import { Color3 } from "@babylonjs/core/Maths/math.color";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import type { VehicleDefinition } from "./VehicleDefinition";

/** Fine pigment roughness under a separate smooth dielectric coat. */
export function applyFinish(asset: AssetContainer, finish: VehicleDefinition["finish"]) {
  const paint=asset.materials.find(m=>m.name===finish.slot);
  if (!(paint instanceof PBRMaterial)) return;
  paint.albedoColor=Color3.FromHexString(finish.color).toLinearSpace();
  paint.metallic=finish.metallic;
  paint.roughness=finish.roughness;
  paint.clearCoat.isEnabled=true;
  paint.clearCoat.intensity=1;
  paint.clearCoat.roughness=finish.coat;
  paint.clearCoat.indexOfRefraction=1.52;
  const bytes=new Uint8Array(64*64*4);
  let seed=73;
  for(let i=0;i<bytes.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    bytes.set([255,186+(seed>>>26),255,255],i);
  }
  const flake=RawTexture.CreateRGBATexture(bytes,64,64,asset.scene,true,false);
  flake.uScale=flake.vScale=32;
  flake.gammaSpace=false;
  paint.metallicTexture=flake;
  paint.useRoughnessFromMetallicTextureAlpha=false;
  paint.useRoughnessFromMetallicTextureGreen=true;
  asset.textures.push(flake);
  return paint;
}
