import type { PlayerState } from "../player/VehicleInteraction";

export function hudMode(playing:boolean, mapOpen:boolean, state:PlayerState, flying:boolean) {
  if (!playing) return "menu";
  if (mapOpen) return "map";
  if (state==="Driving") return "drive";
  if (state!=="OnFoot") return "transition";
  return flying ? "fly" : "walk";
}
