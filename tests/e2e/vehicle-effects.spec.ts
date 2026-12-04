import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { observeEngine, engineFrame } from "./engine-probe";
import type { ChunkData, Point } from "../../src/world/types";

// Add a wall to the intercepted trial chunk only. The ordinary game loader,
// Havok building mesh, drivetrain and Web Audio output all run unmodified.
for (const [gap,clip,min,max] of [[.09,"tap",160,1000],[1.7,"bump",1000,4500],[23,"impact",4500,Infinity]] as const) {
  test(`plays one ${clip} for a physical wall strike and continuous contact`,async({page},info)=>{
    await page.setViewportSize({width:560,height:340});
    await observeEngine(page);
    const yaw=Math.atan2(-5.57,-2.13);
    const at=(side:number,forward:number):Point=>[
      7.13+Math.cos(yaw)*side+Math.sin(yaw)*forward,
      11.96-Math.sin(yaw)*side+Math.cos(yaw)*forward,
    ];
    const nose=4.65/2+gap;
    const footprint=[at(-5,nose),at(5,nose),at(5,nose+1),at(-5,nose+1)];
    const [x,z]=at(0,nose);
    const chunkId=Math.floor(x/128)+"_"+Math.floor(z/128);
    await page.route("**/world/chunks/"+chunkId+".json",async route=>{
      const response=await route.fetch();
      const chunk:ChunkData=await response.json();
      chunk.buildings.push({id:"test-contact-wall",dataSource:"authored",levels:1,height:3,heightSource:"estimated",footprint});
      await route.fulfill({response,json:chunk});
    });
    await page.goto("./?quality=mobile&mode=vehicle-trial");
    const canvas=page.locator("#viewport");
    await expect(canvas).toHaveAttribute("data-ready","true",{timeout:95000});
    await page.locator("#enter-world").click();
    await expect.poll(async()=>(await engineFrame(page)).engineLoops).toBe(4);
    await expect(canvas).toHaveAttribute("data-car-wheels","4");
    await page.keyboard.down("w");
    const impact=()=>canvas.getAttribute("data-car-impact");
    await expect.poll(impact,{timeout:85000}).toMatch(/^[1-9]\d*,[\d.]+,building$/);
    const initial=await impact();
    const impulse=Number(initial!.split(",")[1]);
    const shots=()=>page.evaluate(()=>window.audioProbe.starts.filter(s=>/^effects\/(tap|bump|impact)$/.test(s.clip)));
    await writeFile(info.outputPath("wall-strike.json"),JSON.stringify({gap,impulse,shots:await shots()}));
    expect(impulse).toBeGreaterThanOrEqual(min);
    expect(impulse).toBeLessThan(max);
    await expect.poll(shots).toEqual([{clip:"effects/"+clip,time:expect.any(Number),rate:1,gain:expect.closeTo(.50*(.17+.48*Math.min(1,impulse/11000)),3)}]);
    // Count published physics samples while the accelerator remains held into the wall.
    await canvas.evaluate(el=>{
      const viewport=el as HTMLCanvasElement & {readonly telemetrySequence:number};
      const end=viewport.telemetrySequence+12;
      return new Promise<void>(resolve=>{
        function tick(){if(viewport.telemetrySequence>=end)resolve();else requestAnimationFrame(tick);}
        tick();
      });
    });
    expect(await impact()).toBe(initial);
    expect(await shots()).toHaveLength(1);
    await page.keyboard.up("w");
  });
}
