import type { AudioSettings } from "./GameAudio";

const storageKey="gangnam:audio:v1";
export const defaultAudio:AudioSettings={master:.70,engine:.40,effects:1,road:.30,collision:.50,horn:.60,ambient:.20,character:.35,ui:.5,muted:false};
const channels=["master","engine","effects","road","collision","horn","ambient","character","ui"] as const;

export function readAudioSettings(raw:string|null):AudioSettings {
  let record:Partial<AudioSettings>={};
  try {record=JSON.parse(raw ?? "{}") ?? {};} catch { /* Invalid preferences use factory levels. */ }
  const result={...defaultAudio,muted:record.muted===true};
  for (const channel of channels) {
    const value=record[channel];
    if (typeof value==="number" && value>=0 && value<=1) result[channel]=value;
  }
  return result;
}

export function bindAudioSettings(apply:(value:AudioSettings)=>void,signal:AbortSignal) {
  let raw=null;
  try {raw=localStorage.getItem(storageKey);} catch { /* Session-only settings. */ }
  let settings=readAudioSettings(raw);
  const muted=document.querySelector<HTMLInputElement>("#audio-muted")!;
  const controls=channels.map(channel=>({
    channel,input:document.querySelector<HTMLInputElement>("#audio-"+channel)!,
    output:document.querySelector<HTMLOutputElement>("#"+channel+"-value")!,
  }));
  const show=()=>{
    for (const {channel,input,output} of controls) {
      input.value=String(Math.round(settings[channel]*100));output.value=input.value+"%";
    }
    muted.checked=settings.muted;
    apply(settings);
  };
  const save=()=>{
    show();
    try {localStorage.setItem(storageKey,JSON.stringify(settings));} catch { /* Keep the session value. */ }
  };
  for (const {channel,input} of controls) input.addEventListener("input",()=>{
    settings[channel]=input.valueAsNumber/100;save();
  },{signal});
  muted.addEventListener("input",()=>{settings.muted=muted.checked;save();},{signal});
  document.querySelector("#drive-settings")!.addEventListener("preferencesreset",()=>{settings={...defaultAudio};save();},{signal});
  show();
}
