import type { Scene } from '@babylonjs/core'
import { expect, it, vi } from 'vitest'
import { ChunkLoader } from '../src/world/ChunkLoader'
import { ChunkManager } from '../src/world/ChunkManager'
import type { ChunkData, ChunkReference, WorldManifest } from '../src/world/types'

it('streams nearby chunks, disposes departed views and reuses cached data when returning', async () => {
  const west: ChunkReference = { id: '0_0', x: 0, z: 0, url: 'west.json' }
  const east: ChunkReference = { id: '6_0', x: 6, z: 0, url: 'east.json' }
  const manifest: WorldManifest = {
    chunkSize: 128,
    bounds: { minX: 0, minZ: 0, maxX: 896, maxZ: 128 },
    spawn: { position: [12, 12], heading: 0 },
    chunks: [west, east],
    attribution: 'Test fixtures',
  }
  const loader = new ChunkLoader('/')
  const load = vi.spyOn(loader, 'chunk').mockImplementation(async ({ id, x, z }): Promise<ChunkData> => ({
    id,
    x,
    z,
    roads: [],
    buildings: [],
    entrances: [],
  }))
  const scene = {
    onAfterRenderObservable: { addOnce: (afterFrame: () => void) => queueMicrotask(afterFrame) },
  } as unknown as Scene
  const createView = vi.fn((_data: ChunkData, _lod: number) => ({ dispose: vi.fn() }))
  const manager = new ChunkManager(manifest, loader, scene, createView)

  try {
    await manager.initialize(12, 12)
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenLastCalledWith(west, expect.any(AbortSignal))
    expect(createView).toHaveBeenLastCalledWith(expect.objectContaining({ id: west.id }), 0)
    const firstWestView = createView.mock.results[0].value

    manager.update(780, 12, 0, 0)
    await vi.waitFor(() => expect(createView).toHaveBeenCalledTimes(2))
    expect(firstWestView.dispose).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenLastCalledWith(east, expect.any(AbortSignal))
    expect(createView).toHaveBeenLastCalledWith(expect.objectContaining({ id: east.id }), 0)
    const eastView = createView.mock.results[1].value

    manager.update(12, 12, 0, 0)
    await vi.waitFor(() => expect(createView).toHaveBeenCalledTimes(3))
    expect(eastView.dispose).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledTimes(2)
    expect(createView).toHaveBeenLastCalledWith(expect.objectContaining({ id: west.id }), 0)
    expect(manager.size).toBe(1)
  } finally {
    manager.dispose()
  }

  expect(createView.mock.results[2].value.dispose).toHaveBeenCalledTimes(1)
  expect(manager.size).toBe(0)
})
