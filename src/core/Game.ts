import { Engine } from "@babylonjs/core/Engines/engine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { FxaaPostProcess } from "@babylonjs/core/PostProcesses/fxaaPostProcess";
import { Scene } from "@babylonjs/core/scene";
import { viewLabels } from "../camera/VehicleCamera";
import { ExploreCamera } from "../camera/ExploreCamera";
import { ExploreInput } from "../input/ExploreInput";
import { contactShadow } from "../rendering/ContactShadow";
import { PlayerAvatar } from "../player/PlayerAvatar";
import { EYE_HEIGHT } from "../player/PlayerMovement";
import { configureLighting } from "../rendering/LightingSystem";
import { configureGraphics, graphicsPreset, isGraphicsTier } from "../rendering/GraphicsQuality";
import { loadSkyline } from "../rendering/Skyline";
import { ChunkLoader } from "../world/ChunkLoader";
import { WorldManager } from "../world/WorldManager";
import type { VehicleTrial } from "../vehicles/VehicleTrial";

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element ${id}`);
  return node as T;
}

const directions = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
const cameraLabels = { third: "3인칭 시점", first: "1인칭 시점", fly: "자유 시점" };

export class Game {
  private physics?: import("../physics/PhysicsWorld").PhysicsWorld;
  private trial?: VehicleTrial;
  private readonly canvas = element<HTMLCanvasElement>("viewport");
  private readonly container = element("game");
  private readonly startButton = element<HTMLButtonElement>("enter-world");
  private readonly status = element("status");
  private readonly touch = element("touch");
  private engine?: Engine;
  private scene?: Scene;
  private world?: WorldManager;
  private explorer?: ExploreCamera;
  private feet?: ReturnType<typeof contactShadow>;
  private avatar?: PlayerAvatar;
  private input?: ExploreInput;
  private skyline?: Awaited<ReturnType<typeof loadSkyline>>;
  private playing = false;
  private elapsedSinceTelemetry = 0;
  private readonly events = new AbortController();

  async start() {
    const touchDisplay = matchMedia("(pointer: coarse)").matches;
    const currentUrl = new URL(window.location.href);
    const driving = currentUrl.searchParams.get("mode") === "vehicle-trial";
    const otherMode = new URL(currentUrl);
    if (driving) otherMode.searchParams.delete("mode");
    else otherMode.searchParams.set("mode", "vehicle-trial");
    element<HTMLAnchorElement>("switch-trial").href = otherMode.href;
    if (driving) {
      element("switch-trial").textContent = "도보 탐험";
      element("enter-label").textContent = "시운전 시작";
      element("menu").querySelector("p")!.textContent = "W 가속 · S 제동 및 후진 · A/D 조향 · Space 정지";
      element("controls").hidden = true;
    }
    const requested = currentUrl.searchParams.get("quality");
    const quality = graphicsPreset(isGraphicsTier(requested) ? requested : touchDisplay ? "mobile" : "balanced");
    const selector = element<HTMLSelectElement>("graphics-quality");
    selector.value = quality.tier;
    selector.addEventListener("change", () => {
      if (!isGraphicsTier(selector.value) || selector.value === quality.tier) return;
      currentUrl.searchParams.set("quality", selector.value);
      window.location.replace(currentUrl.toString());
    }, { signal: this.events.signal });
    this.canvas.dataset.quality = quality.tier;

    this.engine = new Engine(this.canvas, true, {
      stencil: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    const engine = this.engine;
    if (engine.webGLVersion < 2) throw new Error("WebGL 2 is required");
    const softwareRenderer = /SwiftShader|llvmpipe|softpipe/i.test(engine.getGlInfo().renderer);
    const displayScale = Math.max(quality.scale, Math.min(2, devicePixelRatio / quality.dpi));
    engine.setHardwareScalingLevel(softwareRenderer ? Math.max(displayScale, quality.softwareScale) : displayScale);
    const worldLoader = new ChunkLoader();
    const manifest = await worldLoader.manifest();
    this.scene = new Scene(engine);
    const scene = this.scene;
    const { PhysicsWorld } = await import("../physics/PhysicsWorld");
    this.physics = await PhysicsWorld.create(scene);
    const bounds = manifest.bounds;
    this.physics.box("district-road-foundation", new Vector3((bounds.minX + bounds.maxX) / 2, -0.51, (bounds.minZ + bounds.maxZ) / 2),
      new Vector3(bounds.maxX - bounds.minX, 1, bounds.maxZ - bounds.minZ));
    this.canvas.dataset.physics = this.physics.engine.getPhysicsPluginName();
    configureGraphics(scene, quality);
    scene.collisionsEnabled = true;
    scene.skipPointerMovePicking = true;

    this.explorer = new ExploreCamera(scene, manifest);
    const explorer = this.explorer;
    const shadows = configureLighting(scene, quality, softwareRenderer);
    if (quality.postProcess) new FxaaPostProcess("high-quality-fxaa", 1, explorer.camera);
    const skyline = loadSkyline(scene, quality.skylineRadius, this.events.signal).then(view => {
      if (this.events.signal.aborted) view.dispose();
      else this.skyline = view;
    }).catch(error => {
      if (!this.events.signal.aborted) console.warn("Skyline unavailable", error);
    });
    if (driving) {
      const { VehicleTrial } = await import("../vehicles/VehicleTrial");
      this.trial = await VehicleTrial.create(this.physics, shadows);
    }
    this.world = new WorldManager(scene, manifest, worldLoader, shadows, driving ? this.physics : undefined);
    const world = this.world;
    this.input = new ExploreInput(this.canvas, this.touch, () => this.pause(), () => {
      if (this.trial) this.trial.camera.cycle();
      else explorer.toggle();
      this.updateAvatar(0);
      this.updateControls();
      this.updateTelemetry();
      shadows.getShadowMap()?.resetRefreshCounter();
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

    const start = this.trial?.car.root.position;
    await world.chunks.initialize(start?.x ?? manifest.spawn.position[0], start?.z ?? manifest.spawn.position[1]);
    explorer.initialize();
    [this.avatar] = await Promise.all([driving ? undefined : PlayerAvatar.load(scene), world.readyAssets(), skyline]);
    if (this.avatar) {
      for (const mesh of this.avatar.meshes) shadows.addShadowCaster(mesh, false);
      this.feet = contactShadow(scene, "foot-contact", 0.78, 0.98);
    }
    this.updateAvatar(0);
    this.trial?.present(explorer.camera);

    const lastShadowPosition = new Vector3(Infinity, Infinity, Infinity);
    let lastShadowYaw = Infinity;
    let lastShadowPitch = Infinity;
    let lastRenderAt = 0;
    engine.runRenderLoop(() => {
      const now = performance.now();
      if (!this.playing && now - lastRenderAt < 140) return;
      lastRenderAt = now;
      const elapsed = engine.getDeltaTime() / 1000;
      const dt = Math.min(elapsed, 0.10);
      if (this.playing && this.trial) {
        this.trial.advance(dt, input.keys);
        this.trial.present(explorer.camera, dt, input.consumeLook());
      } else if (this.playing) {
        this.physics!.advance(dt);
        // Flight uses a swept collision move. Give it a bounded travel interval
        // even when WebGL software rendering takes several hundred milliseconds.
        explorer.update(input, explorer.flying ? Math.min(elapsed, 0.4) : dt);
        this.updateAvatar(dt);
      }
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
        const p = this.trial?.car.root.position ?? explorer.anchor;
        const v = this.trial?.car.velocity ?? explorer.velocity;
        world.chunks.update(p.x, p.z, v.x, v.z);
        this.updateTelemetry();
      }
    });
    await scene.whenReadyAsync();
    engine.resize();
    shadows.getShadowMap()?.resetRefreshCounter();
    this.canvas.dataset.avatarReady = String(!!this.avatar);
    this.canvas.dataset.ready = "true";
    this.status.hidden = true;
    this.startButton.disabled = false;
    this.updateTelemetry();
  }

  private pause() {
    this.playing = false;
    this.explorer?.stop();
    this.updateAvatar(0);
    this.input?.stop();
    this.updateTelemetry();
    this.container.dataset.playing = "false";
    element("menu").hidden = false;
    element("enter-label").textContent = this.trial ? "시운전 계속" : "탐험 계속";
    this.startButton.focus({ preventScroll: true });
    this.updateControls();
  }

  private updateControls() {
    const touchDisplay = matchMedia("(pointer: coarse)").matches;
    const flying = this.explorer?.flying ?? false;
    element("reticle").hidden = !this.playing || !!this.trial;
    element("hud").hidden = !this.playing;
    this.touch.hidden = !this.playing || !touchDisplay;
    element("mode").textContent = this.trial ? viewLabels[this.trial.camera.mode] : cameraLabels[this.explorer?.mode ?? "third"];
    element("altitude").hidden = !flying || touchDisplay;
    element("touch-altitude").hidden = !flying;
    element("touch-jump").hidden = flying;
    if (this.trial) {
      element("touch-jump").querySelector("button")!.textContent = "제동";

      this.touch.querySelector<HTMLButtonElement>('[data-key="ShiftLeft"]')!.hidden = true;
    }
  }

  private updateTelemetry() {
    if (!this.explorer || !this.world) return;
    const camera = this.explorer.camera;
    const car = this.trial?.car;
    const p = car?.root.position ?? this.explorer.anchor;
    const eyeY = car || this.explorer.flying ? p.y : p.y + EYE_HEIGHT;
    if (car) {
      this.canvas.dataset.carView = this.trial!.camera.mode;
      this.canvas.dataset.carCameraYaw = this.trial!.camera.yaw.toFixed(4);
      this.canvas.dataset.carSpeed = car.speed.toFixed(3);
      this.canvas.dataset.carGear = String(car.gearNumber);
      this.canvas.dataset.carWheels = String(car.groundedWheels);
      this.canvas.dataset.carSteering = car.steering.toFixed(3);
      this.canvas.dataset.carRpm = car.rpm.toFixed(0);
    }
    this.canvas.dataset.position = [p.x, eyeY, p.z].map(axis => axis.toFixed(2)).join(",");
    this.canvas.dataset.camera = camera.position.asArray().map(axis => axis.toFixed(2)).join(",");
    this.canvas.dataset.speed = this.explorer.player.speed.toFixed(2);
    this.canvas.dataset.grounded = String(this.explorer.player.grounded);
    this.canvas.dataset.gait = this.explorer.player.gait;
    this.canvas.dataset.chunks = String(this.world.chunks.size);
    const { loadedModels, activeInstances, failedModels } = this.world.assetStats;
    this.canvas.dataset.models = String(loadedModels);
    this.canvas.dataset.instances = String(activeInstances);
    this.canvas.dataset.assetFailures = String(failedModels);
    this.canvas.dataset.skyline = this.skyline ? "ready" : "fallback";
    const angle = ((camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360;
    const heading = directions[Math.round(angle / 45) % directions.length];
    element("compass").textContent = `${heading} ${Math.round(angle) % 360}°`;
  }

  private updateAvatar(dt: number) {
    if (!this.avatar || !this.explorer) return;
    const { player, mode } = this.explorer;
    if (this.feet) {
      this.feet.mesh.setEnabled(mode === "third");
      this.feet.mesh.position.set(player.position.x, player.groundY + 0.012, player.position.z);
      this.feet.mesh.rotation.y = player.yaw;
      this.feet.setOpacity(0.34 / (1 + 3 * Math.max(0, player.position.y - player.groundY)));
    }
    this.avatar.setVisible(mode === "third");
    this.avatar.update(player.position, player.yaw, player.speed, dt);
  }

  reportError(error: unknown) {
    this.dispose();
    console.error(error);
    this.status.hidden = false;
    this.status.dataset.state = "error";
    this.status.textContent = error instanceof Error && /^(차량 물리|시운전 차량)/.test(error.message)
      ? error.message : "도시를 불러오지 못했습니다. WebGL 2.0이 지원되는 브라우저에서 새로고침해 주세요.";
  }

  dispose() {
    this.events.abort();
    this.input?.dispose();
    this.feet?.dispose();
    this.avatar?.dispose();
    this.explorer?.dispose();
    this.world?.dispose();
    this.trial?.dispose();
    this.physics?.dispose();
    this.skyline?.dispose();
    this.scene?.dispose();
    this.engine?.dispose();
  }
}
