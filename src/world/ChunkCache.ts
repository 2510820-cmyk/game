import type { ChunkData } from "./types";

export class ChunkCache {
  private readonly entries = new Map<string, ChunkData>();

  constructor(private readonly capacity: number) {}

  get(id: string) {
    const data = this.entries.get(id);
    if (data) this.set(data);
    return data;
  }

  set(data: ChunkData) {
    this.entries.delete(data.id);
    this.entries.set(data.id, data);
    if (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }

  clear() {
    this.entries.clear();
  }
}
