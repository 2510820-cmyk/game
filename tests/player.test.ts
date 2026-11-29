import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { PlayerMovement } from "../src/player/PlayerMovement";
import type { WorldManifest } from "../src/world/types";

const manifest: WorldManifest = {
  chunkSize: 128,
  bounds: { minX: -64, minZ: -64, maxX: 64, maxZ: 64 },
  spawn: { position: [0, 0], heading: 0 },
  chunks: [],
  attribution: "",
};

describe("player locomotion", () => {
  it("accelerates through walking and running and stops at a solid wall", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.collisionsEnabled = true;
    const wall = CreateBox("wall", { width: 12, height: 4, depth: 1 }, scene);
    wall.position.set(0, 1, 6);
    wall.checkCollisions = true;
    wall.computeWorldMatrix(true);
    const player = new PlayerMovement(scene, manifest);

    const keys = new Set(["KeyW"]);
    const step = (count: number) => {
      for (let frame = 0; frame < count; frame++) player.update(keys, 0, false, 1 / 60);
    };

    try {
      player.initialize();
      expect(player.gait).toBe("idle");
      step(45);
      expect(player.gait).toBe("walk");
      expect(player.speed).toBeCloseTo(1.65, 1);
      keys.add("ShiftLeft");
      step(36);
      expect(player.gait).toBe("run");
      expect(player.speed).toBeCloseTo(4.15, 1);
      step(60);
      expect(player.position.z).toBeGreaterThan(4.9);
      expect(player.position.z).toBeLessThan(5.5);
      expect(player.gait).toBe("idle");
      keys.clear();
      step(30);
      expect(player.speed).toBeLessThan(0.1);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

it("jumps once, lands, then walks up successive curb and stair surfaces", () => {
  const engine = new NullEngine(), scene = new Scene(engine);
  scene.collisionsEnabled = true;
  const player = new PlayerMovement(scene, manifest);
  const keys = new Set<string>();
  try {
    const stone = new StandardMaterial("station stone", scene);
    for (let i = 0; i < 3; i++) {
      const height = (i + 1) * 0.15;
      const step = CreateBox("test/worn-metro-stone", { width: 2, height, depth: 0.51 }, scene);
      step.material = stone;
      step.position.set(0, height / 2, 1 + i * 0.5);
      step.computeWorldMatrix(true);
    }
    player.initialize();
    player.update(keys, 0, false, 1/60, true);
    for (let i = 0; i < 20; i++) player.update(keys, 0, false, 1/60, true);
    expect(player.position.y).toBeGreaterThan(0.7);
    expect(player.grounded).toBe(false);
    for (let i = 0; i < 90; i++) player.update(keys, 0, false, 1/60);
    expect(player.grounded).toBe(true);
    expect(player.position.y).toBeCloseTo(0);
    keys.add("KeyW");
    for (let i = 0; i < 82; i++) player.update(keys, 0, false, 1/60);
    expect(player.position.y).toBeCloseTo(0.45, 1);
  } finally { player.dispose(); scene.dispose(); engine.dispose(); }
});
