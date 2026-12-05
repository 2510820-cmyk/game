import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { NightLights } from "./NightLights";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Scene } from "@babylonjs/core/scene";
import { configureDistrictReflections } from "./DistrictReflections";
import type { GraphicsPreset } from "./GraphicsQuality";

import { hours, sunAt, type DayPeriod } from "./SolarCycle";

const sunDirection = new Vector3(-0.42, 0.78, -0.465).normalize();

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 skyDirection;
void main() {
  skyDirection = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const fragmentSource = `
precision highp float;
varying vec3 skyDirection;
uniform vec3 sunDirection;
uniform vec3 atmosphere; // daylight, low-sun warmth, cloud drift

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
    mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec3 d = normalize(skyDirection);
  float altitude = max(d.y, 0.);
  float rayleigh = 1.0 - exp(-2.60 * altitude);
  vec3 horizon = vec3(.77, .86, .92);
  horizon = mix(vec3(.075,.10,.155), horizon, atmosphere.x);
  horizon = mix(horizon, vec3(.98,.49,.25), atmosphere.y);
  vec3 sky = mix(horizon, mix(vec3(.012,.022,.066),vec3(.25,.52,.81),atmosphere.x), rayleigh);
  float sun = max(dot(d, sunDirection), 0.);
  sky = mix(sky, vec3(1., .90, .77), .18 * pow(sun, 11.));
  sky += vec3(1., .83, .62) * (.24 * pow(sun, 320.) + .7 * smoothstep(.99972, .9999, sun));
  vec2 p = d.xz / max(d.y + .17, .14) * vec2(2.2, 5.1);
  p.x += atmosphere.z;
  float clouds = noise(p) * .64 + noise(p * 2.1) * .24 + noise(p * 4.3) * .12;
  sky = mix(sky, mix(vec3(.085,.10,.14), mix(vec3(.98,.96,.92),vec3(.94,.59,.39),atmosphere.y),atmosphere.x), smoothstep(.60, .84, clouds) * smoothstep(.045, .41, altitude) * .40);
#ifdef CLOUD_DEPTH
  // Four density samples along a shallow cloud slab. Forward scattering
  // brightens the sunward edge, with transmittance limited at the horizon.
  float depth = 0.;
  for(int step=0; step<4; ++step) {
    vec2 q = p + d.xz * float(step) * .095;
    depth += max(0., noise(q)*.72 + noise(q*2.4)*.28 - .54);
  }
  float haze = (1.-exp(-depth)) * smoothstep(.035,.25,altitude);
  sky = mix(sky,mix(horizon,vec3(1.,.86,.68),atmosphere.x*pow(sun,6.)),haze*.64);
#endif
  sky = mix(sky, horizon * .84, smoothstep(0., .37, -d.y));
  gl_FragColor = vec4(sky, 1.);
}`;

export function configureLighting(scene: Scene, quality: GraphicsPreset, softwareRenderer: boolean, westApproach = false) {
  const softwareShadowLimit = quality.tier === "high" ? 768 : 512;
  const shadowMapSize = softwareRenderer ? Math.min(quality.shadowMapSize, softwareShadowLimit) : quality.shadowMapSize;
  scene.clearColor = new Color4(0.77, 0.86, 0.92, 1);
  scene.ambientColor = new Color3(0.23, 0.26, 0.29);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = new Color3(0.71, 0.79, 0.85);
  scene.fogStart = 210;
  scene.fogEnd = 1030;
  const imaging = scene.imageProcessingConfiguration;
  imaging.toneMappingEnabled = true;
  imaging.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  imaging.exposure = 1.11;
  imaging.contrast = 1.045;

  const skyFill = new HemisphericLight("sky-fill", Vector3.Up(), scene);
  skyFill.diffuse = new Color3(0.85, 0.93, 1);
  skyFill.groundColor = new Color3(0.48, 0.46, 0.41);
  skyFill.specular.setAll(0);
  skyFill.intensity = 0.76;

  const sun = new DirectionalLight("clear-day-sun", sunDirection.negate(), scene);
  sun.diffuse = new Color3(1, 0.95, 0.85);
  sun.intensity = 2.68;
  sun.shadowMinZ = 0.5;
  sun.shadowMaxZ = 310;

  const shadows = new CascadedShadowGenerator(shadowMapSize, sun);
  shadows.numCascades = quality.shadowCascades;
  shadows.stabilizeCascades = true;
  shadows.shadowMaxZ = quality.shadowDistance;
  shadows.lambda = 0.65;
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = quality.tier === "high" && !softwareRenderer
    ? CascadedShadowGenerator.QUALITY_HIGH
    : shadowMapSize >= 1024 ? CascadedShadowGenerator.QUALITY_MEDIUM : CascadedShadowGenerator.QUALITY_LOW;
  shadows.bias = 0.00082;
  shadows.normalBias = 0.032;
  shadows.setDarkness(0.18);
  const shadowMap = shadows.getShadowMap();
  if (shadowMap) shadowMap.refreshRate = 0;

  const skyShader = new ShaderMaterial("sky-gradient", scene, { vertexSource, fragmentSource }, {
    attributes: ["position"],
    defines: quality.tier === "ultra" || quality.tier === "high" ? ["#define CLOUD_DEPTH"] : [],
    uniforms: ["worldViewProjection", "sunDirection", "atmosphere"],
  });
  skyShader.backFaceCulling = false;
  skyShader.disableDepthWrite = true;
  skyShader.setVector3("sunDirection", sunDirection);
  const sky = CreateSphere("sky-dome", { diameter: 2060, segments: 28 }, scene);
  sky.material = skyShader;
  sky.infiniteDistance = true;
  sky.isPickable = false;

  const lightingEnvironment = new HDRCubeTexture(
    `${import.meta.env.BASE_URL}assets/textures/gangnam-afternoon.hdr`,
    scene, 64, false, true,
  );
  scene.environmentTexture = lightingEnvironment;
  scene.environmentIntensity = 0.88;

  configureDistrictReflections(scene, quality, westApproach);
  const nightLights = new NightLights(scene);
  let headlamps: SpotLight | undefined;
  function mountHeadlamps(rig: TransformNode) {
    headlamps = new SpotLight("touring dipped beam",new Vector3(0,.67,1.97),
      new Vector3(0,-.12,1).normalize(),1.04,3,scene);
    headlamps.parent = rig;
    headlamps.diffuse.set(1,.92,.79);
    headlamps.range = 48;
    headlamps.intensity = 0;
    headlamps.setEnabled(false);
  }
  let hour = hours.day as number;
  let previousHour = -1;
  let drift = 0;
  const atmosphere = new Vector3();
  const direction = new Vector3();
  function update(period: DayPeriod, seconds: number) {
    drift += seconds * .008;
    hour = period === "cycle" ? (hour + seconds / 20) % 24 : hours[period];
    const sunState = sunAt(hour);
    const { daylight, warmth, irradiance } = sunState;
    atmosphere.set(daylight, warmth, drift);
    skyShader.setVector3("atmosphere", atmosphere);
    nightLights.update(1-daylight);
    const elevation = Math.min(290, Math.max(0, (scene.activeCamera?.position.y ?? 0) - 12));
    scene.fogStart = 63 + daylight*147 + elevation*.69;
    scene.fogEnd = 500 + daylight*530 + elevation*.83;
    if (Math.abs(hour - previousHour) < .008) return;
    previousHour = hour;
    direction.set(sunState.x, sunState.y, sunState.z);
    skyShader.setVector3("sunDirection", direction);
    direction.scaleToRef(-1, sun.direction);
    sun.intensity = irradiance;
    sun.diffuse.set(1,.96-.44*warmth,.88-.66*warmth);
    skyFill.intensity = .23 + .53*daylight;
    skyFill.diffuse.set(.60+.25*daylight,.73+.18*daylight,1);
    scene.environmentIntensity = .22 + .66*daylight;
    scene.fogColor.set(.075+.64*daylight+.19*warmth,.10+.69*daylight-.24*warmth,.155+.695*daylight-.44*warmth);
    scene.clearColor.set(scene.fogColor.r,scene.fogColor.g,scene.fogColor.b,1);
    const dusk = 1 - daylight;
    if (headlamps) {
      headlamps.setEnabled(dusk > .025);
      headlamps.intensity = 1600*dusk*dusk;
    }
    // Grade the luminance ranges independently so the sky and road markings retain their whites.
    const curves = imaging.colorCurves;
    if (curves) {
      curves.shadowsHue = 217;
      curves.shadowsDensity = 5 + 9*dusk;
      curves.highlightsHue = 32;
      curves.highlightsDensity = 4 + 15*warmth;
      curves.globalSaturation = -3;
    }
    imaging.exposure = 1.24 - .13*daylight;
    shadows.getShadowMap()?.resetRefreshCounter();
  }
  update("day",0);
  return { shadows, update, mountHeadlamps };
}
