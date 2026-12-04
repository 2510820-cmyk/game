import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Scene } from "@babylonjs/core/scene";

/** Streamed storefronts and regional window clones can arrive after the solar clock stops. */
export class NightLights {
  private readonly lamps = new Map<PBRMaterial, number>();
  private darkness = 0;

  constructor(scene: Scene) {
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
    if (this.darkness === darkness) return;
    this.darkness = darkness;
    for (const [material, gain] of this.lamps) this.apply(material, gain);
  }
}
