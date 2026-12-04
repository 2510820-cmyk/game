import { Engine } from "@babylonjs/core/Engines/engine";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";

export async function openBackend(canvas: HTMLCanvasElement, preferGPU: boolean, varyingBudget = 0) {
  let reason = "";
  let engine: AbstractEngine;
  if (preferGPU) {
    try {
      const { openGPU } = await import("./gpu");
      engine = await openGPU(canvas, varyingBudget);
      return { engine, canvas, backend: "WebGPU", reason };
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
      // A canvas bound to a WebGPU context cannot be rebound to WebGL.
      const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
  }
  const gl = canvas.getContext("webgl2", { antialias: true, stencil: true });
  if (!gl) throw new Error("이 브라우저에서 WebGL 2를 초기화할 수 없습니다.");
  engine = new Engine(gl, true, { stencil: true });
  return { engine, canvas, backend: "WebGL 2", reason };
}
