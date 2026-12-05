import { surveyNearPlane } from '../camera/SurveyDrone'
import '@babylonjs/core/Engines/Extensions/engine.query'
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.query'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { EngineInstrumentation } from '@babylonjs/core/Instrumentation/engineInstrumentation'
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation'
import type { Scene } from '@babylonjs/core/scene'

/** Opt-in diagnostic counters. GPU timers can be unsupported or disjoint. */
export class PilotProfiler {
  private readonly engine
  private readonly sceneStats
  readonly sections: Record<string, number> = {}
  private mark = 0
  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, camera: FreeCamera) {
    // Apply a fixed photographic pose while the game is paused. Release restores the camera.
    {
      let restore: (() => void) | undefined
      Object.assign(canvas, { surveyPose: () => ({
        eye: camera.position.asArray(), yaw: camera.rotation.y, pitch: camera.rotation.x, fov: camera.fov,
      }), photoPose:(pose?:number[])=>{
        restore?.()
        restore = undefined
        if (!pose || pose.length !== 6 || !pose.every(Number.isFinite)) return
        const p = camera.position.clone(), r = camera.rotation.clone(), fov = camera.fov, near = camera.minZ
        camera.position.set(pose[0],pose[1],pose[2])
        camera.rotation.set(pose[3],pose[4],0)
        camera.fov = pose[5]
        camera.minZ = surveyNearPlane(pose[1])
        restore = () => { camera.position.copyFrom(p); camera.rotation.copyFrom(r); camera.fov = fov; camera.minZ = near }
      }})
    }
    this.engine = new EngineInstrumentation(scene.getEngine())
    this.engine.captureGPUFrameTime = true
    this.sceneStats = new SceneInstrumentation(scene)
    this.sceneStats.captureRenderTargetsRenderTime = true
    this.sceneStats.captureActiveMeshesEvaluationTime = true
  }
  start() { this.mark = performance.now() }
  section(key: string) {
    const now = performance.now()
    this.sections[key] = now - this.mark
    this.mark = now
  }
  sample(cpuStart: number) {
    const gpu = this.engine.gpuFrameTimeCounter
    const heap = (performance as Performance & {memory?: {usedJSHeapSize:number}}).memory
    const frame = {
      drawCalls:this.sceneStats.drawCallsCounter.current, triangles:Math.round(this.scene.getActiveIndices()/3),
      ...this.sections, cpuMs:performance.now()-cpuStart,
      gpuMs:gpu?.current > 0 ? gpu.current/1e6 : null,
      targetsMs:this.sceneStats.renderTargetsRenderTimeCounter.current,
      cullMs:this.sceneStats.activeMeshesEvaluationTimeCounter.current,
      meshes:this.scene.getActiveMeshes().length,
      heap:heap?.usedJSHeapSize ?? null,
    }
    Object.assign(this.canvas,{pilotFrame:frame})
    return frame
  }
  dispose() { this.engine.captureGPUFrameTime=false; this.sceneStats.dispose(); this.engine.dispose(); Reflect.deleteProperty(this.canvas,'pilotFrame'); Reflect.deleteProperty(this.canvas,'photoPose'); Reflect.deleteProperty(this.canvas,'surveyPose') }
}
