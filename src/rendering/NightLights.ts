import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

const luminaires = new WeakMap<Scene, Set<Vector3>>();

/** Lamp positions follow the same streamed parent as their authored meshes. */
export function registerStreetLamp(scene: Scene, chunk: TransformNode, worldPoint: Vector3) {
  let positions = luminaires.get(scene);
  if (!positions) luminaires.set(scene, positions = new Set());
  positions.add(worldPoint);
  chunk.onDisposeObservable.addOnce(() => positions.delete(worldPoint));
}

/** Streamed storefronts and regional window clones can arrive after the solar clock stops. */
export class NightLights {
  private readonly lamps = new Map<PBRMaterial, number>();
  private darkness = 0;

  private readonly streetLight: SpotLight;
  constructor(private readonly scene: Scene) {
    this.streetLight = new SpotLight("nearest street luminaire", Vector3.Zero(),
      Vector3.Down(), 2.25, 1.6, scene);
    this.streetLight.diffuse.set(1, .82, .64);
    this.streetLight.range = 28;
    this.streetLight.setEnabled(false);
    const track = (material: unknown) => {
      if (!(material instanceof PBRMaterial)) return;
      let gain = 0;
      if (material.name.startsWith("architecture-glassBlind")) {
        material.emissiveColor.set(.32, .22, .11);
        gain = -1; // Office blinds only emit after dusk.
      } else if (material.name === "Ruby optics") {
        material.emissiveColor.set(.44,.008,.002);
        gain = -1;
      } else if (["street-lamp-diffuser", "architecture-shopWarm", "architecture-sign", "architecture-signBlade"].includes(material.name)) {
        gain = 2.5;
      } else return;
      this.lamps.set(material, gain);
      this.apply(material, gain);
    };
    scene.materials.forEach(track);
    scene.onNewMaterialAddedObservable.add(track);
    scene.onMaterialRemovedObservable.add(m => { if (m instanceof PBRMaterial) this.lamps.delete(m); });
  }

  private apply(material: PBRMaterial, gain: number) {
    material.emissiveIntensity = gain < 0 ? this.darkness : 1 + this.darkness * gain;
  }

  update(darkness: number) {
    // Use one local light for pavement, paint and passers-by. Distant fixtures
    // keep their emissive lenses without increasing the per-pixel light count.
    const eye = this.scene.activeCamera?.globalPosition;
    let nearest: Vector3 | undefined;
    let radiusSq = 35 * 35;
    if (eye && darkness > .025) {
      for (const position of luminaires.get(this.scene) ?? []) {
        const d = Vector3.DistanceSquared(eye, position);
        if (d < radiusSq) { nearest = position; radiusSq = d; }
      }
    }
    this.streetLight.setEnabled(!!nearest);
    if (nearest) {
      this.streetLight.position.copyFrom(nearest);
      this.streetLight.intensity = 720 * darkness * Math.min(1,(35-Math.sqrt(radiusSq))/8);
    }
    if (this.darkness === darkness) return;
    this.darkness = darkness;
    for (const [material, gain] of this.lamps) this.apply(material, gain);
  }
}
