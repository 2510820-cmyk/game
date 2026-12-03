import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Helpers/sceneHelpers";
import { Scene } from "@babylonjs/core/scene";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { applyScannedFacades } from "../rendering/FacadeSurfaceMaps";
import { asphaltMaps, pavementMaps } from "../rendering/PavementTextures";
import { configureGraphics, graphicsPreset, type GraphicsTier } from "../rendering/GraphicsQuality";

export async function materialScene(engine: AbstractEngine, canvas: HTMLCanvasElement, tier: GraphicsTier) {
  const scene = new Scene(engine);
  const quality = graphicsPreset(tier);
  configureGraphics(scene, quality);
  scene.clearColor = new Color4(.56,.65,.73,1);
  const camera = new ArcRotateCamera("inspection",  -2.53, 1.28, 6.7, new Vector3(0,.64,0),scene);
  camera.lowerRadiusLimit=2.5; camera.upperRadiusLimit=13; camera.upperBetaLimit=1.52;
  camera.fovMode=ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED;
  camera.minZ=.12; camera.wheelPrecision=35; camera.pinchPrecision=65;
  camera.attachControl(canvas,true);
  const hemi=new HemisphericLight("sky",Vector3.Up(),scene);
  hemi.intensity=.62;
  const sun=new DirectionalLight("afternoon",new Vector3(-.38,-.85,.52),scene);
  sun.position=new Vector3(5,10,-6); sun.intensity=2.7;
  sun.shadowMinZ=.1; sun.shadowMaxZ=40;
  const shadow=new ShadowGenerator(quality.shadowMapSize,sun);
  shadow.usePercentageCloserFiltering=true; shadow.normalBias=.013;
  const base=import.meta.env.BASE_URL+"assets/";
  const sky=new HDRCubeTexture(base+"textures/gangnam-reflections.hdr",scene,quality.reflectionSize*2,false,true);
  scene.environmentTexture=sky;
  const background=scene.createDefaultSkybox(sky,true,120,.15);
  scene.imageProcessingConfiguration.toneMappingType=1; // Babylon ACES
  function material(name:string,color:string,metal:number,rough:number) {
    const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(color).toLinearSpace();m.metallic=metal;m.roughness=rough;return m;
  }
  function box(name:string,x:number,y:number,z:number,w:number,h:number,d:number,m:PBRMaterial) {
    const mesh=CreateBox(name,{width:w,height:h,depth:d},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.receiveShadows=true;return mesh;
  }
  const asphalt=material("아스팔트","#ffffff",0,1);
  const maps=asphaltMaps(scene);
  asphalt.albedoTexture=maps.color; asphalt.bumpTexture=maps.normal; asphalt.metallicTexture=maps.roughness;
  asphalt.useRoughnessFromMetallicTextureAlpha=false; asphalt.useRoughnessFromMetallicTextureGreen=true;
  for(const t of [maps.color,maps.normal,maps.roughness]) {t.uScale=14;t.vScale=9;}
  box("도로",0,-.10,0,32,.20,20,asphalt);
  const paving=material("보도블록","#ffffff",0,.88);
  const blocks=pavementMaps(scene,"sidewalk");
  paving.albedoTexture=blocks.color; paving.bumpTexture=blocks.normal;
  blocks.color.uScale=blocks.normal.uScale=12;
  box("보도",0,.08,5,32,.16,3,paving);
  const glass=material("유리","#688a99",.4,.11);
  glass.clearCoat.isEnabled=true;
  const steel=material("창틀","#919a9e",.82,.28);
  const concrete=material("콘크리트","#ffffff",0,.87);
  applyScannedFacades(scene,{paleConcrete:concrete});
  box("입면",0,2.75,7,30,5.5,1,concrete);
  for(let i=-5;i<=5;i++){
    box("유리 패널",i*2.5,1.83,6.45,2.28,3.1,.1,glass);
    box("수평 창틀",i*2.5,2.55,6.36,2.28,.055,.09,steel);
    box("수직 창틀",i*2.5,1.83,6.36,.055,3.1,.09,steel);
  }
  // A thin water film follows the existing asphalt. The irregular shore keeps
  // the scanned road normal and roughness visible between wet patches.
  const size=256, film=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size, v=(y+.5)/size;
    const bank=.5+.075*Math.sin(v*11)+.018*Math.sin(v*47);
    const edge=Math.abs(u-bank)-.06-.035*Math.sin(v*21);
    const coverage=Math.max(0,Math.min(1,.5-edge*80));
    film.set([Math.round(255*coverage),160,0,255],(y*size+x)*4);
  }
  const mask=RawTexture.CreateRGBATexture(film,size,size,scene,true,false);
  mask.gammaSpace=false;mask.uScale=2;mask.vScale=2;
  asphalt.clearCoat.texture=mask;asphalt.clearCoat.indexOfRefraction=1.33;
  asphalt.clearCoat.roughness=.15;
  const probe=new ReflectionProbe("주변 입면",quality.reflectionSize*2,scene);
  probe.position.set(0,1.05,0);
  probe.renderList=scene.meshes.filter(m=>m.material!==asphalt);
  if(background && !probe.renderList.includes(background)) probe.renderList.push(background);
  probe.refreshRate=0;
  const car=await SceneLoader.ImportMeshAsync("",base+"models/","driving-sedan.glb",scene);
  const root=car.meshes[0];
  root.position.y-=root.getHierarchyBoundingVectors().min.y;
  for(const mesh of car.meshes) if(mesh.getTotalVertices()) shadow.addShadowCaster(mesh,false);
  const stock=scene.getMaterialByName("Satin titanium paint");
  if(!(stock instanceof PBRMaterial)) throw Error("세단 도장을 로드할 수 없습니다.");
  const finish=stock.clone("다층 티타늄 도장");
  finish.metallic=.78; finish.roughness=.34;
  finish.clearCoat.isEnabled=true; finish.clearCoat.intensity=1;finish.clearCoat.roughness=.095;finish.clearCoat.indexOfRefraction=1.52;
  // Fine deterministic roughness variation under a smooth dielectric top layer.
  const grain=new Uint8Array(128*128*4);
  let seed=41;
  for(let i=0;i<grain.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    grain.set([255,132+(seed>>>26),255,255],i);
  }
  const fleck=RawTexture.CreateRGBATexture(grain,128,128,scene,true,false);
  fleck.uScale=fleck.vScale=28;fleck.gammaSpace=false;
  finish.metallicTexture=fleck;finish.useRoughnessFromMetallicTextureAlpha=false;finish.useRoughnessFromMetallicTextureGreen=true;
  const panels=car.meshes.filter(m=>m.material===stock);
  const update=(coat:boolean,local:boolean,water:boolean,shadows:boolean,tone:boolean,hdr:boolean)=>{
    for(const panel of panels)panel.material=coat?finish:stock;
    for(const m of [finish,stock,glass])m.reflectionTexture=local?probe.cubeTexture:null;
    asphalt.clearCoat.isEnabled=water;
    asphalt.reflectionTexture=water&&local?probe.cubeTexture:null;scene.shadowsEnabled=shadows;
    scene.imageProcessingConfiguration.toneMappingEnabled=tone;
    scene.environmentTexture=hdr?sky:null;
  };
  await scene.whenReadyAsync();
  return {scene,camera,update};
}
