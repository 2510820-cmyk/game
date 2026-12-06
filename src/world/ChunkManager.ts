import type { Scene } from "@babylonjs/core/scene";
import { ChunkCache } from "./ChunkCache";
import { ChunkLoader } from "./ChunkLoader";
import type { ChunkData, ChunkReference, WorldManifest } from "./types";

interface ChunkView {
  dispose(): void;
}

interface ActiveChunk {
  lod: number;
  view: ChunkView;
}

interface LoadRequest {
  reference: ChunkReference;
  lod: number;
  priority: number;
}

const MAX_LOADS = 2;
const MAX_ACTIVE = 25;
const VIEW_DISTANCE = 245;
const UNLOAD_MARGIN = 35;
const DETAIL_DISTANCE = 115;
const DETAIL_MARGIN = 20;
const RETRY_DELAY = 2500;

export class ChunkManager {
  private readonly active = new Map<string, ActiveChunk>();
  private readonly data = new Map<string, ChunkData>();
  get loadedData(): ReadonlyMap<string, ChunkData> { return this.data; }

  private readonly pending = new Map<string, AbortController>();
  private readonly failures = new Map<string, number>();
  private readonly cache = new ChunkCache(32);
  private wanted = new Map<string, LoadRequest>();
  private disposed = false;

  constructor(
    private readonly manifest: WorldManifest,
    private readonly loader: ChunkLoader,
    private readonly scene: Scene,
    private readonly createView: (data: ChunkData, lod: number) => ChunkView,
    public detailDistance = DETAIL_DISTANCE,
  ) {}

  readyAt(x: number, z: number) {
    const size = this.manifest.chunkSize;
    return this.active.has(`${Math.floor(x / size)}_${Math.floor(z / size)}`);
  }

  get size() {
    return this.active.size;
  }

  async initialize(x: number, z: number) {
    this.select(x, z, 0, 0);
    const queue = [...this.wanted.values()];
    while (queue.length > 0 && !this.disposed) {
      await Promise.all(queue.splice(0, MAX_LOADS).map(request => this.load(request, true)));
    }
  }

  update(x: number, z: number, velocityX: number, velocityZ: number, altitude = 0) {
    if (this.disposed) return;
    this.select(x, z, velocityX, velocityZ, altitude);
    for (const [id, controller] of this.pending) {
      if (!this.wanted.has(id)) controller.abort();
    }
    for (const [id, active] of this.active) {
      if (this.wanted.has(id)) continue;
      active.view.dispose();
      this.active.delete(id);
      this.data.delete(id);
    }
    const now = performance.now();
    // A cached load still builds geometry synchronously after render. Admit
    // one replacement per frame while driving, preserving parallel initial IO.
    let capacity = 1 - this.pending.size;
    for (const request of this.wanted.values()) {
      if (capacity <= 0) break;
      const { id } = request.reference;
      if (this.active.get(id)?.lod === request.lod || this.pending.has(id)) continue;
      if (now < (this.failures.get(id) ?? 0)) continue;
      capacity--;
      void this.load(request, false);
    }
  }

  private select(x: number, z: number, velocityX: number, velocityZ: number, altitude = 0) {
    const size = this.manifest.chunkSize;
    const candidates: LoadRequest[] = [];
    for (const reference of this.manifest.chunks) {
      const minX = reference.x * size;
      const minZ = reference.z * size;
      const distance = Math.hypot(
        Math.max(minX - x, 0, x - minX - size),
        Math.max(minZ - z, 0, z - minZ - size),
      );
      const active = this.active.get(reference.id);
      if (distance > VIEW_DISTANCE + (active ? UNLOAD_MARGIN : 0)) continue;
      const lod = Math.hypot(distance,altitude * .8) <= this.detailDistance + (active?.lod === 0 ? DETAIL_MARGIN : 0) ? 0 : 1;
      const predicted = Math.hypot(
        minX + size / 2 - x - velocityX * 2.5,
        minZ + size / 2 - z - velocityZ * 2.5,
      );
      candidates.push({ reference, lod, priority: distance * 2 + predicted });
    }
    candidates.sort((a, b) => a.priority - b.priority);
    this.wanted = new Map(candidates.slice(0, MAX_ACTIVE).map(request => [request.reference.id, request]));
  }

  private async load(request: LoadRequest, initial: boolean) {
    const { id } = request.reference;
    const controller = new AbortController();
    this.pending.set(id, controller);
    try {
      const data = this.cache.get(id) ?? await this.loader.chunk(request.reference, controller.signal);
      this.cache.set(data);
      if (!initial) {
        await new Promise<void>(resolve => this.scene.onAfterRenderObservable.addOnce(() => resolve()));
      }
      const intended = this.wanted.get(id);
      if (this.disposed || controller.signal.aborted || !intended) return;
      const view = this.createView(data, intended.lod);
      this.active.get(id)?.view.dispose();
      this.active.set(id, { lod: intended.lod, view });
      this.data.set(id, data);
      this.failures.delete(id);
    } catch (error) {
      if (controller.signal.aborted || this.disposed) return;
      if (initial) throw error;
      this.failures.set(id, performance.now() + RETRY_DELAY);
      console.warn(`Chunk load will retry: ${id}`, error);
    } finally {
      this.pending.delete(id);
    }
  }

  dispose() {
    this.disposed = true;
    for (const controller of this.pending.values()) controller.abort();
    for (const active of this.active.values()) active.view.dispose();
    this.active.clear();
    this.data.clear();
    this.failures.clear();
    this.cache.clear();
  }
}
