import {observeMap} from "./map-observer";
import {expect,test} from "@playwright/test";

test.use({hasTouch:true,isMobile:true,viewport:{width:740,height:380}});

test("opens the surveyed district, isolates input and restores the saved map orientation",async({page},info)=>{
  test.setTimeout(210000);
  await observeMap(page);
  await page.goto("./?quality=mobile");
  const canvas=page.locator("#viewport"), map=page.locator("#large-map"), mini=page.locator("#minimap-button");
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:95000});
  await page.locator("#enter-world").tap();
  await expect(mini).toBeVisible();
  const snapshot=()=>page.locator("#minimap").getAttribute("data-draw-matrix");
  await expect(page.locator("#map-place")).not.toHaveText("강남역 일대",{timeout:15000});
  const before=await snapshot();
  await page.keyboard.down("w");
  await expect.poll(snapshot,{timeout:15000}).not.toBe(before);
  await page.keyboard.up("w");
  // The painted world-to-screen transform must put the moving walker at the center.
  await expect.poll(() => page.evaluate(() => {
    const mini = document.querySelector<HTMLCanvasElement>("#minimap")!;
    const [a,b,c,d,e,f] = mini.dataset.drawMatrix!.split(",").map(Number);
    const [x,,z] = document.querySelector<HTMLElement>("#viewport")!.dataset.position!.split(",").map(Number);
    return Math.hypot(a*x+c*z+e-mini.clientWidth/2,b*x+d*z+f-mini.clientHeight/2);
  })).toBeLessThan(.05);
  const nodeCount=()=>page.locator("#game *").count();
  const nodes=await nodeCount();
  for(let i=0;i<3;i++) {
    await mini.tap();
    await expect(map).toBeVisible();
    await expect(page.locator("#map-out")).toBeDisabled();
    const position=await canvas.getAttribute("data-position");
    await page.keyboard.down("w"); await page.keyboard.press("c"); await page.keyboard.press("f");
    const full=()=>page.locator("#map-canvas").getAttribute("data-draw-matrix");
    const overview=await full();
    if (i === 0) {
      await page.screenshot({path:info.outputPath("district.jpg"),quality:90});
      await page.setViewportSize({width:380,height:740});
      await expect.poll(full).not.toBe(overview);
      await expect.poll(() => page.locator("#map-canvas").evaluate(element => {
        const canvas = element as HTMLCanvasElement;
        const scale = Math.min(2, devicePixelRatio);
        return canvas.width === Math.round(canvas.clientWidth * scale)
          && canvas.height === Math.round(canvas.clientHeight * scale);
      })).toBe(true);
      await page.setViewportSize({width:740,height:380});
      await expect.poll(full).toBe(overview);
    }
    await page.locator("#map-in").tap();
    await expect.poll(full).not.toBe(overview);
    await expect(page.locator("#map-out")).toBeEnabled();
    await page.locator("#map-out").tap();
    await expect(page.locator("#map-out")).toBeDisabled();
    expect(await canvas.getAttribute("data-position")).toBe(position);
    await expect(canvas).toHaveAttribute("data-player-state","OnFoot");
    await expect(page.locator("#mode")).toHaveText("3인칭 시점");
    await page.keyboard.up("w"); await page.locator("#map-close").tap();
    await expect(map).toBeHidden();
  }
  expect(await nodeCount()).toBe(nodes);
  const heading=await snapshot();
  await page.keyboard.press("Escape");
  await page.locator("#open-settings").tap();
  await page.locator("#tab-interface").tap();
  await page.locator("#map-orientation").selectOption("north");
  await page.getByRole("button",{name:"닫기",exact:true}).tap();
  await page.locator("#enter-world").tap();
  await expect.poll(snapshot).not.toBe(heading);
  await expect.poll(async () => {
    const [a,b,c,d] = (await snapshot())!.split(",").map(Number);
    return a > 0 && d < 0 && b === 0 && c === 0;
  }).toBe(true);
  await page.reload(); await expect(canvas).toHaveAttribute("data-ready","true",{timeout:95000});
  await page.locator("#open-settings").tap();
  await page.locator("#tab-interface").tap();
  await expect(page.locator("#map-orientation")).toHaveValue("north");
  await page.locator("#restore-driving").tap();
  await page.locator("#reset-yes").tap();
  await expect(page.locator("#map-orientation")).toHaveValue("heading");
});
