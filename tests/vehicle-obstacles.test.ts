import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { expect, it } from "vitest";
import { PhysicsWorld, PHYSICS_STEP } from "../src/physics/PhysicsWorld";
import { VehicleObstacles } from "../src/physics/VehicleObstacles";
import { parkedTraffic } from "../src/rendering/TrafficProps";
import type { ChunkData } from "../src/world/types";

it("keeps the same static bodies across render LOD swaps and removes departed chunks", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const binary = await readFile(join(dirname(createRequire(import.meta.url).resolve("@babylonjs/havok")), "HavokPhysics.wasm"));
  const physics = await PhysicsWorld.create(scene, () => HavokPhysics({ wasmBinary: Uint8Array.from(binary).buffer }));
  const obstacles = new VehicleObstacles(physics, { minX: -128, minZ: -128, maxX: 128, maxZ: 128 });
  const data = JSON.parse(await readFile(new URL("../public/world/chunks/-1_-1.json", import.meta.url), "utf8")) as ChunkData;
  try {
    const foundation = physics.box("game-owned-foundation", new Vector3(0, -.51, 0), new Vector3(256, 1, 256));
    const baseline = [...physics.engine.getBodies()];
    expect(baseline).toHaveLength(5);

    const removeNearView = obstacles.retainChunk(data);
    const full = [...physics.engine.getBodies()];
    expect(full.length).toBe(baseline.length + 1 + data.entrances.length * 3 + parkedTraffic(data).length);
    const removeFarView = obstacles.retainChunk(data);
    expect(physics.engine.getBodies()).toEqual(full);
    removeNearView();
    removeNearView();
    expect(physics.engine.getBodies()).toEqual(full);

    const parked = parkedTraffic(data)[0];
    const probe = physics.engine.raycast(
      new Vector3(parked.position.x, 3, parked.position.z),
      new Vector3(parked.position.x, .1, parked.position.z),
    );
    expect(probe.body?.transformNode.name).toBe(`vehicle-obstacle/${parked.id}`);
    const edge = physics.engine.raycast(new Vector3(123, .6, 0), new Vector3(135, .6, 0));
    expect(edge.body?.transformNode.name).toBe("vehicle-boundary-east");
    expect(edge.hitPointWorld.x).toBeCloseTo(128, 2);

    removeFarView();
    expect(physics.engine.getBodies()).toEqual(baseline);
    obstacles.dispose();
    expect(physics.engine.getBodies()).toEqual([foundation.body]);
  } finally {
    obstacles.dispose();
    physics.dispose();
    scene.dispose();
    engine.dispose();
  }
});

it("blocks a moving body at an OSM wall that crosses its owner's chunk boundary", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const binary = await readFile(join(dirname(createRequire(import.meta.url).resolve("@babylonjs/havok")), "HavokPhysics.wasm"));
  const physics = await PhysicsWorld.create(scene, () => HavokPhysics({ wasmBinary: Uint8Array.from(binary).buffer }));
  const obstacles = new VehicleObstacles(physics, { minX: -128, minZ: -128, maxX: 128, maxZ: 128 });
  try {
    physics.box("foundation", new Vector3(0, -.51, 0), new Vector3(256, 1, 256));
    obstacles.retainChunk({
      id: "-1_0", x: -1, z: 0, entrances: [], roads: [],
      buildings: [{
        id: "osm-test-building", footprint: [[-2, 8], [3, 8], [3, 14], [-2, 14]],
        height: 11, levels: 3, dataSource: "osm", heightSource: "osm",
      }],
    });
    const wall = physics.engine.raycast(new Vector3(1, .8, 6), new Vector3(1, .8, 11));
    expect(wall.body?.transformNode.name).toBe("vehicle-building-walls/-1_0");
    expect(wall.hitPointWorld.z).toBeCloseTo(8, 2);

    const moving = physics.box("dynamic vehicle proxy", new Vector3(1, .55, 6), new Vector3(.8, 1, 1), 500);
    moving.body.setLinearVelocity(new Vector3(0, 0, 8));
    for (let i = 0; i < 50; i++) physics.advance(PHYSICS_STEP);
    expect(moving.node.position.z).toBeGreaterThan(7);
    expect(moving.node.position.z).toBeLessThan(7.58);
  } finally {
    obstacles.dispose();
    physics.dispose();
    scene.dispose();
    engine.dispose();
  }
});
