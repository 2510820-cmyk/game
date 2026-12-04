import { graphicsFor, mobileGraphics } from "../rendering/GraphicsQuality";
import "@babylonjs/loaders/glTF";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { GLTFLoaderAnimationStartMode } from "@babylonjs/loaders/glTF/glTFFileLoader";

const AVATAR_SCALE = 1.75 / 1.7873;
const WALK_SPEED = 1.60657 * AVATAR_SCALE;
const JOG_SPEED = 2.64612 * AVATAR_SCALE;
const RUN_SPEED = 4.25268 * AVATAR_SCALE;
const GROUP_NAMES = ["Idle_Standing", "Walk_Brisk", "Jog", "Run"] as const;

interface Clip {
  animation: AnimationGroup;
  duration: number;
  speed: number;
}

function saturate(value: number) {
  return Math.min(1, Math.max(0, value));
}

function drawPose(clip: Clip, phase: number, weight: number) {

  const animation = clip.animation;
  animation.weight = weight;
  if (weight <= 0) return;
  animation.goToFrame(animation.from + (animation.to - animation.from) * phase, true);
}

export class PlayerAvatar {
  readonly meshes: AbstractMesh[];
  private gaitPhase = 0;
  private idlePhase = 0;

  static async load(scene: Scene) {
    const file = mobileGraphics(graphicsFor(scene).tier) ? "player-mobile.glb" : "player-sam.glb";
    const url = import.meta.env.BASE_URL+"assets/models/"+file;
    const container = await LoadAssetContainerAsync(url, scene, {
      pluginOptions: { gltf: { animationStartMode: GLTFLoaderAnimationStartMode.NONE } },
    });
    try {
      const [idle, walk, jog, run] = GROUP_NAMES.map((name, index): Clip => {
        const animation = container.animationGroups.find((group) => group.name === name);
        if (!animation?.targetedAnimations.length) throw new Error(`Missing player animation ${name}`);
        return {
          animation,
          duration: (animation.to - animation.from) / animation.targetedAnimations[0].animation.framePerSecond,
          speed: [0, WALK_SPEED, JOG_SPEED, RUN_SPEED][index],
        };
      });
      const root = container.createRootMesh();
      root.name = "player-avatar";
      root.scaling.setAll(AVATAR_SCALE);
      root.setEnabled(false);
      container.addAllToScene();
      return new PlayerAvatar(container, root, idle, walk, jog, run);
    } catch (error) {
      container.dispose();
      throw error;
    }
  }

  private constructor(
    private readonly container: AssetContainer,
    private readonly root: Mesh,
    private readonly idle: Clip,
    private readonly walk: Clip,
    private readonly jog: Clip,
    private readonly run: Clip,
  ) {
    this.meshes = container.meshes.filter((mesh) => mesh.getTotalVertices() > 0);
    for (const mesh of this.meshes) {
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = false;
      mesh.receiveShadows = true;
    }
    for (const { animation } of [idle, walk, jog, run]) {
      animation.start(true);
      animation.pause();
    }
    drawPose(idle, 0, 1);
  }

  /** The caller owns ground contact. Position is the player capsule's feet, with yaw zero facing +Z. */
  update(position: Vector3, yaw: number, speed: number, dt: number) {
    this.root.position.copyFrom(position);
    this.root.rotation.y = yaw;

    this.idlePhase = (this.idlePhase + dt / this.idle.duration) % 1;
    const lift = saturate((speed - 0.06) / 0.49);
    const gaitWeight = lift * lift * (3 - 2 * lift);
    for (const clip of [this.walk, this.jog, this.run]) clip.animation.weight = 0;
    if (gaitWeight === 0) {
      this.gaitPhase = 0;
      drawPose(this.idle, this.idlePhase, 1);
      return;
    }

    const first = speed <= JOG_SPEED ? this.walk : this.jog;
    const second = speed <= JOG_SPEED ? this.jog : this.run;
    const mix = saturate((speed - first.speed) / (second.speed - first.speed));
    // Both motion clips share gait phase. Match the planted foot's backward
    // travel to world speed so changes in cadence do not reset the footstep.
    const stride = first.speed * first.duration * (1 - mix) + second.speed * second.duration * mix;
    this.gaitPhase = (this.gaitPhase + (dt * speed) / stride) % 1;
    drawPose(this.idle, this.idlePhase, 1 - gaitWeight);
    drawPose(first, this.gaitPhase, gaitWeight * (1 - mix));
    drawPose(second, this.gaitPhase, gaitWeight * mix);
  }

  setVisible(visible: boolean) {
    this.root.setEnabled(visible);
  }

  dispose() {
    this.container.dispose();
  }
}
