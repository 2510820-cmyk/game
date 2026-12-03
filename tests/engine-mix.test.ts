import {readAudioSettings} from "../src/audio/AudioSettings";
import {expect,it} from "vitest";
import {EngineMix,sedanSound} from "../src/audio/EngineProfile";
import type {VehicleTelemetry} from "../src/vehicles/VehicleTelemetry";

const idle:VehicleTelemetry={x:0,y:0,z:0,yaw:0,horizontalSpeed:0,forwardSpeed:0,kmh:0,rpm:830,gear:"N",shifting:false,throttle:0,brake:0,steer:0,load:0,slip:0,deceleration:0,brakeSaturation:0,grounded:4,impactTarget:"other",impactSerial:0,impactImpulse:0,wheels:[]};
it("preserves idle, uses physical firing order and responds to signed reverse load",()=>{
  const mix=new EngineMix();
  mix.update(idle,sedanSound);
  expect(mix.gain.idle).toBeGreaterThan(.6);
  expect(mix.firingHz).toBeCloseTo(830/30);
  mix.update({...idle,rpm:2500,gear:"R",throttle:-1,load:.8},sedanSound);
  expect(mix.firingHz).toBeCloseTo(2500/30);
  expect(mix.gain.pull).toBeGreaterThan(.5);
});
it("changes timbre at equal RPM on lift-off and shifts without cutting the engine",()=>{
  const mix=new EngineMix();
  const t={...idle,rpm:4200,gear:"D2",horizontalSpeed:17,throttle:1,load:.95};
  mix.update(t,sedanSound);
  const pull=mix.gain.pull, cruise=mix.gain.cruise;
  mix.update({...t,shifting:true},sedanSound);
  expect(mix.gain.pull).toBeLessThan(pull);
  expect(mix.bodyGain).toBeGreaterThan(0);
  mix.update({...t,rpm:2850,shifting:true},sedanSound);
  expect(mix.firingHz).toBe(95);
  mix.update({...t,throttle:0,load:0},sedanSound);
  expect(mix.gain.cruise).toBeGreaterThan(cruise);
  expect(mix.gain.intake).toBe(0);
});

it("restores valid controls independently of damaged or older audio settings",()=>{
  expect(readAudioSettings("{")).toEqual({master:.8,engine:.8,effects:.8,ambient:.68,character:.8,ui:.5,muted:false});
  expect(readAudioSettings('{"master":0,"engine":2,"muted":"yes"}')).toEqual({master:0,engine:.8,effects:.8,ambient:.68,character:.8,ui:.5,muted:false});
  expect(readAudioSettings('{"engine":0.27,"muted":true}')).toEqual({master:.8,engine:.27,effects:.8,ambient:.68,character:.8,ui:.5,muted:true});
});
