import {writeFile} from "node:fs/promises";
import {expect,test,type Page,type TestInfo} from "@playwright/test";
import {observeEngine,engineFrame} from "./engine-probe";
import type {ChunkData, WorldManifest} from "../../src/world/types";

const wait={timeout:30000};
test.use({viewport:{width:560,height:340}});

async function ready(page:Page) {
  await observeEngine(page);
  await page.goto("./?quality=mobile");
  const canvas=page.locator("#viewport");
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:95000});
  expect((await engineFrame(page)).state).toBe("uninitialized");
  return canvas;
}
async function play(page:Page) {
  await page.locator("#enter-world").click();
  await expect.poll(async()=>Object.keys((await engineFrame(page)).city).length,wait).toBe(3);
}
const steps=(page:Page)=>page.evaluate(()=>window.audioProbe.starts.filter(s=>s.clip.startsWith("steps/")));
async function saveRecording(page:Page,info:TestInfo,name:string) {
  const encoded=await page.evaluate(()=>window.audioProbe.finish());
  const data=await page.evaluate(()=>({frames:window.audioProbe.history,pcm:window.audioProbe.pcm,starts:window.audioProbe.starts}));
  await writeFile(info.outputPath(name+".webm"),Buffer.from(encoded,"base64"));
  await writeFile(info.outputPath(name+".json"),JSON.stringify(data));
  expect(data.pcm.length).toBeGreaterThan(0);
  expect(data.pcm.reduce((sum,b)=>sum+b.clips,0)).toBe(0);
  return data;
}

test("records idle, walking, running, airborne silence, one landing and restored pedestrian audio",async({page},info)=>{
  const canvas=await ready(page);
  await page.locator("#open-settings").click();
  await page.locator("#tab-sound").click();
  for (const [id, target] of [["ambient", 53], ["character", 41]] as const) {
    const slider = page.locator("#audio-" + id);
    const current = Number(await slider.inputValue());
    for (let n = 0; n < Math.abs(current-target); n++) await slider.press(current<target ? "ArrowRight":"ArrowLeft");
  }
  await page.getByRole("button",{name:"닫기",exact:true}).click();
  await page.reload();await expect(canvas).toHaveAttribute("data-ready","true",{timeout:95000});
  await page.locator("#open-settings").click();
  await page.locator("#tab-sound").click();
  for (const [id,value] of [["ambient","53"],["character","41"],["engine","40"],["effects","100"]]) {
    await expect(page.locator("#audio-"+id)).toHaveValue(value);
  }
  await page.getByRole("button",{name:"닫기",exact:true}).click();
  await play(page);
  await expect.poll(async()=>(await engineFrame(page)).cityVolume,wait).toBeCloseTo(.53,2);
  expect(await steps(page)).toHaveLength(0);
  await page.evaluate(()=>window.audioProbe.record());
  await page.keyboard.down("w");
  await expect.poll(async()=>(await steps(page)).filter(e=>e.rate<1.05).length,wait).toBeGreaterThanOrEqual(3);
  await page.keyboard.down("Shift");
  await expect.poll(async()=>(await steps(page)).filter(e=>e.rate>=1.06).length,wait).toBeGreaterThanOrEqual(3);
  await page.keyboard.up("Shift");await page.keyboard.up("w");
  await expect(canvas).toHaveAttribute("data-gait","idle",wait);
  await page.keyboard.press("c");
  await expect(page.locator("#mode")).toHaveText("1인칭 시점");
  const before=(await steps(page)).length;
  await page.keyboard.press("Space");
  await expect(canvas).toHaveAttribute("data-grounded","false",wait);
  expect(await steps(page)).toHaveLength(before);
  await expect.poll(async()=>(await steps(page)).filter(e=>e.rate<.85).length,wait).toBe(1);
  await expect(canvas).toHaveAttribute("data-grounded","true",wait);
  expect(await steps(page)).toHaveLength(before+1);
  await page.keyboard.down("s");
  await expect.poll(async()=>(await steps(page)).length,wait).toBeGreaterThan(before+1);
  await page.keyboard.up("s");
  const data=await saveRecording(page,info,"walk");
  const contacts=data.starts.filter(e=>e.clip.startsWith("steps/"));
  expect(contacts.every(e=>Math.abs(e.footVolume!-.41)<.02)).toBe(true);
  expect(contacts.some(e=>e.footCutoff===4200 || e.footCutoff===2450)).toBe(true);
  await page.screenshot({path:info.outputPath("walking.jpg"),quality:78});
});

test("moves from the surveyed Seocho alley toward the boulevard across a chunk seam",async({page},info)=>{
  // Only change the starting position and heading. Every road and surface is the shipped district.
  await page.route("**/world/metadata/gangnam.json",async route=>{
    const response=await route.fetch(), manifest:WorldManifest=await response.json();
    manifest.spawn={position:[-107.676,93.816],heading:Math.atan2(37.57,-98.67)};
    await route.fulfill({response,json:manifest});
  });
  const canvas=await ready(page);await play(page);
  await page.keyboard.press("c");
  await expect(canvas).toHaveAttribute("data-acoustic-zone","alley",wait);
  await page.evaluate(()=>window.audioProbe.record());
  await page.keyboard.down("w");
  await expect.poll(async()=>(await steps(page)).length,wait).toBeGreaterThan(1);
  await page.keyboard.up("w");
  const quiet=(await engineFrame(page)).city["city/rooftop"];
  await page.keyboard.press("c");
  await page.keyboard.down("Shift");await page.keyboard.down("Space");
  const position=()=>canvas.getAttribute("data-position").then(v=>v!.split(",").map(Number));
  await expect.poll(async()=>(await position())[1],wait).toBeGreaterThan(22);
  await page.keyboard.up("Space");await page.keyboard.down("w");
  await expect.poll(async()=>(await position())[2],{timeout:85000}).toBeLessThan(35);
  await page.keyboard.up("Shift");
  // Two mapped carriageways occupy z=-10..-29 along this heading. Stop on the road
  // before measuring the settled classification and the resulting increase in level.
  // Release at the first published crossing in the page. A CDP round trip under
  // GPU load could otherwise fly beyond both carriageways before keyup arrived.
  await page.waitForFunction(() => {
    const z = Number(document.querySelector('#viewport')?.getAttribute('data-position')?.split(',')[2]);
    if (!(z < -15)) return false;
    window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyW'}));
    return true;
  }, null, {timeout:65000});
  await page.keyboard.up("w");
  await expect(canvas).toHaveAttribute("data-acoustic-zone","boulevard",wait);
  await expect.poll(async()=>(await engineFrame(page)).city["city/rooftop"],wait).toBeGreaterThan(quiet+.10);
  await expect.poll(()=>page.evaluate(()=>window.audioProbe.history.some(f=>f.zone==="boulevard")),wait).toBe(true);
  const data=await saveRecording(page,info,"district");
  expect(data.frames.some(f=>f.zone==="boulevard" || f.zone==="intersection")).toBe(true);
  expect(data.starts.filter(s=>s.clip.startsWith("city/"))).toHaveLength(3);
  const values=data.frames.map(f=>f.city['city/rooftop']);
  expect(values.some(v=>v>quiet+.025 && v<quiet+.10)).toBe(true);
});

test("records the same city sources through boarding, four cameras and exiting",async({page},info)=>{
  const canvas=await ready(page);
  const bearing=await page.locator("#compass").textContent();
  await play(page);
  // Starting play without a look gesture must preserve the surveyed route to the door.
  await expect(page.locator("#compass")).toHaveText(bearing!);
  await page.keyboard.down("Shift");await page.keyboard.down("w");
  await expect(page.locator("#interact-hint")).toContainText("탑승",{timeout:65000});
  await page.keyboard.up("w");await page.keyboard.up("Shift");
  await page.evaluate(()=>window.audioProbe.record());
  await page.keyboard.press("f");
  await expect(canvas).toHaveAttribute("data-player-state","Driving",wait);
  const seatedSteps=(await steps(page)).length;
  await expect(canvas).toHaveAttribute("data-car-view","chase");
  for (const mode of ["orbit","cabin","bonnet"]) {
    await page.keyboard.press("c");
    await expect(canvas).toHaveAttribute("data-car-view",mode,wait);
    if(mode==="cabin") await expect.poll(async()=>(await engineFrame(page)).cityCutoff,wait).toBeLessThan(1030);
    else await expect.poll(async()=>(await engineFrame(page)).cityCutoff,wait).toBeGreaterThan(3500);
  }
  expect(await steps(page)).toHaveLength(seatedSteps);
  await page.keyboard.press("h",{delay:250});await page.keyboard.press("f");
  await expect(canvas).toHaveAttribute("data-player-state","OnFoot",wait);
  const data=await saveRecording(page,info,"cameras");
  expect(data.starts.filter(s=>s.clip.startsWith("city/"))).toHaveLength(3);
  expect(data.starts.filter(s=>s.clip==="effects/door-open")).toHaveLength(2);
  await page.keyboard.press("m");
  await expect.poll(async()=>(await engineFrame(page)).state,wait).toBe("suspended");
  await page.keyboard.press("Escape");
  await expect.poll(async()=>(await engineFrame(page)).state,wait).toBe("running");
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(async()=>(await engineFrame(page)).state,wait).toBe("suspended");
  await page.evaluate(()=>{Reflect.deleteProperty(document,"hidden");document.dispatchEvent(new Event("visibilitychange"));});
  await play(page);
  expect(await page.evaluate(()=>window.audioProbe.starts.filter(s=>s.clip.startsWith("city/")).length)).toBe(3);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect.poll(async()=>(await engineFrame(page)).state,wait).toBe("closed");
  expect(await engineFrame(page)).toMatchObject({connectedNodes:0,allLoops:0,oscillators:0});
});

test("a blocking test wall suppresses footfalls while the forward key stays held",async({page})=>{
  await page.route("**/world/metadata/gangnam.json",async route=>{
    const response=await route.fetch(),manifest:WorldManifest=await response.json();
    manifest.spawn.heading=0;await route.fulfill({response,json:manifest});
  });
  await page.route("**/world/chunks/-1_-1.json",async route=>{
    const response=await route.fetch(),chunk:ChunkData=await response.json();
    chunk.buildings.push({id:"foot-contact-test",dataSource:"authored",levels:1,height:4,heightSource:"estimated",
      // Allow two real strides before contact even on slow software renderers.
      footprint:[[-50,-31.75],[-37,-31.75],[-37,-28.75],[-50,-28.75]]});
    await route.fulfill({response,json:chunk});
  });
  const canvas=await ready(page);await play(page);
  await page.keyboard.down("w");
  await expect.poll(async()=>(await steps(page)).length,wait).toBeGreaterThan(0);
  await expect(canvas).toHaveAttribute("data-gait","idle",wait);
  const count=(await steps(page)).length, pos=await canvas.getAttribute("data-position");
  // Check contact at the near face, not an unrelated idle state.
  expect(Math.abs(Number(pos!.split(",")[2])-(-31.75-.34))).toBeLessThan(.06);
  await canvas.evaluate(el=>{
      const viewport=el as HTMLCanvasElement & {readonly telemetrySequence:number};
      const end=viewport.telemetrySequence+8;
      return new Promise<void>(resolve=>{
        function tick(){if(viewport.telemetrySequence>=end)resolve();else requestAnimationFrame(tick);}
        tick();
      });
    });
  expect(await canvas.getAttribute("data-position")).toBe(pos);
  expect(await steps(page)).toHaveLength(count);await page.keyboard.up("w");
});

test("continues walking when the device rejects AudioContext creation",async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,"AudioContext",{value:class {constructor(){throw Error("test audio unavailable");}}});
  });
  const canvas=await ready(page);
  await page.locator("#enter-world").click();
  await page.keyboard.down("w");await expect(canvas).toHaveAttribute("data-gait","walk",wait);
  await page.keyboard.up("w");expect((await engineFrame(page)).state).toBe("uninitialized");
});
