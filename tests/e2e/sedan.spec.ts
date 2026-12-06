import {writeFile} from "node:fs/promises";
import {observeEngine, engineFrame} from "./engine-probe";
import { expect, test, type Page } from "@playwright/test";

const pageErrors = new WeakMap<Page, string[]>();

test("drives the sprung sedan across a chunk seam, brakes, reverses and pauses", async ({ page }, info) => {
  // This continuous drive includes real audio recording and two full braking sequences.
  // Preserve the individual control-response deadlines on software-rendered CI.
  test.setTimeout(300_000);
  await observeEngine(page);
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("./?mode=vehicle-trial");
  const canvas = page.locator("#viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 95_000 });
  expect((await engineFrame(page)).state).toBe("uninitialized");
  await page.locator("#enter-world").click();
  await expect.poll(async()=>(await engineFrame(page)).rms,{timeout:20000}).toBeGreaterThan(.002);
  await expect.poll(async()=>(await engineFrame(page)).engineLoops).toBe(4);
  await page.evaluate(()=>window.audioProbe.record());
  const readNumber = async (key: string) => Number(await canvas.getAttribute(key));
  const x = async () => Number((await canvas.getAttribute("data-position"))?.split(",")[0]);

  await expect(page.locator("#dash-speed")).toHaveText("0");
  await expect(page.locator("#dash-rpm")).toHaveText("830 RPM");
  expect(await x()).toBeGreaterThan(0);
  const idleStart=(await engineFrame(page)).time;
  await expect.poll(async()=>(await engineFrame(page)).time-idleStart,{timeout:15000}).toBeGreaterThan(1.6);
  await page.keyboard.down("d");
  // The audio clock runs while the renderer compiles. Compare the response after
  // published game updates, independent of the host's rendering throughput.
  const steering = await canvas.evaluate(async el => {
    const c = el as HTMLCanvasElement & {readonly telemetrySequence:number};
    const deadline = c.telemetrySequence + 6;
    while (Number(c.dataset.carSteering) <= .25 && c.telemetrySequence < deadline) {
      await new Promise<void>(resolve => requestAnimationFrame(()=>resolve()));
    }
    return Number(c.dataset.carSteering);
  });
  expect(steering).toBeGreaterThan(.25);
  expect((await engineFrame(page)).effects).toEqual({});
  await page.keyboard.up("d");
  await page.keyboard.press("h",{delay:80});
  await expect.poll(async()=>(await engineFrame(page)).effects).not.toHaveProperty("effects/horn");
  await page.keyboard.down("h");
  await expect.poll(async()=>(await engineFrame(page)).effects["effects/horn"] ?? 0).toBeGreaterThan(.1);
  const hornAt=(await engineFrame(page)).time;
  await expect.poll(async()=>(await engineFrame(page)).time-hornAt).toBeGreaterThan(.7);
  await page.keyboard.up("h");
  await expect.poll(async()=>(await engineFrame(page)).effects).not.toHaveProperty("effects/horn");
  await page.keyboard.down("w");
  try {
    await expect.poll(() => readNumber("data-car-speed"), { timeout: 30_000 }).toBeGreaterThan(1);
    await expect.poll(x, { timeout: 70_000 }).toBeLessThan(-.5);
    await expect(canvas).toHaveAttribute("data-car-wheels", "4");
    await expect(page.locator("#dash-gear")).toHaveText(/D[2-5]/, {timeout:60000});
    await expect.poll(() => page.evaluate(() => {
      const rpm = document.querySelector("#viewport")!.getAttribute("data-car-rpm");
      return document.querySelector("#dash-rpm")!.textContent === rpm + " RPM"
        && Number(document.querySelector("#dash-speed")!.textContent) > 0;
    })).toBe(true);
    await expect.poll(()=>page.evaluate(()=>{
      const frames=window.audioProbe.history;
      const peakFirst=Math.max(0,...frames.filter(f=>f.gear==="1").map(f=>f.rpm));
      return frames.some(f=>f.gear==="2" && f.rpm<peakFirst-300 && f.rms>.001);
    }),{timeout:30000}).toBe(true);
  } finally {
    await page.keyboard.up("w");
  }
  // Leave the pedal released until the coasting mix has reached the output.
  const releaseTime=(await engineFrame(page)).time;
  await expect.poll(async()=>{
    const f=await engineFrame(page);
    return f.time-releaseTime>1.25 && f.speed>1 && f.rms>.001;
  },{timeout:15000}).toBe(true);
  await page.keyboard.down("Space");
  try {
    await expect.poll(async () => Math.abs(await readNumber("data-car-speed")), { timeout: 35_000 }).toBeLessThan(.22);
  } finally {
    await page.keyboard.up("Space");
  }
  await expect.poll(async()=>(await engineFrame(page)).rpm,{timeout:20000}).toBeLessThan(1000);
  await page.keyboard.down("s");
  await page.keyboard.down("a");
  try {
    // Read both values from one published physics sample. On a software
    // renderer the next sample can arrive after the default 5s assertion budget.
    await expect.poll(() => canvas.evaluate(node => {
      const speed = Number(node.getAttribute("data-car-speed"));
      const steering = Number(node.getAttribute("data-car-steering"));
      return speed < -.6 && steering < -.08;
    }), { timeout: 30_000 }).toBe(true);
    await expect(canvas).toHaveAttribute("data-car-gear", "-1");
    await expect(page.locator("#dash-gear")).toHaveText("R");
  } finally {
    await page.keyboard.up("a");
    await page.keyboard.up("s");
  }
  // Compare a low-speed service stop with the preceding forward emergency stop.
  await page.keyboard.down("s");
  await expect.poll(()=>readNumber("data-car-speed"),{timeout:30000}).toBeLessThan(-3);
  await page.keyboard.up("s");
  await page.keyboard.down("Space");
  await expect.poll(()=>readNumber("data-car-speed"),{timeout:30000}).toBeGreaterThan(-.16);
  await page.keyboard.up("Space");
  const audio=Buffer.from(await page.evaluate(()=>window.audioProbe.finish()),"base64");
  await writeFile(info.outputPath("sedan-drive.webm"),audio);
  const pcm=await page.evaluate(()=>window.audioProbe.pcm);
  expect(pcm.length).toBeGreaterThan(5);
  expect(pcm.reduce((count,block)=>count+block.clips,0)).toBe(0);
  await writeFile(info.outputPath("master-pcm.json"),JSON.stringify(pcm));
  const frames=await page.evaluate(()=>window.audioProbe.history);
  await writeFile(info.outputPath("engine-measurements.json"),JSON.stringify(frames));
  expect(frames.some(f=>f.gear==="2" && f.rms>.001)).toBe(true);
  expect(Math.max(...frames.map(f=>f.firingHz))).toBeGreaterThan(80);
  expect(Math.max(...frames.map(f=>f.peak))).toBeLessThan(.99);
  expect(frames.some(f=>f.speed>4 && f.effects["effects/road"]>.01 && f.effects["effects/wind"]>.001)).toBe(true);
  expect(frames.some(f=>f.effects["effects/brake"]>.001)).toBe(true);
  expect(frames.some(f=>f.speed < -.32 && f.effects["effects/brake"]>.001)).toBe(true);
  expect(frames.some(f=>f.speed > 5 && f.effects["effects/brake"]>.001 && f.effects["effects/scrub"]>.005)).toBe(true);
  expect(frames.some(f=>f.effects["effects/road"]>.01 && f.city["city/rooftop"]>.02 && f.engineLoops===4)).toBe(true);
  const starts=await page.evaluate(()=>window.audioProbe.starts);
  expect(starts.some(event=>event.clip==="effects/shift")).toBe(true);
  expect(starts.filter(event=>event.clip==="effects/horn")).toHaveLength(2);
  expect(frames.every(f=>f.vehicleLoops<=9 && f.allLoops<=12 && Object.keys(f.city).length<=3)).toBe(true);
  await writeFile(info.outputPath("audio-events.json"),JSON.stringify(starts));
  expect(frames.every(f=>f.graphs===1 && f.oscillators===1 && f.engineLoops===4)).toBe(true);
  expect(errors).toEqual([]);
});

// Playwright gives teardown its own deadline. Keep the driving and PCM assertions
// inside the driving session, then collect the WebGL screenshot and check disposal.
test.afterEach(async ({ page }, info) => {
  if (info.status !== "passed") return;
  const canvas = page.locator("#viewport");
  const x = async () => Number((await canvas.getAttribute("data-position"))?.split(",")[0]);
  await page.screenshot({ path: info.outputPath("2.2-sedan.jpg"), quality: 89 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#enter-world")).toBeVisible();
  const stopped = await x();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await x()).toBe(stopped);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect.poll(async()=>(await engineFrame(page)).state).toBe("closed");
  expect(await engineFrame(page)).toMatchObject({connectedNodes:0,allLoops:0,oscillators:0});
  expect(pageErrors.get(page)).toEqual([]);
});
