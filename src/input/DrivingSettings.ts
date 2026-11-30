const limits = {
  sensitivity: [1, .5, 1.75, .05, "핸들 감도"],
  wheelSize: [1, .8, 1.25, .05, "핸들 크기"],
  returnRate: [7, 3, 14, .5, "핸들 복귀 속도"],
  look: [1, .4, 2, .05, "카메라 감도"],
  scale: [1, .8, 1.25, .05, "모바일 조작 크기"],
  opacity: [.9, .4, 1, .05, "모바일 조작 불투명도"],
} as const;
type Key = keyof typeof limits;
export type DrivingSettings = Record<Key,number>;
const keys = Object.keys(limits) as Key[];
const storageKey = "gangnam:driving:v1";
export function readSettings(json:string|null):DrivingSettings {
  let data: Record<string,unknown> = {};
  try { data = JSON.parse(json ?? "{}") ?? {}; } catch { /* A damaged record uses factory values. */ }
  const values = {} as DrivingSettings;
  for(const key of keys) {
    const [initial,min,max] = limits[key], value = data[key];
    values[key]=typeof value==="number" && Number.isFinite(value) && value>=min && value<=max ? value : initial;
  }
  return values;
}

export function bindSettings(panel:HTMLElement, signal:AbortSignal) {
  let raw=null;
  try { raw=localStorage.getItem(storageKey); } catch { /* Private storage can be unavailable. */ }
  const values=readSettings(raw);
  const dialog=document.querySelector<HTMLDialogElement>("#drive-settings")!;
  const form=dialog.querySelector("fieldset")!;
  const fields=new Map<Key, {input:HTMLInputElement; output:HTMLOutputElement}>();
  const refresh=()=> {
    panel.style.setProperty("--wheel-size",String(values.wheelSize));
    panel.style.setProperty("--controls-scale",String(values.scale));
    panel.style.setProperty("--controls-opacity",String(values.opacity));
    for(const [key,{input,output}] of fields) {
      input.value=String(values[key]); output.value=input.value;
    }
  };
  const save=()=>{refresh();try{localStorage.setItem(storageKey,JSON.stringify(values));}catch{/* Session values still apply. */}};
  for(const key of keys) {
    const [,min,max,step,title]=limits[key];
    const label=document.createElement("label"), input=document.createElement("input"), output=document.createElement("output");
    input.type="range"; input.min=String(min);input.max=String(max);input.step=String(step);
    input.id="driving-"+key; output.htmlFor.add(input.id);
    label.append(title,input,output); form.append(label); fields.set(key,{input,output});
    input.addEventListener("input",()=>{values[key]=input.valueAsNumber;save();},{signal});
  }
  refresh();
  document.querySelector("#open-settings")!.addEventListener("click",()=>dialog.showModal(),{signal});
  document.querySelector("#restore-driving")!.addEventListener("click",()=>{Object.assign(values,readSettings(null));save();},{signal});
  return values;
}
