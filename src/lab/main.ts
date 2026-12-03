import "./lab.css";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { EngineInstrumentation } from "@babylonjs/core/Instrumentation/engineInstrumentation";
import { openBackend } from "./backend";
import { materialScene } from "./scene";

const el = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const query=new URLSearchParams(location.search);
const preset=el<HTMLSelectElement>("preset"),renderer=el<HTMLSelectElement>("renderer");
const touch=matchMedia("(pointer: coarse)").matches;
function selectInitial(select:HTMLSelectElement,key:string,defaultValue:string) {
  const value=query.get(key);
  select.value=Array.from(select.options).some(o=>o.value===value)?value!:defaultValue;
  select.onchange=()=>{query.set(key,select.value);location.search=query.toString();};
}
selectInitial(preset,"quality",touch?"low":"high");
selectInitial(renderer,"renderer","auto");
const low=preset.value==="low";
const profile=low?"mobile":preset.value==="ultra"?"high":"balanced";
async function start(){
  const preferGPU=renderer.value==="gpu" || (renderer.value==="auto" && !low && preset.value!=="medium");
  const {engine,canvas,backend,reason}=await openBackend(el<HTMLCanvasElement>("scene"),preferGPU);
  const status=el("status");
  el("backend").textContent=backend;
  const scales:Record<string,number>={low:1.55,mobile:1.2,medium:1.1,high:1,ultra:.85};
  engine.setHardwareScalingLevel(scales[preset.value]);
  const {scene,camera,update}=await materialScene(engine,canvas,profile);
  const names=["다층 도장","주변 반사","젖은 노면","차체 그림자","ACES 톤 매핑","HDR 환경광"];
  const boxes=names.map(name=>{
    const label=document.createElement("label"),input=document.createElement("input");
    input.type="checkbox";label.append(name,input);el("layers").append(label);
    input.onchange=apply;return input;
  });
  function apply(){
    const [c,r,w,s,t,h]=boxes.map(b=>b.checked);
    update(c,r,w,s,t,h);
    el("before").setAttribute("aria-pressed",String(!c&&!r&&!w&&s&&t&&h));
    el("after").setAttribute("aria-pressed",String(c&&r===!low&&w&&s&&t&&h));
  }
  function compare(test:boolean){
    [test,test&&!low,test,true,true,true].forEach((on,i)=>boxes[i].checked=on);
    apply();
  }
  el("before").onclick=()=>compare(false);el("after").onclick=()=>compare(true);compare(true);
  const view=el<HTMLSelectElement>("camera");
  view.onchange=()=>{
    const i=view.selectedIndex;
    camera.setTarget(new Vector3(i===1?.45:0,i===2?1.55:.64,i===2?2.7:0));
    camera.alpha=i===2?-1.4:-1.03;camera.beta=i===1?1.2:1.28;
    camera.radius=[6.7,3.15,10][i];el("shot").textContent=view.value;
  };
  const observer=new ResizeObserver(()=>engine.resize());observer.observe(canvas);
  const instrument=new EngineInstrumentation(engine);
  const times:number[]=[];let last=0;
  status.hidden=!reason;
  if(reason)status.textContent="WebGL 2 대체 경로 · "+reason;
  const stats=el("metrics");
  engine.runRenderLoop(()=>{
    scene.render();
    const now=performance.now();
    if(last)times.push(now-last);last=now;
    if(times.length>=20){
      const mean=times.reduce((a,b)=>a+b,0)/times.length;
      const measurement={backend,quality:preset.value,frames:times.length,meanMs:mean,p95Ms:[...times].sort((a,b)=>a-b)[18],fps:1000/mean,drawCalls:instrument.drawCallsCounter.current,width:engine.getRenderWidth(),height:engine.getRenderHeight(),textures:scene.textures.length,maxTextureSize:engine.getCaps().maxTextureSize};
      stats.dataset.sample=JSON.stringify(measurement);
      stats.textContent=measurement.fps.toFixed(1)+" FPS · "+mean.toFixed(1)+" ms · "+measurement.drawCalls+" draws · "+measurement.width+" × "+measurement.height;
      times.length=0;
    }
  });
  document.body.dataset.ready=backend;
  window.addEventListener("pagehide",event=>{
    if(event.persisted)return;
    observer.disconnect();engine.stopRenderLoop();instrument.dispose();scene.dispose();engine.dispose();
  },{once:false});
}
void start().catch(err=>{el("status").textContent="초기화 실패 · "+String(err);console.error(err);});
