import { sedanConfig } from "./SedanConfig";
import { rig } from "../camera/VehicleCamera";
import { sedanSound, type EngineProfile } from "../audio/EngineProfile";

export interface VehicleDefinition {
  id: string;
  models: Record<"high" | "mobile", { exterior: string; interior?: string }>;
  physics: typeof sedanConfig;
  camera: typeof rig;
  audio: EngineProfile;
  finish: { slot: string; color: string; metallic: number; roughness: number; coat: number };
  door: readonly [number, number, number];
  seat: readonly [number, number, number];
  exits: readonly (readonly [number, number])[];
  hullHeight: number;
}

export const touringSedan: VehicleDefinition = {
  id: "gangnam/player-sedan",
  models: { high:{exterior:"assets/models/touring-high.glb"},mobile:{exterior:"assets/models/touring-mobile.glb"} },
  physics:sedanConfig, camera:rig, audio:sedanSound,
  finish:{slot:"Touring enamel",color:"#45758A",metallic:.67,roughness:.33,coat:.14},
  door:[-1.10,.85,-.14],exits:[[-1.68,-.14],[1.68,-.14],[-1.68,-.9],[1.68,-.9],[0,-3.05]],
  seat: [-.38, .32, -.12],
  hullHeight:1.32,
};

const catalog = new Map([touringSedan].map(vehicle => [vehicle.id, vehicle]));

export function vehicleDefinition(id: string | null) {
  return (id && catalog.get(id)) || touringSedan;
}
