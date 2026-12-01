import {expect,it} from "vitest";
import {mapTransform,overview} from "../src/ui/MapTiles";
import manifest from "../public/world/metadata/gangnam.json";
import southwest from "../public/world/chunks/-1_-1.json";
function project(m: ReturnType<typeof mapTransform>,x:number,z:number) {
  return [m.a*x+m.c*z+m.e,m.b*x+m.d*z+m.f];
}
it("aligns a surveyed Gangnam exit and the player in both orientations",()=>{
  const [x,z]=southwest.entrances[0].position;
  const north=mapTransform(x,z,0,2,120,120);
  expect(project(north,x,z)).toEqual([expect.closeTo(60),expect.closeTo(60)]);
  expect(project(north,x+5,z+10)).toEqual([expect.closeTo(70),expect.closeTo(40)]);
  const east=mapTransform(x,z,Math.PI/2,2,120,120);
  expect(project(east,x+5,z)[1]).toBeCloseTo(50);
  expect(project(east,x,z+5)[0]).toBeCloseTo(50);
});
it("fits all playable bounds in portrait and landscape and zooms continuously across x=0",()=>{
  for(const [w,h] of [[640,310],[300,560]]) {
    const full=overview(manifest.bounds,-90,90,1,w,h);
    for(const x of [-128,128]) for(const z of [-128,128]) {
      const [px,py]=project(full,x,z);
      expect(px).toBeGreaterThan(0);expect(px).toBeLessThan(w);
      expect(py).toBeGreaterThan(0);expect(py).toBeLessThan(h);
    }
    const a=overview(manifest.bounds,-.001,0,2,w,h), b=overview(manifest.bounds,.001,0,2,w,h);
    expect(a.a).toBeCloseTo(full.a*2);
    expect(Math.abs(a.e-b.e)).toBeLessThan(.01);
  }
});
