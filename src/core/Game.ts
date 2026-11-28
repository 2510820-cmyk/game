import "@babylonjs/core/Collisions/collisionCoordinator";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { ExploreCamera } from "../camera/ExploreCamera";
import { ExploreInput } from "../input/ExploreInput";
import { configureLighting } from "../rendering/LightingSystem";
import { ChunkLoader } from "../world/ChunkLoader";
import { WorldManager } from "../world/WorldManager";

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element ${id}`);
  return node as T;
}

const directions = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];

export class Game {
  private readonly canvas = element<HTMLCanvasElement>("viewport");
  private readonly container = element("game");
  private readonly startButton = element<HTMLButtonElement>("enter-world");
  private readonly status = element("status");
  private readonly touch = element("touch");
  private engine?: Engine;
  private scene?: Scene;
  private world?: WorldManager;
  private explorer?: ExploreCamera;
  private input?: ExploreInput;
  private playing = false;
  private elapsedSinceTelemetry = 0;
  private readonly events = new AbortController();

  async start() {
    this.engine = new Engine(this.canvas, true, {
      stencil: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    const engine = this.engine;
    if (engine.webGLVersion < 2) throw new Error("WebGL 2 is required");
    const softwareRenderer = /SwiftShader|llvmpipe|softpipe/i.test(engine.getGlInfo().renderer);
    const touchDisplay = matchMedia("(pointer: coarse)").matches;
    const displayScale = Math.max(1, Math.min(2, devicePixelRatio / 1.4));
    engine.setHardwareScalingLevel(softwareRenderer ? Math.max(displayScale, 1.55) : displayScale);
    const worldLoader = new ChunkLoader();
    const manifest = await worldLoader.manifest();
    this.scene = new Scene(engine);
    const scene = this.scene;
    scene.collisionsEnabled = true;
    scene.skipPointerMovePicking = true;

    this.explorer = new ExploreCamera(scene, manifest);
    const explorer = this.explorer;
    const shadows = configureLighting(scene, softwareRenderer || touchDisplay ? 512 : 1024);
    this.world = new WorldManager(scene, manifest, worldLoader, shadows);
    const world = this.world;
    this.input = new ExploreInput(this.canvas, this.touch, () => this.pause(), () => {
      explorer.toggle();
      this.updateControls();
    });
    const input = this.input;

    window.addEventListener("resize", () => engine.resize(), { signal: this.events.signal });
    this.startButton.addEventListener("click", () => {
      this.playing = true;
      this.container.dataset.playing = "true";
      element("menu").hidden = true;
      input.start();
      this.updateControls();
    }, { signal: this.events.signal });

    await world.chunks.initialize(...manifest.spawn.position);
    const lastShadowPosition = new Vector3(Infinity, Infinity, Infinity);
    let lastShadowYaw = Infinity;
    let lastShadowPitch = Infinity;
    let lastRenderAt = 0;
    engine.runRenderLoop(() => {
      const now = performance.now();
      if (!this.playing && now - lastRenderAt < 140) return;
      lastRenderAt = now;
      const dt = Math.min(engine.getDeltaTime() / 1000, 0.10);
      if (this.playing) explorer.update(input, dt);
      const { position, rotation } = explorer.camera;
      if (Vector3.DistanceSquared(position, lastShadowPosition) > 0.09
          || Math.abs(rotation.y - lastShadowYaw) > 0.035
          || Math.abs(rotation.x - lastShadowPitch) > 0.035) {
        lastShadowPosition.copyFrom(position);
        lastShadowYaw = rotation.y;
        lastShadowPitch = rotation.x;
        shadows.getShadowMap()?.resetRefreshCounter();
      }
      scene.render();
      this.elapsedSinceTelemetry += dt;
      if (this.elapsedSinceTelemetry >= 0.12 && this.canvas.dataset.ready) {
        this.elapsedSinceTelemetry = 0;
        const p = explorer.camera.position;
        world.chunks.update(p.x, p.z, explorer.velocity.x, explorer.velocity.z);
        this.updateTelemetry();
      }
    });
    await scene.whenReadyAsync();
    engine.resize();
    shadows.getShadowMap()?.resetRefreshCounter();
    this.canvas.dataset.ready = "true";
    this.status.hidden = true;
    this.startButton.disabled = false;
    this.updateTelemetry();
  }

  private pause() {
    this.playing = false;
    this.explorer?.stop();
    this.input?.stop();
    this.container.dataset.playing = "false";
    element("menu").hidden = false;
    element("enter-label").textContent = "탐험 계속";
    this.startButton.focus({ preventScroll: true });
    this.updateControls();
  }

  private updateControls() {
    const touchDisplay = matchMedia("(pointer: coarse)").matches;
    const flying = this.explorer?.flying ?? false;
    element("reticle").hidden = !this.playing;
    element("hud").hidden = !this.playing;
    this.touch.hidden = !this.playing || !touchDisplay;
    element("mode").textContent = flying ? "자유 시점" : "도보 시점";
    element("altitude").hidden = !flying || touchDisplay;
    element("touch-altitude").hidden = !flying;
  }

  private updateTelemetry() {
    if (!this.explorer || !this.world) return;
    const camera = this.explorer.camera;
    const p = camera.position;
    this.canvas.dataset.position = [p.x, p.y, p.z].map(axis => axis.toFixed(2)).join(",");
    this.canvas.dataset.chunks = String(this.world.chunks.size);
    const angle = ((camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360;
    const heading = directions[Math.round(angle / 45) % directions.length];
    element("compass").textContent = `${heading} ${Math.round(angle) % 360}°`;
  }

  reportError(error: unknown) {
    this.dispose();
    console.error(error);
    this.status.hidden = false;
    this.status.dataset.state = "error";
    this.status.textContent = "도시를 불러오지 못했습니다. WebGL 2.0이 지원되는 브라우저에서 새로고침해 주세요.";
  }

  dispose() {
    this.events.abort();
    this.input?.dispose();
    this.world?.chunks.dispose();
    this.scene?.dispose();
    this.engine?.dispose();
  }
}
