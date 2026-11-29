import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/** Soft local occlusion at the contact patch, independent of sun shadow resolution. */
export function contactShadow(scene: Scene, name: string, width: number, depth: number) {
  const mesh = CreateGround(name, { width, height: depth }, scene);
  const material = new ShaderMaterial(name, scene, {
    vertexSource: `attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection;
      varying vec2 vUV; void main(){ vUV=uv; gl_Position=worldViewProjection*vec4(position,1.); }`,
    fragmentSource: `precision mediump float; varying vec2 vUV; uniform float opacity;
      void main(){ float r=length(2.*vUV-1.); gl_FragColor=vec4(.06,.065,.07,opacity*(1.-smoothstep(.05,1.,r))); }`,
  }, { attributes: ["position", "uv"], uniforms: ["worldViewProjection", "opacity"], needAlphaBlending: true });
  mesh.isPickable = false;
  mesh.material = material;
  material.disableDepthWrite = true;
  material.setFloat("opacity", 0.32);
  return {
    mesh,
    setOpacity(value: number) { material.setFloat("opacity", value); },
    dispose() { mesh.dispose(); material.dispose(); },
  };
}
