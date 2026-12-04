import "@babylonjs/core/Engines/WebGPU/Extensions/engine.dynamicTexture";
import "@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
import { geometryPixelShaderWGSL } from "@babylonjs/core/ShadersWGSL/geometry.fragment";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import glslangJS from "@babylonjs/core/assets/glslang/glslang.js?url";
import glslangWasm from "@babylonjs/core/assets/glslang/glslang.wasm?url";
import twgslJS from "@babylonjs/core/assets/twgsl/twgsl.js?url";
import twgslWasm from "@babylonjs/core/assets/twgsl/twgsl.wasm?url";

export async function openGPU(canvas: HTMLCanvasElement) {
  if (!await WebGPUEngine.IsSupportedAsync) throw new Error("WebGPU 어댑터 없음");
  // Babylon 8.56.2 declares the G-buffer albedo sample as vec3 but passes it
  // to the vec4 sRGB helper. Keep the upstream shader and correct that call.
  ShaderStore.ShadersStoreWGSL[geometryPixelShaderWGSL.name] = geometryPixelShaderWGSL.shader
    .replace("color=toLinearSpaceVec4(color);","color=toLinearSpaceVec3(color);");
  const engine = new WebGPUEngine(canvas, { antialias: true });
  try {
    await engine.initAsync({jsPath: glslangJS, wasmPath: glslangWasm}, {jsPath: twgslJS, wasmPath: twgslWasm});
    return engine;
  } catch (error) {
    try { engine.dispose(); } catch { /* Adapter initialization can fail before a device exists. */ }
    throw error;
  }
}
