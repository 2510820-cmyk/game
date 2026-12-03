import {it,expect} from "vitest";
import {stickAxes} from "../src/input/WalkStick";
it("maps the stick dead zone, partial travel and diagonal rim into world input",()=>{
  expect(stickAxes(.03,.02)).toEqual({forward:0,strafe:0});
  expect(stickAxes(0,-.4).forward).toBeCloseTo(.28/.65);
  const {forward,strafe}=stickAxes(2,2);
  expect(Math.hypot(forward,strafe)).toBeCloseTo(1);
  expect(forward).toBeLessThan(0);
});
