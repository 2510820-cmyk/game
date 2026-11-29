import { readFileSync } from 'node:fs'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { describe, expect, it, vi } from 'vitest'
import { loadSkyline, type SkylineManifest, type SkylineTile } from '../src/rendering/Skyline'
import type { ChunkData, Point, Road, WorldManifest } from '../src/world/types'
import { WORLD_ORIGIN } from '../src/world/WorldCoordinates'

function readPublic<T>(path: string): T {
  return JSON.parse(readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8')) as T
}

const playable = readPublic<WorldManifest>('world/metadata/gangnam.json')
const near = playable.chunks.map(chunk => readPublic<ChunkData>(chunk.url))
const skyline = readPublic<SkylineManifest>('world/metadata/skyline.json')
const tiles = readPublic<SkylineTile[]>(skyline.data)

describe('visual-only Gangnam skyline', () => {
  it('adds distant OSM geometry without replacing playable or near-backdrop assets', () => {
    expect(skyline.visualOnly).toBe(true)
    expect(skyline.origin).toEqual(WORLD_ORIGIN)
    expect(playable.chunks).toHaveLength(4)
    expect(playable.bounds).toEqual({ minX: -128, minZ: -128, maxX: 128, maxZ: 128 })

    const extents = skyline.nearBounds
    expect(tiles.every(({ bounds }) =>
      bounds.minX >= extents.maxX || bounds.maxX <= extents.minX ||
      bounds.minZ >= extents.maxZ || bounds.maxZ <= extents.minZ,
    )).toBe(true)

    const buildings = tiles.flatMap(tile => tile.buildings)
    const nearIds = new Set(near.flatMap(chunk =>
      [...chunk.buildings, ...(chunk.backgroundBuildings ?? [])].map(building => building.id),
    ))
    expect(buildings).toHaveLength(skyline.buildings)
    expect(buildings.every(building => !nearIds.has(building.id))).toBe(true)
    expect(buildings.some(building => building.name === '강남파이낸스센터' && building.heightSource === 'osm')).toBe(true)
  })

  it('preserves outer boulevard centerlines at the 200-meter backdrop seam', () => {
    const main = near.flatMap(chunk => chunk.backgroundRoads ?? []).filter(road => road.kind === 'primary')
    const distant = tiles.flatMap(tile => tile.roads)
    const onSeam = ([x, z]: Point) => Math.max(Math.abs(x), Math.abs(z)) === 200
    const endpoints = (road: Road) => [road.points[0], road.points[road.points.length - 1]]
    let matched = 0
    for (const road of main) {
      const source = road.id.split('@', 1)[0]
      for (const endpoint of endpoints(road).filter(onSeam)) {
        const continuation = distant.find(candidate =>
          candidate.id.startsWith(`${source}@`) && candidate.width === road.width
          && candidate.points.some(point => point[0] === endpoint[0] && point[1] === endpoint[1]),
        )
        expect(continuation).toBeDefined()
        matched++
      }
    }
    expect(matched).toBe(8)
    const teheran = distant.filter(road => road.name === '테헤란로')
    expect(Math.max(...teheran.flatMap(road => road.points.map(([x]) => x)))).toBeGreaterThan(800)
  })

  it('builds and releases only visual meshes when graphics distance changes', async () => {
    const selected = tiles.filter(tile => tile.id === '0_1' || tile.id === '3_0')
    const engine = new NullEngine()
    const scene = new Scene(engine)
    vi.stubGlobal('fetch', async (path: string) => Response.json(path.endsWith('skyline.json') ? skyline : selected))
    try {
      const backdrop = await loadSkyline(scene, 0)
      expect(scene.meshes).toHaveLength(0)
      backdrop.setRadius(240)
      expect(scene.meshes.map(mesh => mesh.name)).toEqual(['skyline-0_1'])
      expect(scene.meshes[0].checkCollisions).toBe(false)
      expect(scene.meshes[0].isPickable).toBe(false)
      backdrop.setRadius(650)
      expect(scene.meshes).toHaveLength(2)
      backdrop.setRadius(0)
      expect(scene.meshes.every(mesh => !mesh.isEnabled())).toBe(true)
      backdrop.dispose()
      backdrop.setRadius(650)
      expect(scene.meshes).toHaveLength(0)
    } finally {
      vi.unstubAllGlobals()
      scene.dispose()
      engine.dispose()
    }
  })
})
