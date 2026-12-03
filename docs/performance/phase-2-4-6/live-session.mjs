// Run from the repository root after building Vite with /game/ as its base.
import {chromium} from "@playwright/test";
import {preview} from "vite";
import {writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";
import {observeEngine} from "../../../tests/e2e/engine-probe.ts";

const destination=process.argv[2];
if (!destination) throw Error("Supply an output JSON path");
const server=await preview({base:"/game/",preview:{host:"127.0.0.1",port:4199,strictPort:true}});
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:640,height:384},deviceScaleFactor:1});
  await observeEngine(page);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("http://127.0.0.1:4199/game/?quality=mobile&mode=vehicle-trial");
  await page.locator("#enter-world").click({timeout:100000});
  const cdp=await page.context().newCDPSession(page);
  const samples=[];
  const start=Date.now();
  async function sample(stage) {
    await cdp.send("HeapProfiler.collectGarbage");
    const snapshot=await page.evaluate(()=>{
      const canvas=document.querySelector("#viewport");
      const audio=window.audioProbe.read();
      return {dom:document.querySelectorAll("*").length,canvases:document.querySelectorAll("canvas").length,
        models:canvas.dataset.renderResources,bodies:canvas.dataset.carBodies,pose:canvas.dataset.carPosition,
        speed:canvas.dataset.carSpeed,view:canvas.dataset.carView,audioState:audio.state,
        audioNodes:audio.connectedNodes,contexts:audio.graphs,loops:audio.allLoops};
    });
    samples.push({stage,elapsedSec:(Date.now()-start)/1000,...await cdp.send("Memory.getDOMCounters"),
      heapBytes:(await cdp.send("Runtime.getHeapUsage")).usedSize,...snapshot});
    await writeFile(destination,JSON.stringify({browser:browser.version(),renderer:"ANGLE / SwiftShader",viewport:page.viewportSize(),errors,samples},null,2)+"\n");
    console.log(stage,snapshot.view,snapshot.audioNodes);
  }
  await sample("start");
  for(let i=0;i<8;i++){
    const turn=i%2?"a":"d";
    await page.keyboard.down("w");
    await wait(17000);
    await page.keyboard.down(turn);
    await wait(11000);
    await page.keyboard.up(turn);
    await page.keyboard.press("c");
    await wait(17000);
    await page.keyboard.up("w");
    await page.keyboard.down("Space");
    await wait(10000);
    await page.keyboard.up("Space");
    await sample("stopped-"+(i+1));
    await page.keyboard.press("m");
    await page.locator("#map-settings").click();
    await page.locator("#tab-sound").click();
    await page.locator("#audio-ui").press(i%2?"ArrowRight":"ArrowLeft");
    await page.locator("#settings-close").click();
    await page.locator("#map-close").click();
    await wait(12000);
    await sample("resumed-"+(i+1));
  }
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pagehide")));
  await page.waitForFunction(()=>window.audioProbe.read().state==="closed");
  await sample("shutdown");
  await cdp.detach();
} finally {
  await browser?.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
