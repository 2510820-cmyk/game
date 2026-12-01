import { expect, test } from "@playwright/test";

test("drives the sprung sedan across a chunk seam, brakes, reverses and pauses", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("./?mode=vehicle-trial");
  const canvas = page.locator("#viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 95_000 });
  await page.locator("#enter-world").click();
  const readNumber = async (key: string) => Number(await canvas.getAttribute(key));
  const x = async () => Number((await canvas.getAttribute("data-position"))?.split(",")[0]);

  await expect(page.locator("#dash-speed")).toHaveText("0");
  await expect(page.locator("#dash-rpm")).toHaveText("830 RPM");
  expect(await x()).toBeGreaterThan(0);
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
  } finally {
    await page.keyboard.up("w");
  }
  await page.keyboard.down("Space");
  try {
    await expect.poll(async () => Math.abs(await readNumber("data-car-speed")), { timeout: 35_000 }).toBeLessThan(.22);
  } finally {
    await page.keyboard.up("Space");
  }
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
  await page.screenshot({ path: info.outputPath("2.2-sedan.jpg"), quality: 89 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#enter-world")).toBeVisible();
  const stopped = await x();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await x()).toBe(stopped);
  expect(errors).toEqual([]);
});
