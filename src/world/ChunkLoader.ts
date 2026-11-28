import type { ChunkData, ChunkReference, WorldManifest } from "./types";

export class ChunkLoader {
  constructor(private readonly baseUrl = import.meta.env.BASE_URL) {}

  manifest() {
    return this.read<WorldManifest>("world/metadata/gangnam.json");
  }

  async chunk(reference: ChunkReference, signal: AbortSignal) {
    const data = await this.read<ChunkData>(reference.url, signal);
    if (data.id !== reference.id || data.x !== reference.x || data.z !== reference.z) {
      throw new Error(`Mismatched chunk data: ${reference.id}`);
    }
    return data;
  }

  private async read<T>(path: string, signal?: AbortSignal): Promise<T> {
    const response = await fetch(this.baseUrl + path.replace(/^\/+/, ""), { signal });
    if (!response.ok) throw new Error(`Cannot load ${path} (HTTP ${response.status})`);
    return response.json() as Promise<T>;
  }
}
