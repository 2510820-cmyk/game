import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";

test("changes the light over a fixed parked car and drives on the WebGL fallback",async({page}, info)=>{
  test.setTimeout(210000);
  const errors: string[] = [];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error" && /shader|compil|validation/i.test(message.text()))errors.push(message.text());});
  await page.addInitScript(()=>Object.defineProperty(navigator,"gpu",{configurable:true,get:()=>undefined}));
  await page.goto("./?mode=vehicle-trial&quality=mobile&backend=webgpu");
  const canvas = page.locator("#viewport");
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:100000});
  await expect(canvas).toHaveAttribute("data-backend","WebGL 2");
  await expect(canvas).toHaveAttribute("data-side-mirrors","2");
  await page.locator("#enter-world").click();
  await page.locator("#drive-pause").click();
  const position = await canvas.getAttribute("data-car-position");
  const captures: Buffer[] = [];
  for(const period of ["day","sunset","night"]){
    await page.locator("#open-settings").click();
    await page.locator("#period").selectOption(period);
    await page.locator("#wet").setChecked(period !== "day");
    await page.locator("#settings-close").click();
    await expect(canvas).toHaveAttribute("data-period",period);
    expect(await canvas.getAttribute("data-car-position")).toBe(position);
    captures.push(await canvas.screenshot({path:info.outputPath(period+".jpg"),quality:90,
      style:"#menu, #hud, #map-shortcut, #touch, #drive-controls {visibility:hidden!important}"}));
  }
  expect(captures[0].equals(captures[1])).toBe(false);
  expect(captures[1].equals(captures[2])).toBe(false);
  await page.locator("#enter-world").click();
  await page.keyboard.down("w");
  try {await expect.poll(async()=>Number(await canvas.getAttribute("data-car-speed")),{timeout:35000}).toBeGreaterThan(2);}
  finally {await page.keyboard.up("w");}
  await page.screenshot({path:info.outputPath("drive.jpg"),quality:88});
  await writeFile(info.outputPath("lighting.json"),JSON.stringify({position,backend:await canvas.getAttribute("data-backend"),
    speed:await canvas.getAttribute("data-car-speed"),mirrors:await canvas.getAttribute("data-side-mirrors"),errors},null,2));
  expect(errors).toEqual([]);
});
