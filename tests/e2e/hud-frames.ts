import { writeFile } from "node:fs/promises";
import type { Page, TestInfo } from "@playwright/test";

/** Passive timing of the same frames used by the real input and screenshot tests. */
export async function measureHudFrames(page: Page) {
  const frames = await page.evaluateHandle(() => {
    const game = document.getElementById("game")!;
    const canvas = document.getElementById("viewport")!;
    const dialog = document.querySelector<HTMLDialogElement>("#drive-settings")!;
    const map = document.querySelector<HTMLDialogElement>("#large-map")!;
    const segments: { view: string; chunk: string; frameMs: number[] }[] = [];
    let last = 0, handle = 0;
    function observe(now: number) {
      const state = canvas.dataset;
      const view = dialog.open ? "settings/" + dialog.querySelector('[aria-pressed="true"]')?.id
        : map.open ? "map" : game.dataset.hud === "drive" ? "drive/" + state.carView : game.dataset.hud ?? "menu";
      const position = game.dataset.hud === "drive" ? state.carPosition : state.position;
      const [x, , z] = (position ?? "").split(",").map(Number);
      const chunk = Number.isFinite(z) ? Math.floor(x / 128) + "," + Math.floor(z / 128) : "";
      let segment = segments.at(-1);
      if (!segment || segment.view !== view || segment.chunk !== chunk) {
        segment = {view, chunk, frameMs: []};
        segments.push(segment);
      }
      if (last) segment.frameMs.push(Math.round((now - last) * 10) / 10);
      last = now;
      handle = requestAnimationFrame(observe);
    }
    handle = requestAnimationFrame(observe);
    return () => { cancelAnimationFrame(handle); return segments; };
  });
  return async (info: TestInfo) => {
    const segments = await frames.evaluate(finish => finish());
    await frames.dispose();
    await writeFile(info.outputPath("hud-frames.json"), JSON.stringify({
      browser: page.context().browser()?.version(), viewport: page.viewportSize(), segments,
    }));
  };
}
