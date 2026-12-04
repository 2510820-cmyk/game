import "@babylonjs/core/Engines/Extensions/engine.multiRender";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
import { SSRRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssrRenderingPipeline";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { FxaaPostProcess } from "@babylonjs/core/PostProcesses/fxaaPostProcess";
import type { Scene } from "@babylonjs/core/scene";
import type { Preferences } from "../ui/Preferences";
import { configureGraphics, graphicsPreset } from "./GraphicsQuality";

export class LiveGraphics {
  private occlusion?: SSAO2RenderingPipeline;
  private reflections?: SSRRenderingPipeline;
  private fxaa?:FxaaPostProcess;
  constructor(private engine:AbstractEngine,private scene:Scene,private camera:Camera,
    private shadows:CascadedShadowGenerator,private software:boolean){}
  apply(settings:Preferences){
    const q=graphicsPreset(settings.tier);
    configureGraphics(this.scene,q);
    const base=Math.max(q.scale,Math.min(2,devicePixelRatio/q.dpi),this.software?q.softwareScale:0);
    const level=base/settings.resolution;
    if(this.engine.getHardwareScalingLevel()!==level)this.engine.setHardwareScalingLevel(level);
    const s=settings.shadow==="high"?graphicsPreset("high"):settings.shadow==="low"?graphicsPreset("mobile"):q;
    this.scene.shadowsEnabled=settings.shadow!=="off";
    const size=this.software?Math.min(s.shadowMapSize,s.tier==="high"?768:512):s.shadowMapSize;
    if(this.shadows.mapSize!==size)this.shadows.mapSize=size;
    if(this.shadows.numCascades!==s.shadowCascades)this.shadows.numCascades=s.shadowCascades;
    this.shadows.shadowMaxZ=s.shadowDistance;
    this.shadows.filteringQuality=s.tier==="high"&&!this.software?0:size>=1024?1:2;
    const shadowMap=this.shadows.getShadowMap();
    if(shadowMap){shadowMap.refreshRate=0;shadowMap.resetRefreshCounter();}
    this.scene.imageProcessingConfiguration.toneMappingEnabled=settings.tone;
    const imaging = this.scene.imageProcessingConfiguration;
    imaging.colorCurvesEnabled = settings.tone && (q.tier === "high" || q.tier === "ultra");
    const fxaa=settings.fxaa==="auto"?q.postProcess:settings.fxaa==="on";
    if(fxaa&&!this.fxaa)this.fxaa=new FxaaPostProcess("quality-fxaa",1,this.camera);
    if(!fxaa&&this.fxaa){this.fxaa.dispose(this.camera);this.fxaa=undefined;}
    const advanced = q.tier === "ultra" && this.engine.getCaps().drawBuffersExtension;
    if (advanced && !this.occlusion && SSAO2RenderingPipeline.IsSupported) {
      this.occlusion = new SSAO2RenderingPipeline("street occlusion",this.scene,{ssaoRatio:.5,blurRatio:.5},[this.camera],true);
      this.occlusion.radius = .9;
      this.occlusion.totalStrength = .65;
    }
    if (advanced && !this.reflections) {
      this.reflections = new SSRRenderingPipeline("street reflections",this.scene,[this.camera],true);
      this.reflections.ssrDownsample = 1;
      this.reflections.maxSteps = 64;
      this.reflections.maxDistance = 75;
      this.reflections.thickness = .25;
    }
    if (!advanced) this.clearAdvanced();
    return [level.toFixed(3),this.scene.shadowsEnabled?size:0,Number(!!this.fxaa),Number(this.scene.imageProcessingConfiguration.toneMappingEnabled)].join(",");
  }
  private clearAdvanced() {
    this.reflections?.dispose();
    this.reflections = undefined;
    this.occlusion?.dispose();
    this.occlusion = undefined;
  }
  dispose(){this.clearAdvanced();this.fxaa?.dispose(this.camera);}
}
