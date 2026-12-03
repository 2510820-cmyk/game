import {expect,test} from "@playwright/test";
import {writeFile} from "node:fs/promises";

test("compares the same sedan view, measures draws and recovers from unavailable WebGPU",async({page},info)=>{
  test.setTimeout(180000);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error" && /shader|compil|validation/i.test(m.text()))errors.push(m.text());});
  await page.addInitScript(()=>Object.defineProperty(navigator,"gpu",{get:()=>undefined,configurable:true}));
  await page.goto("./lab.html?renderer=gpu&quality=low");
  await expect(page.locator("body")).toHaveAttribute("data-ready","WebGL 2",{timeout:90000});
  await expect(page.locator("#status")).toContainText("대체 경로");
  const canvas=page.locator("#scene"),stats=page.locator("#metrics");
  await page.locator("#before").click();
  await expect(stats).toHaveAttribute("data-sample",/.+/,{timeout:40000});
  const before=await canvas.screenshot({path:info.outputPath("before.png")});
  await page.locator("#after").click();
  await expect(page.locator("#after")).toHaveAttribute("aria-pressed","true");
  await page.getByLabel("주변 반사").check();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const after=await canvas.screenshot({path:info.outputPath("after.png")});
  expect(before.equals(after)).toBe(false);
  const sample=async()=>JSON.parse((await stats.getAttribute("data-sample"))!);
  const mobile=await sample();
  expect(mobile.drawCalls).toBeGreaterThan(0);
  await page.locator("#camera").selectOption({index:1});
  await canvas.screenshot({path:info.outputPath("paint.png")});
  await page.locator("#camera").selectOption({index:2});
  await canvas.screenshot({path:info.outputPath("street.png")});
  await page.locator("#preset").selectOption("ultra");
  await expect(stats).toHaveAttribute("data-sample",/ultra/,{timeout:90000});
  const pc=await sample();
  expect(pc.width).toBeGreaterThan(mobile.width);
  await writeFile(info.outputPath("comparison.json"),JSON.stringify({browser:page.context().browser()?.version(),mobile,pc,errors},null,2));
  expect(errors).toEqual([]);
});

test("runs the native backend selection and reports the resolved device path",async({page},info)=>{
  test.setTimeout(120000);
  await page.goto("./lab.html?renderer=gpu&quality=medium");
  await expect(page.locator("#metrics")).toHaveAttribute("data-sample",/.+/,{timeout:100000});
  const backend=await page.locator("body").getAttribute("data-ready");
  const reason=await page.locator("#status").textContent();
  if(backend==="WebGL 2")expect(reason).toContain("대체 경로");
  else expect(backend).toBe("WebGPU");
  await writeFile(info.outputPath("backend.json"),JSON.stringify({backend,reason:backend==="WebGPU"?null:reason,sample:JSON.parse((await page.locator("#metrics").getAttribute("data-sample"))!)},null,2));
});
