import { Game } from "./core/Game";
import "./ui/game.css";
import "./ui/driving.css";
import "./ui/instruments.css";

const game = new Game();
void game.start().catch(error => {
  const url = new URL(location.href);
  // Some adapters initialize, then lose the device during the first asset upload.
  // Start with a fresh canvas, audio context and physics world on the fallback.
  if (document.querySelector<HTMLCanvasElement>("#viewport")?.dataset.backend === "WebGPU"
      && url.searchParams.get("backend") !== "webgl2") {
    console.warn("WebGPU scene initialization failed. Restarting with WebGL 2.", error);
    url.searchParams.set("backend", "webgl2");
    location.replace(url.href);
    return;
  }
  game.reportError(error);
});
import.meta.hot?.dispose(() => game.dispose());
