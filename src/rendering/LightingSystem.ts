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
import { getBuildingMaterials } from "./BuildingMaterials";

const sunDirection = new Vector3(-0.63, 0.67, -0.40).normalize();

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
  vec3 horizon = vec3(.82, .86, .88);
  vec3 sky = mix(horizon, vec3(.25, .47, .70), pow(altitude, .44));
  float sun = max(dot(d, sunDirection), 0.);
  sky = mix(sky, vec3(1., .80, .59), .30 * pow(sun, 9.));
  sky += vec3(1., .83, .62) * (.24 * pow(sun, 320.) + .7 * smoothstep(.99972, .9999, sun));
  vec2 p = d.xz / max(d.y + .17, .14) * vec2(2.2, 5.1);
  float clouds = noise(p) * .64 + noise(p * 2.1) * .24 + noise(p * 4.3) * .12;
  sky = mix(sky, vec3(.98, .96, .92), smoothstep(.54, .79, clouds) * smoothstep(.018, .25, altitude) * .55);
  sky = mix(sky, vec3(.70, .73, .72), smoothstep(0., .37, -d.y));
  gl_FragColor = vec4(sky, 1.);
}`;

export function configureLighting(scene: Scene, shadowMapSize: number) {
  scene.clearColor = new Color4(0.75, 0.80, 0.83, 1);
  scene.ambientColor = new Color3(0.22, 0.24, 0.26);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = new Color3(0.71, 0.76, 0.79);
  scene.fogStart = 85;
  scene.fogEnd = 425;
  const imaging = scene.imageProcessingConfiguration;
  imaging.toneMappingEnabled = true;
  imaging.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  imaging.exposure = 1.02;
  imaging.contrast = 1.08;

  const skyFill = new HemisphericLight("sky-fill", Vector3.Up(), scene);
  skyFill.diffuse = new Color3(0.76, 0.88, 1);
  skyFill.groundColor = new Color3(0.50, 0.43, 0.35);
  skyFill.specular.setAll(0);
  skyFill.intensity = 0.67;

  const sun = new DirectionalLight("late-afternoon-sun", sunDirection.negate(), scene);
  sun.diffuse = new Color3(1, 0.91, 0.75);
  sun.intensity = 3.05;
  sun.shadowMinZ = 0.5;
  sun.shadowMaxZ = 310;

  const shadows = new CascadedShadowGenerator(shadowMapSize, sun);
  shadows.numCascades = 2;
  shadows.stabilizeCascades = true;
  shadows.shadowMaxZ = 180;
  shadows.lambda = 0.65;
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = shadowMapSize >= 1024
    ? CascadedShadowGenerator.QUALITY_MEDIUM
    : CascadedShadowGenerator.QUALITY_LOW;
  shadows.bias = 0.00082;
  shadows.normalBias = 0.042;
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
  const sky = CreateSphere("sky-dome", { diameter: 650, segments: 20 }, scene);
  sky.material = skyShader;
  sky.infiniteDistance = true;
  sky.isPickable = false;

  const lightingEnvironment = new HDRCubeTexture(
    `${import.meta.env.BASE_URL}assets/textures/gangnam-afternoon.hdr`,
    scene, 64, false, true,
  );
  scene.environmentTexture = lightingEnvironment;
  scene.environmentIntensity = 0.84;

  // The fixed district sample adds the actual OSM skyline to glass without an extra render pass.
  const reflections = new HDRCubeTexture(
    `${import.meta.env.BASE_URL}assets/textures/gangnam-reflections.hdr`,
    scene, 128, false, false,
  );
  for (const [name, material] of Object.entries(getBuildingMaterials(scene))) {
    if (/glass/i.test(name) || name === "distantCurtain") material.reflectionTexture = reflections;
  }
  return shadows;
}
