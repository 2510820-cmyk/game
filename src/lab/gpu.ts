import "@babylonjs/core/Engines/WebGPU/Extensions/engine.dynamicTexture";
import "@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
import { lightFragmentWGSL } from "@babylonjs/core/ShadersWGSL/ShadersInclude/lightFragment";
import { geometryPixelShaderWGSL } from "@babylonjs/core/ShadersWGSL/geometry.fragment";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import glslangJS from "@babylonjs/core/assets/glslang/glslang.js?url";
import glslangWasm from "@babylonjs/core/assets/glslang/glslang.wasm?url";
import twgslJS from "@babylonjs/core/assets/twgsl/twgsl.js?url";
import twgslWasm from "@babylonjs/core/assets/twgsl/twgsl.wasm?url";

export async function openGPU(canvas: HTMLCanvasElement, varyingBudget = 0) {
  if (!await WebGPUEngine.IsSupportedAsync) throw new Error("WebGPU 어댑터 없음");
  // Babylon 8.56.2 declares the G-buffer albedo sample as vec3 but passes it
  // to the vec4 sRGB helper. Keep the upstream shader and correct that call.
  ShaderStore.ShadersStoreWGSL[geometryPixelShaderWGSL.name] = geometryPixelShaderWGSL.shader
    .replace("color=toLinearSpaceVec4(color);","color=toLinearSpaceVec3(color);");
  // The one-tap PCF branch is missing the depth-array argument when the
  // current cascade blends into the next. It must match the first cascade call.
  ShaderStore.IncludesShadersStoreWGSL[lightFragmentWGSL.name] = lightFragmentWGSL.shader
    .replace("vDepthMetric{X}[index{X}],,shadowTexture{X}Sampler",
      "vDepthMetric{X}[index{X}],shadowTexture{X},shadowTexture{X}Sampler");
  const engine = new WebGPUEngine(canvas, {
    antialias: true,
    // A default WebGPU device exposes just 16 inter-stage locations, even on
    // capable adapters. Negotiate the city shader and MRT budget up front.
    deviceDescriptor: varyingBudget ? { requiredLimits: {
      maxInterStageShaderVariables: varyingBudget,
      ...(varyingBudget >= 24 ? {maxColorAttachmentBytesPerSample: 64} : {}),
    }} : undefined,
  });
  try {
    await engine.initAsync({jsPath: glslangJS, wasmPath: glslangWasm}, {jsPath: twgslJS, wasmPath: twgslWasm});
    return engine;
  } catch (error) {
    try { engine.dispose(); } catch { /* Adapter initialization can fail before a device exists. */ }
    throw error;
  }
}
