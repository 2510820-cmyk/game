import { expect, it } from "vitest";
import { hudMode } from "../src/ui/HudMode";
it("exposes controls only to the active player state",()=>{
  expect(hudMode(true,false,"OnFoot",false)).toBe("walk");
  expect(hudMode(true,false,"OnFoot",true)).toBe("fly");
  for (const state of ["EnteringVehicle","ExitingVehicle"] as const) expect(hudMode(true,false,state,false)).toBe("transition");
  expect(hudMode(true,false,"Driving",false)).toBe("drive");
  expect(hudMode(true,true,"Driving",false)).toBe("map");
  expect(hudMode(false,false,"Driving",false)).toBe("menu");
});
