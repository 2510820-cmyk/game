import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DistrictAcoustics } from "../src/audio/DistrictAcoustics";
import { FootCadence, type FootMotion } from "../src/audio/FootstepAudio";
import { contactSurface } from "../src/player/PlayerMovement";
import { readAudioSettings } from "../src/audio/AudioSettings";
import type { ChunkData } from "../src/world/types";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";

it("finds Gangnam boulevards and Seocho-daero 77-gil from real streamed road widths",()=>{
  const chunks=new Map<string,ChunkData>();
  for (const id of ["-1_-1","0_-1","-1_0","0_0"]) chunks.set(id,JSON.parse(readFileSync("public/world/chunks/"+id+".json","utf8")));
  const field=new DistrictAcoustics(chunks,128);
  field.update(-107.676,93.816);
  expect(field.zone).toBe("alley");
  const quiet=field.exposure;
  field.update(0,0);field.update(0,0);
  expect(field.zone).toBe("intersection");
  expect(field.exposure).toBeGreaterThan(quiet+.3);
  chunks.clear();field.update(0,0);field.update(0,0);
  expect(field.zone).toBe("city");
  expect(field.exposure).toBe(.2);
});

const still:FootMotion={speed:0,travel:0,position:{x:0,y:0,z:0},grounded:true,landingSpeed:0,footSurface:"generic"};
it("counts contact distance for walking and running and suppresses a stationary or blocked walker",()=>{
  const cadence=new FootCadence();
  function contacts(speed:number, distance:number) {
    let n=0; cadence.reset();
    for (let i=0;i<120;i++) if (cadence.advance({...still,speed,travel:distance},1/60)) n++;
    return n;
  }
  expect(contacts(1.65,1.65/60)).toBe(4);
  expect(contacts(4.15,4.15/60)).toBe(6);
  expect(contacts(4.15,0)).toBe(0);
});
it("lands once after a real airborne interval and filters curb chatter and interrupted movement",()=>{
  const cadence=new FootCadence();
  const air={...still,grounded:false,travel:.3,speed:4};
  for(let i=0;i<10;i++) expect(cadence.advance(air,.05)).toBeUndefined();
  expect(cadence.advance({...still,landingSpeed:4.4},.05)).toBe("land");
  expect(cadence.advance({...still,landingSpeed:4.4},.05)).toBeUndefined();
  cadence.advance(air,.05);
  expect(cadence.advance({...still,landingSpeed:.5},.05)).toBeUndefined();
  cadence.advance(air,.25);cadence.reset();
  expect(cadence.advance({...still,landingSpeed:3},.05)).toBeUndefined();
});
it("classifies the hit surface, including a tagged concrete fixture and an unloaded mesh",()=>{
  const engine=new NullEngine(), scene=new Scene(engine);
  const mesh=new Mesh("streets -1_0 sidewalk pavers",scene);
  expect(contactSurface(mesh)).toBe("paving_stones");
  mesh.name="streets -1_0 asphalt";expect(contactSurface(mesh)).toBe("asphalt");
  mesh.metadata={footSurface:"concrete"};expect(contactSurface(mesh)).toBe("concrete");
  mesh.dispose();expect(contactSurface(mesh)).toBe("generic");
  expect(contactSurface(null)).toBe("generic");scene.dispose();engine.dispose();
});
it("migrates and clamps mixer channels independently",()=>{
  expect(readAudioSettings('{"ambient":0,"character":99,"effects":0.17,"engine":0.43}')).toEqual({
    master:.7,ambient:0,character:.35,effects:.17,engine:.43,road:.30,collision:.50,horn:.60,ui:.5,muted:false});
});
