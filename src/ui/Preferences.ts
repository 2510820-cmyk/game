import { hours, type DayPeriod } from "../rendering/SolarCycle";
import {isGraphicsTier,type GraphicsTier} from "../rendering/GraphicsQuality";
import {vehicleViews,type VehicleView} from "../camera/VehicleCamera";

const ranges={
  resolution:[1,.65,1.25],distance:[1,.7,1.2],chaseDistance:[6.3,4.8,8],orbitDistance:[6.3,4.8,8],
  viewAngle:[1,.85,1.15],hudSize:[1,.8,1.2],mapSize:[1,.8,1.25],dashSize:[1,.8,1.25],
  hudOpacity:[1,.5,1],mapOpacity:[.94,.5,1],dashOpacity:[.95,.5,1],
} as const;
const flags={mapVisible:true,dashVisible:true,debug:false,tone:true,wet:false};
const rangeKeys=Object.keys(ranges) as (keyof typeof ranges)[];
const flagKeys=Object.keys(flags) as (keyof typeof flags)[];
const storageKey="gangnam:presentation:v1";
export type Preferences=Record<keyof typeof ranges,number> & typeof flags & {
  period:DayPeriod;tier:GraphicsTier;shadow:"auto"|"off"|"low"|"high";fxaa:"auto"|"on"|"off";defaultView:VehicleView;
};
export function readPreferences(raw:string|null,defaultTier:GraphicsTier):Preferences {
  let data:Partial<Preferences>={};
  try {data=JSON.parse(raw??"{}")??{};} catch { /* Restore invalid fields independently. */ }
  const values:Preferences={...flags,period:data.period==="cycle" || Object.hasOwn(hours,String(data.period)) ? data.period! : "day",tier:isGraphicsTier(data.tier)?data.tier:defaultTier,
    defaultView:vehicleViews.includes(data.defaultView!)?data.defaultView!:"chase",
    shadow:data.shadow==="off"||data.shadow==="low"||data.shadow==="high"?data.shadow:"auto",
    fxaa:data.fxaa==="on"||data.fxaa==="off"?data.fxaa:"auto",
    resolution:1,distance:1,chaseDistance:6.3,orbitDistance:6.3,viewAngle:1,hudSize:1,hudOpacity:1,mapSize:1,mapOpacity:.94,dashSize:1,dashOpacity:.95};
  for(const key of rangeKeys){
    const [initial,min,max]=ranges[key],v=data[key];
    values[key]=typeof v==="number" && v>=min && v<=max?v:initial;
  }
  for(const key of flagKeys) if(typeof data[key]==="boolean")values[key]=data[key]!;
  return values;
}
export function initialPreferences(tier:GraphicsTier,requested:unknown){
  let raw=null;try{raw=localStorage.getItem(storageKey);}catch{/* Session-only. */}
  const values=readPreferences(raw,tier);
  if(isGraphicsTier(requested))values.tier=requested;
  return values;
}
const input=(id:string)=>document.getElementById(id) as HTMLInputElement;
export function bindPreferences(values:Preferences,defaultTier:GraphicsTier,apply:(key:keyof Preferences|"all")=>void,signal:AbortSignal){
  const dialog=document.querySelector<HTMLDialogElement>("#drive-settings")!;
  const fields=Object.keys(values) as (keyof Preferences)[];
  const show=()=>{
    for(const key of fields){
      const el=input(key==="tier"?"graphics-quality":key),v=values[key];
      if(typeof v==="boolean")el.checked=v;else el.value=String(v);
      const out=el.nextElementSibling;
      if(out instanceof HTMLOutputElement)out.value=key.endsWith("Distance")?Number(v).toFixed(1):Math.round(Number(v)*100)+"%";
    }
  };
  function save(){try{localStorage.setItem(storageKey,JSON.stringify(values));}catch{/* Session-only. */}}
  for(const key of fields){
    const el=input(key==="tier"?"graphics-quality":key);
    el.addEventListener(el.tagName==="SELECT"?"change":"input",()=>{
      const update=typeof values[key]==="boolean"?el.checked:typeof values[key]==="number"?el.valueAsNumber:el.value;
      Object.assign(values,readPreferences(JSON.stringify({...values,[key]:update}),defaultTier));
      show();save();apply(key);
    },{signal});
  }
  for(const tab of dialog.querySelectorAll<HTMLButtonElement>(".settings-nav button")){
    tab.addEventListener("click",()=>{
      for(const other of dialog.querySelectorAll<HTMLButtonElement>(".settings-nav button")){
        other.ariaPressed=String(other===tab);
        input(other.getAttribute("aria-controls")!).hidden=other!==tab;
      }
      dialog.querySelector(".settings-content")!.scrollTop=0;
    },{signal});
  }
  const confirm=input("confirm-settings"),reset=input("restore-driving");
  reset.addEventListener("click",()=>{confirm.hidden=false;reset.hidden=true;input("reset-no").focus();},{signal});
  const cancel=()=>{confirm.hidden=true;reset.hidden=false;};
  input("reset-no").addEventListener("click",()=>{cancel();reset.focus();},{signal});
  input("reset-yes").addEventListener("click",()=>{
    Object.assign(values,readPreferences(null,defaultTier));show();save();apply("all");
    dialog.dispatchEvent(new Event("preferencesreset"));cancel();reset.focus();
  },{signal});
  dialog.addEventListener("close",cancel,{signal});
  show();apply("all");
}
