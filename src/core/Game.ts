import { PerformanceHud } from "../ui/PerformanceHud";
import { SurveyDrone } from "../camera/SurveyDrone";
import { PilotProfiler } from "../rendering/PilotProfiler";
import { vehicleDefinition } from "../vehicles/VehicleDefinition";
import { DistrictAcoustics } from "../audio/DistrictAcoustics";
import { bindAudioSettings } from "../audio/AudioSettings";
import { RoadSurface } from "../audio/RoadSound";
import { GameAudio } from "../audio/GameAudio";
import { openBackend } from "../lab/backend";
import { applyRoadWater } from "../rendering/WetRoad";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { LiveGraphics } from "../rendering/LiveGraphics";
import { bindPreferences, initialPreferences, type Preferences } from "../ui/Preferences";
import { Scene } from "@babylonjs/core/scene";
import { DistrictMap } from "../ui/DistrictMap";
import { hudMode } from "../ui/HudMode";
import { Dashboard } from "../ui/Dashboard";
import { viewLabels } from "../camera/VehicleCamera";
import { ExploreCamera } from "../camera/ExploreCamera";
import { bindSettings } from "../input/DrivingSettings";
import { HornInput } from "../input/HornInput";
import { DriveTouch } from "../input/DriveTouch";
import { ExploreInput } from "../input/ExploreInput";
import { contactShadow } from "../rendering/ContactShadow";
import { PlayerAvatar } from "../player/PlayerAvatar";
import { EYE_HEIGHT } from "../player/PlayerMovement";
import { configureLighting } from "../rendering/LightingSystem";
import { configureGraphics, graphicsPreset, mobileGraphics } from "../rendering/GraphicsQuality";
import { loadSkyline } from "../rendering/Skyline";
import { ChunkLoader } from "../world/ChunkLoader";
import { WorldManager } from "../world/WorldManager";
import { VehicleInteraction } from "../player/VehicleInteraction";
import { movementAxes } from "../player/PlayerMovement";
import type { DrivingVehicle } from "../vehicles/DrivingVehicle";

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element ${id}`);
  return node as T;
}

const directions = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
const cameraLabels = { third: "3인칭 시점", first: "1인칭 시점", fly: "자유 시점" };

export class Game {
  private district?:DistrictAcoustics;
  private horn?: HornInput;
  private physics?: import("../physics/PhysicsWorld").PhysicsWorld;
  private vehicle?: DrivingVehicle;
  private interaction?: VehicleInteraction;
  private get seated() { return this.interaction?.seated ?? false; }
  private canvas = element<HTMLCanvasElement>("viewport");
  private readonly container = element("game");
  private readonly startButton = element<HTMLButtonElement>("enter-world");
  private readonly status = element("status");
  private readonly touch = element("touch");
  private engine?: AbstractEngine;
  private preferences?:Preferences;
  private graphics?:LiveGraphics;
  private scene?: Scene;
  private world?: WorldManager;
  private drone?: SurveyDrone;
  private profiler?: PilotProfiler;
  private explorer?: ExploreCamera;
  private feet?: ReturnType<typeof contactShadow>;
  private avatar?: PlayerAvatar;
  private input?: ExploreInput;
  private driveTouch?: DriveTouch;
  private skyline?: Awaited<ReturnType<typeof loadSkyline>>;
  private readonly definition = vehicleDefinition(new URLSearchParams(location.search).get("vehicle"));
  private readonly audio = new GameAudio(this.definition.audio);
  private map?: DistrictMap;
  private readonly dash = new Dashboard();
  private playing = false;
  private elapsedSinceTelemetry = 0;
  private telemetrySequence=0;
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
      element("start-hint").textContent = "W 가속 · S 제동 및 후진 · A/D 조향 · Space 정지";
      element("controls").hidden = true;
    }
    const requested = currentUrl.searchParams.get("quality");
    const defaultTier=touchDisplay?"mobile":"balanced";
    const prefs=this.preferences=initialPreferences(defaultTier,requested);
    const westApproach = driving && currentUrl.searchParams.get("route") === "seocho";
    if (westApproach && currentUrl.searchParams.get("light") === "afternoon") prefs.period = "afternoon";
    const quality=graphicsPreset(prefs.tier);

    const preferGPU = currentUrl.searchParams.get("backend") === "webgpu" ||
      (prefs.tier === "ultra" && !currentUrl.searchParams.has("backend"));
    const backend = await openBackend(this.canvas, preferGPU, prefs.tier === "ultra" ? 24 : 20);
    this.canvas = backend.canvas;
    const engine = this.engine = backend.engine;
    this.canvas.dataset.backend = backend.backend;
    this.canvas.dataset.backendFallback = backend.reason;
    const renderer = engine instanceof Engine ? engine.getGlInfo().renderer : (engine as WebGPUEngine).getInfo().renderer;
    const softwareRenderer = /SwiftShader|llvmpipe|softpipe/i.test(renderer);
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
    Object.defineProperty(this.canvas,"telemetrySequence",{configurable:true,get:()=>this.telemetrySequence});
    this.canvas.dataset.physics = this.physics.engine.getPhysicsPluginName();
    configureGraphics(scene, quality);
    scene.collisionsEnabled = true;
    scene.skipPointerMovePicking = true;

    this.explorer = new ExploreCamera(scene, manifest);
    const explorer = this.explorer;
    const lighting = configureLighting(scene, quality, softwareRenderer, westApproach);
    const { shadows } = lighting;
    this.graphics=new LiveGraphics(engine,scene,explorer.camera,shadows,softwareRenderer);
    const skyline = loadSkyline(scene, quality.skylineRadius, this.events.signal).then(view => {
      if (this.events.signal.aborted) view.dispose();
      else {this.skyline = view;view.setRadius(graphicsPreset(prefs.tier).skylineRadius*prefs.distance);}
    }).catch(error => {
      if (!this.events.signal.aborted) console.warn("Skyline unavailable", error);
    });
    const { DrivingVehicle } = await import("../vehicles/DrivingVehicle");
    this.vehicle = await DrivingVehicle.create(this.physics, shadows, driving,this.definition,mobileGraphics(prefs.tier) || prefs.tier === "balanced",westApproach);
    const vehicle = this.vehicle;
    lighting.mountHeadlamps(vehicle.view);
    this.world = new WorldManager(scene, manifest, worldLoader, shadows, this.physics);
    const world = this.world;
    world.life.period=prefs.period;
    this.canvas.dataset.citySeed=String(world.life.seed);
    const district=this.district=new DistrictAcoustics(world.chunks.loadedData,manifest.chunkSize);
    const surface = new RoadSurface(world.chunks.loadedData, manifest.chunkSize);
    this.interaction = new VehicleInteraction(vehicle, explorer, world.chunks, bounds, driving);
    const interaction = this.interaction;
    const drone = this.drone = new SurveyDrone(explorer.camera,bounds,this.canvas,this.events.signal);
    const cycle = () => {
      if (drone.active) return;
      this.input?.consumeLook();
      this.audio.cue();
      if (interaction.state === "Driving") interaction.camera.cycle();
      else if (interaction.state === "OnFoot") explorer.toggle();
      this.updateAvatar(0);
      this.updateControls();
      this.updateTelemetry();
      shadows.getShadowMap()?.resetRefreshCounter();
    };
    bindAudioSettings(settings=>this.audio.setSettings(settings),this.events.signal);
    const settings=bindSettings(this.container,this.events.signal);
    bindPreferences(prefs,defaultTier,key=>{
      interaction.camera.preferred=prefs.defaultView;
      interaction.camera.chaseDistance=prefs.chaseDistance;interaction.camera.orbitDistance=prefs.orbitDistance;
      interaction.camera.fovScale=prefs.viewAngle;
      if(["all","tier","resolution","distance","fxaa","tone","shadow"].includes(key)){
        const preset=graphicsPreset(prefs.tier);
        this.canvas.dataset.graphics=this.graphics!.apply(prefs);
        this.canvas.dataset.quality=prefs.tier;
        this.skyline?.setRadius(preset.skylineRadius*prefs.distance);
        world.chunks.detailDistance=preset.detailDistance*prefs.distance;
        if(key==="tier" || (key==="all" && currentUrl.searchParams.has("quality"))){
          currentUrl.searchParams.set("quality",prefs.tier);
          try{history.replaceState(null,"",currentUrl);}catch{/* Embedded sessions may restrict history. */}
        }
      }
      if (key === "all" || key === "wet") applyRoadWater(scene, prefs.wet);
      const style=this.container.style;
      style.setProperty("--map-scale",String(prefs.hudSize*prefs.mapSize));
      style.setProperty("--map-opacity",String(prefs.hudOpacity*prefs.mapOpacity));
      style.setProperty("--dash-scale",String(prefs.hudSize*prefs.dashSize));
      style.setProperty("--dash-opacity",String(prefs.hudOpacity*prefs.dashOpacity));
      style.setProperty("--hud-scale",String(prefs.hudSize));style.setProperty("--hud-opacity",String(prefs.hudOpacity));
      this.container.dataset.mapHidden=String(!prefs.mapVisible);
      this.container.dataset.dashHidden=String(!prefs.dashVisible);
      element("map-shortcut").hidden=prefs.mapVisible;
      element("performance-info").hidden=!prefs.debug || !this.playing;
    },this.events.signal);
    this.driveTouch = new DriveTouch(element("drive-controls"), this.events.signal);
    this.horn = new HornInput(element<HTMLButtonElement>("drive-horn"),
      () => this.playing && !this.map?.sheet.open && interaction.state === "Driving",
      held => this.audio.horn(held), this.events.signal);
    this.input = new ExploreInput(this.canvas, this.touch, () => this.pause(), cycle);
    this.map = new DistrictMap(bounds, manifest.chunkSize, world.chunks.loadedData, () => {
      if (!this.playing || drone.active || this.map!.sheet.open) return;
      this.input!.stop();
      this.clearInputs();
      this.audio.pause();
      this.map!.open();
      this.updateControls();
      this.updateTelemetry();
    }, () => {
      this.clearInputs();
      if (this.playing && !document.hidden) { this.audio.resume(); this.input!.start(); }
      this.updateControls();
    }, () => this.updateTelemetry(), this.events.signal);
    const listeners = {signal:this.events.signal};
    const dialog=element<HTMLDialogElement>("drive-settings");
    let returnToMap=false;
    const showSettings=(fromMap:boolean)=>{
      if(dialog.open)return;
      returnToMap=fromMap;
      if(fromMap)this.pause();
      dialog.showModal();
    };
    element("open-settings").addEventListener("click",()=>showSettings(false),listeners);
    element("map-settings").addEventListener("click",()=>showSettings(true),listeners);
    element("map-shortcut").addEventListener("click",()=>element("minimap-button").click(),listeners);
    dialog.addEventListener("close",()=>{
      if(returnToMap && !document.hidden){
        this.playing=true;this.container.dataset.playing="true";element("menu").hidden=true;
        this.map!.open();this.updateControls();this.updateTelemetry();
      }
      returnToMap=false;
    },listeners);
    window.addEventListener("blur",()=>{if(this.map?.sheet.open)this.pause();returnToMap=false;},listeners);
    document.addEventListener("pointerdown",()=>this.audio.retryOnGesture(),listeners);
    document.addEventListener("keydown",()=>this.audio.retryOnGesture(),listeners);
    window.addEventListener("pagehide", event=>{ if (event.persisted) this.pause(); else this.dispose(); },listeners);
    const cameraButton=element("drive-camera");
    // Secondary fingers need an action even when the browser emits no compatibility click.
    cameraButton.addEventListener("pointerdown",event=>{
      if(event.pointerType==="touch"){event.preventDefault();cycle();}
    },listeners);
    cameraButton.addEventListener("click",event=>{
      if(!(event instanceof PointerEvent && event.pointerType==="touch"))cycle();
    },listeners);
    element("drive-exit").addEventListener("click",()=>this.interact(),listeners);
    element("hud-pause").addEventListener("click",()=>this.pause(),listeners);
    element("drive-pause").addEventListener("click",()=>this.pause(),listeners);
    document.addEventListener("visibilitychange",()=>{ if(document.hidden && this.playing) this.pause(); },listeners);
    screen.orientation?.addEventListener("change",()=>this.clearInputs(),listeners);
    window.addEventListener("orientationchange",()=>this.clearInputs(),listeners);
    element("enter-car").addEventListener("click", () => this.interact(), { signal: this.events.signal });
    const input = this.input;
    const toggleDrone = () => {
      if (!this.playing || this.map?.sheet.open || !["OnFoot","Driving"].includes(interaction.state)) return;
      this.clearInputs(); drone.toggle(); vehicle.car.holdForSurvey(drone.active); this.container.dataset.drone=String(drone.active);
      this.container.dataset.photo="false";
      element("drone-photo").textContent="사진 모드";
      element("drone-toggle").textContent=drone.active?"시점 복귀 (G)":"드론 (G)";
      if (drone.active) {
        input.releasePointer();
        this.audio.pause();
      } else {
        input.start();
        this.audio.resume();
      }
      this.updateControls(); shadows.getShadowMap()?.resetRefreshCounter();
    };
    element("drone-toggle").addEventListener("click",toggleDrone,listeners);
    window.addEventListener("keydown",e=>{if(e.code==="KeyG" && !e.repeat)toggleDrone()},listeners);
    element("drone-downview").addEventListener("click",()=>drone.overhead(),listeners);
    element("drone-speed").addEventListener("click",e=>{(e.currentTarget as HTMLElement).textContent="속도 "+drone.cycleSpeed()+" m/s"},listeners);
    element("drone-photo").addEventListener("click",()=>{
      const enabled=this.container.dataset.photo!=="true";
      this.container.dataset.photo=String(enabled);element("drone-photo").textContent=enabled?"조작 표시":"사진 모드";
    },listeners);
    element("drone-save").addEventListener("click",()=>scene.onAfterRenderObservable.addOnce(()=>{
      this.canvas.toBlob(blob=>{
        if(!blob)return;
        const link=document.createElement("a");link.download="seoul-gangnam.png";link.href=URL.createObjectURL(blob);
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
      });
    }),listeners);


    window.addEventListener("resize", () => {
      engine.resize();
      if (this.map?.sheet.open) this.updateTelemetry();
    }, { signal: this.events.signal });
    this.startButton.addEventListener("click", () => {
      if (!drone.active) this.audio.resume();
      this.playing = true;
      this.container.dataset.playing = "true";
      element("menu").hidden = true;
      input.start();
      this.updateControls();
      this.updateTelemetry();
    }, { signal: this.events.signal });

    const start = driving ? vehicle.car.root.position : undefined;
    await world.chunks.initialize(start?.x ?? manifest.spawn.position[0], start?.z ?? manifest.spawn.position[1]);
    explorer.initialize();
    [this.avatar] = await Promise.all([PlayerAvatar.load(scene), world.readyAssets(), skyline]);
    if (this.avatar) {
      for (const mesh of this.avatar.meshes) shadows.addShadowCaster(mesh, false);
      this.feet = contactShadow(scene, "foot-contact", 0.78, 0.98);
    }
    this.updateAvatar(0);
    if (driving) interaction.camera.update(explorer.camera, vehicle.view.position, vehicle.view.rotationQuaternion!, 0, 0);

    const lastShadowPosition = new Vector3(Infinity, Infinity, Infinity);
    const shadowMap = shadows.getShadowMap();
    if (currentUrl.searchParams.has("profile") && shadowMap) {
      shadowMap.onBeforeBindObservable.add(() => this.canvas.dispatchEvent(new Event("shadowbegin")));
      shadowMap.onAfterUnbindObservable.add(() => this.canvas.dispatchEvent(new Event("shadowend")));
    }
    const profiling = currentUrl.searchParams.has("profile");
    if (profiling) Object.assign(this.canvas,{citySurvey:()=>world.life.survey()});
    const performanceHud = new PerformanceHud(element("perf-readings"),element<HTMLCanvasElement>("perf-graph"));
    let framesSinceShadow = 3;
    let lastShadowYaw = Infinity;
    let lastShadowPitch = Infinity;
    let lastRenderAt = 0;
    engine.runRenderLoop(() => {
      if (this.map?.sheet.open) { performanceHud.reset(); return; }
      const now = performance.now();
      if (!this.playing && now - lastRenderAt < 140) return;
      lastRenderAt = now;
      if ((profiling || prefs.debug) && !this.profiler) this.profiler = new PilotProfiler(scene,this.canvas,explorer.camera);
      if (!profiling && !prefs.debug && this.profiler) { this.profiler.dispose(); this.profiler = undefined; }
      const probe = this.profiler;
      probe?.start();
      const elapsed = engine.getDeltaTime() / 1000;
      const dt = Math.min(elapsed, 0.10);
      if (this.playing && drone.active) {
        drone.advance(input,Math.min(elapsed,.15),settings.look);
        world.life.update(dt,vehicle.car.root.position,explorer.anchor);
        this.physics!.advance(dt);
      } else if (this.playing) {
        if (input.consumePress("KeyF")) this.interact();
        const previousState = interaction.state;
        interaction.update(dt);
        if (previousState !== interaction.state) {
          if ((previousState === "EnteringVehicle" && interaction.state === "Driving") ||
              (previousState === "ExitingVehicle" && interaction.state === "OnFoot")) this.audio.door();
          this.clearInputs(); this.updateControls();
        }
        const car = vehicle.car;
        const p = car.root.position, v = car.velocity;
        const ready = world.chunks.readyAt(p.x, p.z) &&
          world.chunks.readyAt(Math.max(bounds.minX+.02, Math.min(bounds.maxX-.02, p.x+v.x*.25)),
            Math.max(bounds.minZ+.02, Math.min(bounds.maxZ-.02, p.z+v.z*.25)));
        probe?.start();
        if (ready) {
          const {forward, strafe} = movementAxes(input.keys);
          const drivingNow = interaction.state === "Driving";
          const touch = this.driveTouch!;
          touch.advance(elapsed, settings.returnRate, settings.sensitivity);
          const gas = touch.accelerate || input.keys.has("KeyW") || input.keys.has("ArrowUp");
          const reverse = touch.reverse || input.keys.has("KeyS") || input.keys.has("ArrowDown");
          vehicle.advance(dt, { throttle: drivingNow ? reverse ? -1 : gas ? 1 : forward : 0,
            steering: drivingNow ? touch.steering || strafe : 0,
            brake: !drivingNow || (gas && reverse) || input.keys.has("Space") });
        }
        probe?.section("vehiclePhysicsMs");
        if (this.seated) {
          const look = input.consumeLook();
          interaction.camera.update(explorer.camera, vehicle.view.position, vehicle.view.rotationQuaternion!,
            car.speed, Math.min(elapsed,.25), look.x, look.y, settings.look);
        } else if (interaction.state === "OnFoot") {
          explorer.update(input, explorer.flying ? Math.min(elapsed, 0.4) : dt,settings.look);
        }
        probe?.section("movementCameraMs");
        const walking=interaction.state==="OnFoot" && !explorer.flying;
        this.audio.updateDistrict(district,explorer.camera,walking ? explorer.player : undefined,
          this.seated,interaction.camera.mode,dt);
        this.audio.update(car.telemetry,explorer.camera,this.seated,interaction.camera.mode,surface.at(p.x,p.z));
        probe?.section("audioMs");
        world.life.update(dt,p,explorer.anchor);
        probe?.section("streetLifeMs");
        this.updateAvatar(dt);
        probe?.section("avatarMs");
      }
      const { position, rotation } = explorer.camera;
      framesSinceShadow++;
      const moved = Vector3.DistanceSquared(position,lastShadowPosition);
      const cachedShadows = mobileGraphics(prefs.tier) || prefs.tier === "balanced";
      const refresh = !cachedShadows || framesSinceShadow >= 3 || moved > 16;
      if (refresh && (moved > 0.09
          || Math.abs(rotation.y - lastShadowYaw) > 0.035
          || Math.abs(rotation.x - lastShadowPitch) > 0.035)) {
        framesSinceShadow = 0;
        lastShadowPosition.copyFrom(position);
        lastShadowYaw = rotation.y;
        lastShadowPitch = rotation.x;
        shadows.getShadowMap()?.resetRefreshCounter();
      }
      world.life.period=prefs.period;
      lighting.update(prefs.period, this.playing && !this.map?.sheet.open ? Math.min(elapsed,.25) : 0);
      this.measure("period", prefs.period);
      scene.render();
      if (probe) {
        const metrics = probe.sample(now);
        if (prefs.debug && this.playing) {
          const mode = drone.active ? "드론" : this.seated ? viewLabels[interaction.camera.mode] : cameraLabels[explorer.mode];
          performanceHud.frame(now,mode,metrics.cpuMs,metrics.gpuMs,metrics.drawCalls,metrics.triangles,
            engine.getRenderWidth(true),engine.getRenderHeight(true),this.canvas.dataset.backend ?? "",prefs.tier);
        }
      }
      if (!this.playing || !prefs.debug) performanceHud.reset();
      this.elapsedSinceTelemetry += dt;
      if (this.elapsedSinceTelemetry >= 0.12 && this.canvas.dataset.ready) {
        this.elapsedSinceTelemetry = 0;
        const p = drone.active ? explorer.camera.position : this.seated ? vehicle.car.root.position : explorer.anchor;
        const v = drone.active ? drone.velocity : this.seated ? vehicle.car.velocity : explorer.velocity;
        world.chunks.update(p.x, p.z, v.x, v.z, drone.active ? p.y : 0);
        this.updateTelemetry();
      }
    });
    await scene.whenReadyAsync();
    engine.resize();
    shadows.getShadowMap()?.resetRefreshCounter();
    const mirrors = scene.textures.filter(t => t instanceof RenderTargetTexture && t.name.startsWith("live side view "));
    this.canvas.dataset.sideMirrors = String(mirrors.length);
    let mirrorPasses = 0;
    for (const mirror of mirrors) {
      (mirror as RenderTargetTexture).onAfterUnbindObservable.add(() => {
        this.canvas.dataset.mirrorPasses = String(++mirrorPasses);
      });
    }
    // Resizing invalidates the drawing buffer. Submit a complete frame at
    // the final size before CSS reveals it and the start action is enabled.
    scene.render();
    this.canvas.dataset.avatarReady = String(!!this.avatar);
    this.canvas.dataset.ready = "true";
    this.status.hidden = true;
    this.startButton.disabled = false;
    element<HTMLButtonElement>("open-settings").disabled=false;
    this.updateTelemetry();
  }

  private clearInputs() { this.horn?.clear(); this.input?.clear(); this.driveTouch?.clear(); }

  private interact() {
    if (this.playing && !this.drone?.active && this.interaction?.request()) { this.clearInputs(); this.updateControls(); }
  }

  private pause() {
    this.horn?.clear();
    this.drone?.clear();
    this.audio.pause();
    this.playing = false;
    if (this.map?.sheet.open) this.map.sheet.close();
    this.explorer?.stop();
    this.updateAvatar(0);
    this.input?.stop();
    this.driveTouch?.clear();
    this.updateTelemetry();
    this.container.dataset.playing = "false";
    this.container.dataset.paused="true";
    element("pause-context").textContent=element("map-place").textContent+" · "+element("mode").textContent;
    element("menu").hidden = false;
    element("enter-label").textContent = "탐험 계속";
    this.startButton.focus({ preventScroll: true });
    this.updateControls();
  }

  private updateControls() {
    const flying = this.explorer?.flying ?? false;
    const mode = hudMode(this.playing, this.map?.sheet.open ?? false, this.interaction?.state ?? "OnFoot", flying);
    const active = mode!=="menu" && mode!=="map";
    const drone = !!this.drone?.active;
    element("drone-toggle").hidden=!active;
    element("drone-tools").hidden=!active || !drone;
    const walking = active && (mode==="walk" || mode==="fly" || drone);
    this.container.dataset.hud = mode;
    element("instruments").hidden = !active;
    this.dash.visible(active && this.seated && this.preferences?.dashVisible!==false);
    element("performance-info").hidden=!active || !this.preferences?.debug;
    if (this.vehicle) this.dash.update(this.vehicle.car.telemetry);
    const touchDisplay = matchMedia("(pointer: coarse)").matches;
    element("reticle").hidden = !walking;
    element("hud").hidden = !active;
    this.touch.hidden = !walking || !touchDisplay;
    element("drive-controls").hidden = mode!=="drive" || !touchDisplay || drone;
    element("mode").textContent = drone ? "드론 · 자유 시점" : this.seated ? viewLabels[this.interaction!.camera.mode] : cameraLabels[this.explorer?.mode ?? "third"];
    element("altitude").hidden = !flying || touchDisplay;
    element("touch-altitude").hidden = !flying && !drone;
    element("touch-jump").hidden = flying || drone;
    this.updateHint();
  }

  private updateHint() {
    const hint = this.playing && !this.map?.sheet.open ? this.interaction?.hint ?? "" : "";
    const mobile = matchMedia("(pointer: coarse)").matches;
    const button = element("enter-car");
    const hideButton=!mobile || hint!=="차량 탑승";
    if(button.hidden!==hideButton)button.hidden=hideButton;
    const label = element("interact-hint");
    const hideLabel=!hint || (mobile && (hint==="차량 탑승" || hint==="차량 하차"));
    if(label.hidden!==hideLabel)label.hidden=hideLabel;
    const message = !mobile && (hint === "차량 탑승" || hint === "차량 하차") ? "[F] " + hint : hint;
    if (label.textContent !== message) label.textContent = message;
  }

  private xyz(p:Vector3,digits:number){return p.x.toFixed(digits)+","+p.y.toFixed(digits)+","+p.z.toFixed(digits);}
  private measure(key:string,value:string){
    if(this.canvas.dataset[key]!==value)this.canvas.dataset[key]=value;
  }
  private updateTelemetry() {
    if (!this.explorer || !this.world) return;
    this.telemetrySequence++;
    const camera = this.explorer.camera;

    const car = this.vehicle?.car;
    const p = this.seated && car ? car.root.position : this.explorer.anchor;
    const eyeY = this.seated || this.explorer.flying ? p.y : p.y + EYE_HEIGHT;
    if (car) {
      this.dash.update(car.telemetry);
      if (this.playing && (this.preferences?.mapVisible || this.map?.sheet.open)) {
        const yaw = this.seated ? car.telemetry.yaw : this.explorer.flying ? camera.rotation.y : this.explorer.player.yaw;
        this.map?.draw(p.x,p.z,yaw,car.telemetry,this.seated);
      }
      this.measure("carView",this.interaction!.camera.mode);
      this.measure("carCameraYaw",this.interaction!.camera.yaw.toFixed(4));
      this.measure("carPosition",this.xyz(car.root.position,3));
      this.measure("carId",this.vehicle!.id);
      const scene = camera.getScene();
      this.measure("renderResources",[scene.cameras.length, scene.meshes.length, scene.materials.length, scene.textures.length].join(","));
      this.measure("carBodies",String(this.physics!.engine.getBodies().length));
      const touch = this.driveTouch!;
      this.measure("touchDrive",[touch.steering.toFixed(3),Number(touch.accelerate),Number(touch.reverse)].join(","));
      this.measure("carYaw",car.root.rotationQuaternion!.toEulerAngles().y.toFixed(4));
      this.measure("playerState",this.interaction!.state);
      this.updateHint();
      this.measure("carSpeed",car.speed.toFixed(3));
      this.measure("carGear",String(car.gearNumber));
      this.measure("carWheels",String(car.groundedWheels));
      this.measure("carSteering",car.steering.toFixed(3));
      this.measure("carRpm",car.rpm.toFixed(0));
      const { impactSerial, impactImpulse, impactTarget } = car.telemetry;
      this.measure("carImpact",[impactSerial,impactImpulse.toFixed(1),impactTarget].join(","));
    }
    this.measure("position",p.x.toFixed(2)+","+eyeY.toFixed(2)+","+p.z.toFixed(2));
    this.measure("camera",this.xyz(camera.position,2));
    this.measure("speed",this.explorer.player.speed.toFixed(2));
    this.measure("grounded",String(this.explorer.player.grounded));
    this.measure("gait",this.explorer.player.gait);
    this.measure("footSurface",this.explorer.player.footSurface);
    if (this.district) this.measure("acousticZone",this.district.zone);
    this.measure("chunks",String(this.world.chunks.size));
    const { loadedModels, activeInstances, failedModels } = this.world.assetStats;
    this.measure("models",String(loadedModels));
    this.measure("instances",String(activeInstances));
    this.measure("assetFailures",String(failedModels));
    this.measure("skyline",this.skyline ? "ready" : "fallback");
    const angle = ((camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360;
    const heading = directions[Math.round(angle / 45) % directions.length];
    const bearing=`${heading} ${Math.round(angle) % 360}°`;
    if(element("compass").textContent!==bearing)element("compass").textContent=bearing;
  }

  private updateAvatar(dt: number) {
    if (!this.avatar || !this.explorer) return;
    const { player, mode } = this.explorer;
    if (this.feet) {
      this.feet.mesh.setEnabled(mode === "third" && this.interaction?.state === "OnFoot");
      this.feet.mesh.position.set(player.position.x, player.groundY + 0.012, player.position.z);
      this.feet.mesh.rotation.y = player.yaw;
      this.feet.setOpacity(0.34 / (1 + 3 * Math.max(0, player.position.y - player.groundY)));
    }
    const visible = mode === "third" && this.interaction?.state === "OnFoot";
    this.avatar.setVisible(visible);
    if (visible) this.avatar.update(player.position, player.yaw, player.speed, dt);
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
    Reflect.deleteProperty(this.canvas,"telemetrySequence");
    this.audio.dispose(); this.district=undefined;
    if (this.map?.sheet.open) this.map.sheet.close();
    this.map = undefined;
    this.input?.dispose();
    this.feet?.dispose();
    this.avatar?.dispose();
    Reflect.deleteProperty(this.canvas,"citySurvey");
    this.profiler?.dispose();
    this.graphics?.dispose();
    this.explorer?.dispose();
    this.world?.dispose();
    this.interaction?.dispose();
    this.vehicle?.dispose();
    this.physics?.dispose();
    this.skyline?.dispose();
    this.scene?.dispose();
    this.engine?.dispose();
  }
}
