import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import { cleanFootprint } from "../rendering/BuildingGeometry";
import { parkedTraffic } from "../rendering/TrafficProps";
import type { ChunkData, WorldBounds } from "../world/types";
import type { PhysicsWorld } from "./PhysicsWorld";

type Release = () => void;

interface LoadedObstacles {
  leases: number;
  dispose: Release;
}

const wallMaterial = { friction: 0.45, restitution: 0.04 };
const noRelease = () => {};

/** Retain streamed collision independently of visible LOD and GLB readiness. */
export class VehicleObstacles {
  private readonly chunks = new Map<string, LoadedObstacles>();
  private readonly boundary: Release[] = [];
  private disposed = false;

  constructor(private readonly physics: PhysicsWorld, bounds: WorldBounds) {
    const { minX, minZ, maxX, maxZ } = bounds;
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    const thickness = 2;
    const half = thickness / 2;
    const height = 6;
    const centerY = height / 2 - 0.55;
    const width = maxX - minX + thickness * 2;
    const depth = maxZ - minZ + thickness * 2;
    try {
      this.boundary.push(this.box("vehicle-boundary-west", minX - half, centerY, midZ, thickness, height, depth));
      this.boundary.push(this.box("vehicle-boundary-east", maxX + half, centerY, midZ, thickness, height, depth));
      this.boundary.push(this.box("vehicle-boundary-south", midX, centerY, minZ - half, width, height, thickness));
      this.boundary.push(this.box("vehicle-boundary-north", midX, centerY, maxZ + half, width, height, thickness));
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  retainChunk(data: ChunkData): Release {
    if (this.disposed) return noRelease;
    let entry = this.chunks.get(data.id);
    if (!entry) {
      entry = { leases: 0, dispose: this.buildChunk(data) };
      this.chunks.set(data.id, entry);
    }
    entry.leases++;
    let released = false;
    return () => {
      if (released || this.chunks.get(data.id) !== entry) return;
      released = true;
      if (--entry.leases > 0) return;
      this.chunks.delete(data.id);
      entry.dispose();
    };
  }

  private buildChunk(data: ChunkData): Release {
    const resources: Release[] = [];
    try {
      const shell = this.buildingWalls(data);
      if (shell) resources.push(shell);
      for (const { id, position: { x, y, z }, heading, van } of parkedTraffic(data)) {
        const height = van ? 1.58 : 1.37;
        resources.push(this.box(`vehicle-obstacle/${id}`, x, y + height / 2 + .06, z,
          1.88, height, van ? 4.77 : 4.66, heading));
      }
      for (const { id, position: [x, z], bearing } of data.entrances) {
        // Match the visible granite parapets and preserve the open stair entry.
        const cos = Math.cos(bearing);
        const sin = Math.sin(bearing);
        const parapet = (label: string, u: number, v: number, width: number, depth: number) =>
          this.box(`vehicle-obstacle/${id}/${label}`, x + u * cos + v * sin, .59,
            z - u * sin + v * cos, width, .88, depth, bearing);
        resources.push(parapet("left", -1.42, .80, .274, 5.48));
        resources.push(parapet("right", 1.42, .80, .274, 5.48));
        resources.push(parapet("rear", 0, 3.45, 3.23, .32));
      }
      return () => resources.forEach(release => release());
    } catch (error) {
      resources.forEach(release => release());
      throw error;
    }
  }

  private buildingWalls(data: ChunkData): Release | undefined {
    const positions: number[] = [];
    const indices: number[] = [];
    for (const { footprint, height } of data.buildings) {
      const ring = cleanFootprint(footprint);
      if (ring.length < 3) continue;
      const start = positions.length / 3;
      for (const [x, z] of ring) positions.push(x, -.22, z, x, Math.min(6, height), z);
      for (let i = 0; i < ring.length; i++) {
        const a = start + i * 2;
        const b = start + ((i + 1) % ring.length) * 2;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    if (!indices.length) return undefined;

    const scene = this.physics.scene;
    const name = `vehicle-building-walls/${data.id}`;
    const geometry = new VertexData();
    geometry.positions = positions;
    geometry.indices = indices;
    const mesh = new Mesh(name, scene);
    mesh.isVisible = false;
    mesh.isPickable = false;
    const node = new TransformNode(name, scene);
    let shape: PhysicsShapeMesh | undefined;
    let body: PhysicsBody | undefined;
    try {
      geometry.applyToMesh(mesh);
      shape = new PhysicsShapeMesh(mesh, scene);
      shape.material = wallMaterial;
      body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
      body.shape = shape;
      const builtShape = shape;
      const builtBody = body;
      return () => {
        builtBody.dispose();
        builtShape.dispose();
        node.dispose();
      };
    } catch (error) {
      body?.dispose();
      shape?.dispose();
      node.dispose();
      throw error;
    } finally {
      mesh.dispose();
    }
  }

  private box(name: string, x: number, y: number, z: number, width: number, height: number, depth: number, yaw = 0) {
    const box = this.physics.box(name, new Vector3(x, y, z), new Vector3(width, height, depth), 0, yaw);
    box.shape.material = wallMaterial;
    return box.dispose;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.chunks.values()) entry.dispose();
    this.chunks.clear();
    this.boundary.forEach(release => release());
    this.boundary.length = 0;
  }
}
