import type { AudioSettings } from "./GameAudio";

const storageKey="gangnam:audio:v1";
export function readAudioSettings(raw:string|null): AudioSettings {
  let record:Partial<AudioSettings>={};
  try { record=JSON.parse(raw ?? "{}") ?? {}; } catch { /* Factory values for damaged records. */ }
  const volume=(value:unknown)=>typeof value==="number" && value>=0 && value<=1 ? value : .8;
  return {master:volume(record.master),engine:volume(record.engine),effects:volume(record.effects),muted:record.muted===true};
}

export function bindAudioSettings(apply:(value:AudioSettings)=>void,signal:AbortSignal) {
  let raw=null;
  try {raw=localStorage.getItem(storageKey);} catch { /* Private browsing can restrict storage. */ }
  let settings=readAudioSettings(raw);
  const master=document.querySelector<HTMLInputElement>("#audio-master")!;
  const engine=document.querySelector<HTMLInputElement>("#audio-engine")!;
  const effects=document.querySelector<HTMLInputElement>("#audio-effects")!;
  const muted=document.querySelector<HTMLInputElement>("#audio-muted")!;
  const show=()=>{
    master.value=String(Math.round(settings.master*100));
    engine.value=String(Math.round(settings.engine*100));
    document.querySelector<HTMLOutputElement>("#master-value")!.value=master.value+"%";
    document.querySelector<HTMLOutputElement>("#engine-value")!.value=engine.value+"%";
    effects.value=String(Math.round(settings.effects*100));
    document.querySelector<HTMLOutputElement>("#effects-value")!.value=effects.value+"%";
    muted.checked=settings.muted;
    apply(settings);
  };
  const save=()=>{
    show();
    try {localStorage.setItem(storageKey,JSON.stringify(settings));} catch { /* Keep session values. */ }
  };
  for (const control of [master,engine,effects,muted]) {
    control.addEventListener("input",()=>{
      settings={master:master.valueAsNumber/100,engine:engine.valueAsNumber/100,effects:effects.valueAsNumber/100,muted:muted.checked}; save();
    },{signal});
  }
  document.querySelector("#restore-driving")!.addEventListener("click",()=>{settings=readAudioSettings(null);save();},{signal});
  show();
}
