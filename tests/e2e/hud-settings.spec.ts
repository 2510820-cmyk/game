import {measureHudFrames} from "./hud-frames";
import {expect,test} from "@playwright/test";

test.use({hasTouch:true,isMobile:true,viewport:{width:960,height:640}});
test("applies current-session graphics, HUD and camera preferences without relocating the sedan",async({page},info)=>{
  test.setTimeout(240000);
  await page.goto("./?quality=mobile&mode=vehicle-trial");
  const canvas=page.locator("#viewport"),menu=page.locator("#open-settings");
  await page.locator("#enter-world").tap({timeout:100000});
  const saveFrames=await measureHudFrames(page);
  await expect(page.locator("#dashboard")).toBeVisible();
  await page.screenshot({path:info.outputPath("tablet-drive.jpg"),quality:83});
  await page.locator("#drive-pause").tap();
  const origin=await canvas.getAttribute("data-car-position"),id=await canvas.getAttribute("data-car-id");
  const pageStart=await page.evaluate(()=>performance.timeOrigin);
  await menu.tap();
  await page.locator("#graphics-quality").selectOption("high");
  await page.locator("#shadow").selectOption("off");
  await page.locator("#fxaa").selectOption("on");
  await page.locator("#tone").uncheck();
  await page.locator("#resolution").press("ArrowLeft");
  await expect(canvas).toHaveAttribute("data-graphics",/^[\d.]+,0,1,0$/);
  await expect(canvas).toHaveAttribute("data-quality","high");
  expect(await page.evaluate(()=>performance.timeOrigin)).toBe(pageStart);
  for(const section of ["graphics","sound","camera","control","interface"]){
    await page.locator("#tab-"+section).tap();
    await expect(page.locator("#panel-"+section)).toBeVisible();
    if(section==="camera"){
      await page.locator("#defaultView").selectOption("bonnet");
      await page.locator("#viewAngle").press("ArrowRight");
    }
    await page.screenshot({path:info.outputPath(section+".jpg"),quality:82});
  }
  await page.locator("#mapVisible").uncheck();
  await page.locator("#dashVisible").uncheck();
  await page.locator("#debug").check();
  await page.locator("#restore-driving").tap();
  await page.locator("#reset-no").tap();
  await expect(page.locator("#dashVisible")).not.toBeChecked();
  expect(await canvas.getAttribute("data-car-position")).toBe(origin);
  expect(await canvas.getAttribute("data-car-id")).toBe(id);
  await page.locator("#settings-close").tap();
  await page.locator("#enter-world").tap();
  await expect(page.locator("#dashboard")).toBeHidden();
  await expect(page.locator("#performance-info")).toBeVisible();
  await page.locator("#map-shortcut").tap();
  await expect(page.locator("#map-canvas")).toBeVisible();
  await page.locator("#map-close").tap();
  await page.locator("#drive-exit").tap();
  await expect(canvas).toHaveAttribute("data-player-state","OnFoot",{timeout:35000});
  await page.locator("#enter-car").tap();
  await expect(canvas).toHaveAttribute("data-car-view","bonnet",{timeout:35000});
  await page.locator("#drive-pause").tap();await menu.tap();
  await page.locator("#restore-driving").tap();await page.locator("#reset-yes").tap();
  await expect(page.locator("#dashVisible")).toBeChecked();
  await expect(page.locator("#mapVisible")).toBeChecked();
  await expect(page.locator("#defaultView")).toHaveValue("chase");
  await page.locator("#settings-close").tap();await page.locator("#enter-world").tap();
  await expect(page.locator("#dashboard")).toBeVisible();
  await saveFrames(info);
});
