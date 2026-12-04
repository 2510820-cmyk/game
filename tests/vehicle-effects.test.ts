import { expect, it } from "vitest";
import { RoadSound, RoadSurface } from "../src/audio/RoadSound";
import { impactClip } from "../src/audio/VehicleEffects";
import { readAudioSettings } from "../src/audio/AudioSettings";
import { sedanConfig } from "../src/vehicles/SedanConfig";
import type { VehicleTelemetry } from "../src/vehicles/VehicleTelemetry";
import type { ChunkData } from "../src/world/types";
import { readFileSync } from "node:fs";

function sample(speed: number, extra: Partial<VehicleTelemetry> = {}): VehicleTelemetry {
  return {
    x:0,y:0,z:0,yaw:0, horizontalSpeed:speed,forwardSpeed:speed,kmh:speed*3.6,rpm:1800,
    gear:"D1",shifting:false, throttle:0,brake:0,steer:0,load:0,slip:0,deceleration:0,
    brakeSaturation:0,grounded:4,impactSerial:0,impactImpulse:0,impactTarget:"other",
    wheels:Array.from({length:4},()=>({grounded:true,radiansPerSecond:speed/sedanConfig.tireRadius})),
    ...extra,
  };
}

it("keeps stationary tires silent under full steering and brakes, and removes road noise in the air",()=>{
  const mix=new RoadSound();
  mix.update(sample(0,{steer:1,brake:1,slip:1,deceleration:6}),"asphalt");
  expect([mix.roll,mix.scrub,mix.brake,mix.wind]).toEqual([0,0,0,0]);
  mix.update(sample(20,{grounded:0,wheels:[],slip:1,brake:1,deceleration:8}),"asphalt");
  expect([mix.roll,mix.scrub,mix.brake]).toEqual([0,0,0]);
  expect(mix.wind).toBeGreaterThan(0);
});

it("scales tire roll with grounded wheel speed, mapped pavement and airflow with chassis speed",()=>{
  const mix=new RoadSound();
  mix.update(sample(5),"asphalt");
  const slow=[mix.roll,mix.wind,mix.rollRate];
  mix.update(sample(18),"asphalt");
  const asphalt=mix.roll;
  expect(asphalt).toBeGreaterThan(slow[0]);
  expect(mix.wind).toBeGreaterThan(slow[1]);
  expect(mix.rollRate).toBeGreaterThan(slow[2]);
  mix.update(sample(18),"paving_stones");
  expect(mix.roll).toBeGreaterThan(asphalt);
  mix.update(sample(18,{wheels:[]}),"asphalt");
  expect(mix.roll).toBe(0);
});

it("distinguishes gentle braking, grip-limited hard braking and lateral slip",()=>{
  const mix=new RoadSound();
  mix.update(sample(14,{steer:1}),"concrete");
  expect(mix.scrub).toBe(0);
  mix.update(sample(14,{brake:.35,deceleration:2}),"concrete");
  expect(mix.brake).toBeGreaterThan(0);
  expect(mix.scrub).toBe(0);
  mix.update(sample(14,{brake:1,deceleration:8,brakeSaturation:.65}),"concrete");
  expect(mix.brake).toBeGreaterThan(0);
  expect(mix.scrub).toBeGreaterThan(.3);
  mix.update(sample(14,{slip:.32}),"concrete");
  expect(mix.scrub).toBeGreaterThan(.2);
  expect(mix.brake).toBe(0);
});

it("selects three impact intensities and ignores subthreshold contact",()=>{
  expect([159,160,999,1000,4499,4500].map(impactClip)).toEqual([undefined,"tap","tap","bump","bump","impact"]);
});

it("invalidates the surface when a streamed OSM chunk unloads under the same point",()=>{
  const chunk: ChunkData = JSON.parse(readFileSync(new URL("../public/world/chunks/-1_-1.json",import.meta.url),"utf8"));
  const road=chunk.roads.find(r=>r.surface==="asphalt")!;
  const [a,b]=road.points;
  const x=(a[0]+b[0])/2, z=(a[1]+b[1])/2;
  const cache=new Map([[chunk.id,chunk]]);
  const surface=new RoadSurface(cache,128);
  expect(surface.at(x,z)).toBe("asphalt");
  cache.clear();
  expect(surface.at(x,z)).toBe("generic");
});

it("restores effects independently of engine, master and older preferences",()=>{
  expect(readAudioSettings('{"engine":0,"effects":0.32,"master":1}')).toEqual({engine:0,effects:.32,master:1,ambient:.20,character:.35,road:.30,collision:.50,horn:.60,ui:.5,muted:false});
  expect(readAudioSettings('{"engine":0.3,"effects":-1}').effects).toBe(1);
});
