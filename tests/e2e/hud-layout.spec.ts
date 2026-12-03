import { expect, test, type Page } from "@playwright/test";

test.use({hasTouch: true, isMobile: true, viewport: {width: 740, height: 380}});

async function verifyDrivingLayout(page: Page, width: number, height: number) {
  await page.setViewportSize({width, height});
  const boxes = await page.evaluate(() => {
    const ids = ["drive-wheel", "drive-throttle", "drive-brake", "drive-horn",
      "drive-camera", "drive-exit", "drive-pause", "minimap-button", "dashboard"];
    return ids.map(id => {
      const r = document.getElementById(id)!.getBoundingClientRect();
      return {id, x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height};
    });
  });
  for (const [i, b] of boxes.entries()) {
    expect(b.x, b.id).toBeGreaterThanOrEqual(0);
    expect(b.y, b.id).toBeGreaterThanOrEqual(0);
    expect(b.right, b.id).toBeLessThanOrEqual(width + .1);
    expect(b.bottom, b.id).toBeLessThanOrEqual(height + .1);
    expect(Math.min(b.w, b.h), b.id).toBeGreaterThanOrEqual(40);
    for (const other of boxes.slice(i + 1)) {
      const separate = b.right <= other.x + .5 || other.right <= b.x + .5 ||
        b.bottom <= other.y + .5 || other.bottom <= b.y + .5;
      expect(separate, b.id + " / " + other.id).toBe(true);
    }
  }
}

test("keeps live touch targets separate across phone and tablet rotations with storage denied", async ({page}, info) => {
  test.setTimeout(180000);
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new DOMException("storage denied", "SecurityError"); },
  }));
  await page.goto("./?quality=mobile&mode=vehicle-trial");
  await page.locator("#enter-world").tap({timeout: 100000});
  for (const [w, h] of [[568,320], [844,390], [390,844], [768,1024], [1024,768]]) {
    await verifyDrivingLayout(page, w, h);
    if (w === 390) await page.screenshot({path: info.outputPath("portrait-phone.jpg"), quality: 82});
  }

  await page.locator("#drive-pause").tap();
  await page.locator("#open-settings").tap();
  await page.locator("#tab-control").tap();
  for (const id of ["driving-wheelSize", "driving-scale"]) await page.locator("#" + id).press("End");
  await page.locator("#tab-interface").tap();
  for (const id of ["hudSize", "mapSize", "dashSize"]) await page.locator("#" + id).press("End");
  await page.locator("#settings-close").tap();
  await page.locator("#enter-world").tap();
  await verifyDrivingLayout(page, 320, 568);
  await page.locator("#drive-camera").tap();
  await expect(page.locator("#viewport")).toHaveAttribute("data-car-view", "orbit");

  await page.locator("#drive-pause").tap();
  await page.locator("#open-settings").tap();
  await page.locator("#tab-interface").tap();
  await page.locator("#mapVisible").uncheck();
  await page.locator("#settings-close").tap();
  await page.locator("#enter-world").tap();
  await expect(page.locator("#minimap-button")).toBeHidden();
  await page.locator("#map-shortcut").tap();
  await page.locator("#map-close").tap();
  await expect(page.locator("#drive-controls")).toBeVisible();
});
