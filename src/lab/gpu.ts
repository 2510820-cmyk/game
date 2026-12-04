import "@babylonjs/core/Engines/WebGPU/Extensions/engine.dynamicTexture";
import "@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import glslangJS from "@babylonjs/core/assets/glslang/glslang.js?url";
import glslangWasm from "@babylonjs/core/assets/glslang/glslang.wasm?url";
import twgslJS from "@babylonjs/core/assets/twgsl/twgsl.js?url";
import twgslWasm from "@babylonjs/core/assets/twgsl/twgsl.wasm?url";

export async function openGPU(canvas: HTMLCanvasElement) {
  if (!await WebGPUEngine.IsSupportedAsync) throw new Error("WebGPU 어댑터 없음");
  const engine = new WebGPUEngine(canvas, { antialias: true });
  try {
    await engine.initAsync({jsPath: glslangJS, wasmPath: glslangWasm}, {jsPath: twgslJS, wasmPath: twgslWasm});
    return engine;
  } catch (error) {
    try { engine.dispose(); } catch { /* Adapter initialization can fail before a device exists. */ }
    throw error;
  }
}
