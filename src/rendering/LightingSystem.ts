import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Scene } from "@babylonjs/core/scene";
import { configureDistrictReflections } from "./DistrictReflections";
import type { GraphicsPreset } from "./GraphicsQuality";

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
  vec3 sky = mix(horizon, vec3(.25, .52, .81), rayleigh);
  float sun = max(dot(d, sunDirection), 0.);
  sky = mix(sky, vec3(1., .90, .77), .18 * pow(sun, 11.));
  sky += vec3(1., .83, .62) * (.24 * pow(sun, 320.) + .7 * smoothstep(.99972, .9999, sun));
  vec2 p = d.xz / max(d.y + .17, .14) * vec2(2.2, 5.1);
  float clouds = noise(p) * .64 + noise(p * 2.1) * .24 + noise(p * 4.3) * .12;
  sky = mix(sky, vec3(.98, .96, .92), smoothstep(.60, .84, clouds) * smoothstep(.045, .41, altitude) * .40);
  sky = mix(sky, vec3(.70, .73, .72), smoothstep(0., .37, -d.y));
  gl_FragColor = vec4(sky, 1.);
}`;

export function configureLighting(scene: Scene, quality: GraphicsPreset, softwareRenderer: boolean) {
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
    uniforms: ["worldViewProjection", "sunDirection"],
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

  configureDistrictReflections(scene, quality);
  return shadows;
}
