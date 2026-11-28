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

const sunDirection = new Vector3(-0.40, 0.53, -0.74).normalize();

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
  vec3 horizon = vec3(.86, .87, .85);
  vec3 sky = mix(horizon, vec3(.27, .49, .71), pow(altitude, .38));
  float sun = max(dot(d, sunDirection), 0.);
  sky = mix(sky, vec3(1., .80, .59), .30 * pow(sun, 9.));
  sky += vec3(1., .83, .62) * (.24 * pow(sun, 320.) + .7 * smoothstep(.99972, .9999, sun));
  vec2 p = d.xz / max(d.y + .18, .14) * vec2(2.6, 4.8);
  float clouds = noise(p) * .68 + noise(p * 2.07) * .22 + noise(p * 4.2) * .10;
  sky = mix(sky, vec3(.97, .96, .93), smoothstep(.53, .78, clouds) * smoothstep(.015, .24, altitude) * .53);
  sky = mix(sky, vec3(.70, .73, .72), smoothstep(0., .37, -d.y));
  gl_FragColor = vec4(sky, 1.);
}`;

export function configureLighting(scene: Scene, shadowMapSize: number) {
  scene.clearColor = new Color4(0.75, 0.80, 0.83, 1);
  scene.ambientColor = new Color3(0.26, 0.28, 0.30);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.74, 0.78, 0.80);
  scene.fogDensity = 0.0018;
  const imaging = scene.imageProcessingConfiguration;
  imaging.toneMappingEnabled = true;
  imaging.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  imaging.exposure = 1;
  imaging.contrast = 1.05;

  const skyFill = new HemisphericLight("sky-fill", Vector3.Up(), scene);
  skyFill.diffuse = new Color3(0.78, 0.88, 1);
  skyFill.groundColor = new Color3(0.40, 0.34, 0.28);
  skyFill.specular.setAll(0);
  skyFill.intensity = 0.68;

  const sun = new DirectionalLight("late-afternoon-sun", sunDirection.negate(), scene);
  sun.diffuse = new Color3(1, 0.91, 0.79);
  sun.intensity = 2.90;
  sun.shadowMinZ = 0.5;
  sun.shadowMaxZ = 310;

  const shadows = new CascadedShadowGenerator(shadowMapSize, sun);
  shadows.numCascades = 2;
  shadows.stabilizeCascades = true;
  shadows.shadowMaxZ = 180;
  shadows.lambda = 0.65;
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = CascadedShadowGenerator.QUALITY_LOW;
  shadows.bias = 0.0012;
  shadows.normalBias = 0.075;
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

  const reflections = new HDRCubeTexture(
    `${import.meta.env.BASE_URL}assets/textures/gangnam-afternoon.hdr`,
    scene, 64, false, true,
  );
  scene.environmentTexture = reflections;
  scene.environmentIntensity = 0.75;
  return shadows;
}
