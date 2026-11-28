import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHUNK_SIZE, WORLD_ORIGIN, chunkId, chunkIndex, projectCoordinate } from '../src/world/WorldCoordinates'
import type { ChunkData, Point, WorldManifest } from '../src/world/types'

function readWorldFile<T>(path: string): T {
  return JSON.parse(readFileSync(new URL(`../public/world/${path}`, import.meta.url), 'utf8')) as T
}

const manifest = readWorldFile<WorldManifest>('metadata/gangnam.json')
const chunks = manifest.chunks.map(chunk => readWorldFile<ChunkData>(`chunks/${chunk.id}.json`))

describe('Gangnam world coordinates', () => {
  it('projects the station as the origin and sends east and north to positive axes in meters', () => {
    const { latitude, longitude } = WORLD_ORIGIN
    expect(projectCoordinate(latitude, longitude)).toEqual([0, 0])

    const [eastX, eastZ] = projectCoordinate(latitude, longitude + 0.001)
    const [northX, northZ] = projectCoordinate(latitude + 0.001, longitude)
    expect(eastX).toBeCloseTo(88.43, 1)
    expect(eastZ).toBe(0)
    expect(northX).toBe(0)
    expect(northZ).toBeCloseTo(110.99, 1)
  })

  it('selects a consistent owner at signed grid boundaries', () => {
    expect(chunkIndex(-0.01, 127.99)).toEqual([-1, 0])
    expect(chunkIndex(0, 128)).toEqual([0, 1])
    expect(chunkIndex(-128, -128.01)).toEqual([-1, -2])
  })
})

describe('static Gangnam world', () => {
  it('covers the initial square with four 128-meter chunks and a valid spawn', () => {
    expect(manifest.chunkSize).toBe(CHUNK_SIZE)
    expect(manifest.bounds).toEqual({ minX: -128, minZ: -128, maxX: 128, maxZ: 128 })
    expect(manifest.chunks.map(chunk => chunk.id).sort()).toEqual(['-1_-1', '-1_0', '0_-1', '0_0'])
    expect(manifest.attribution).toContain('OpenStreetMap')
    expect(Number.isFinite(manifest.spawn.heading)).toBe(true)

    const [x, z] = chunkIndex(...manifest.spawn.position)
    expect(manifest.chunks.some(chunk => chunk.id === chunkId(x, z))).toBe(true)

    for (const [index, chunk] of chunks.entries()) {
      const reference = manifest.chunks[index]
      expect(chunk.id).toBe(chunkId(chunk.x, chunk.z))
      expect([chunk.id, chunk.x, chunk.z]).toEqual([reference.id, reference.x, reference.z])
      expect(reference.url).toBe(`world/chunks/${chunk.id}.json`)
    }
  })

  it('contains mapped routes, building shapes and subway entrances with unique owners', () => {
    const osmRoads = chunks.flatMap(chunk => chunk.roads).filter(road => road.dataSource === 'osm')
    const names = osmRoads.map(road => road.name)
    expect(names).toEqual(expect.arrayContaining(['강남대로', '테헤란로']))

    const buildings = chunks.flatMap(chunk => chunk.buildings)
    expect(buildings.length).toBeGreaterThan(20)
    expect(new Set(buildings.map(building => building.id)).size).toBe(buildings.length)
    for (const building of buildings) {
      expect(building.footprint.length).toBeGreaterThanOrEqual(3)
      expect(building.height).toBeGreaterThan(0)
      expect(['osm', 'estimated']).toContain(building.heightSource)
    }

    const entrances = chunks.flatMap(chunk => chunk.entrances)
    expect(entrances.filter(entrance => entrance.dataSource === 'osm').length).toBeGreaterThan(0)
    expect(new Set(entrances.map(entrance => entrance.id)).size).toBe(entrances.length)
  })

  it('clips road centerlines to their owning chunk and joins both internal seams', () => {
    const seamSides = [new Map<string, Set<number>>(), new Map<string, Set<number>>()]

    for (const chunk of chunks) {
      const minimum = [chunk.x * CHUNK_SIZE, chunk.z * CHUNK_SIZE]
      const recordSeam = (sourceId: string, point: Point) => {
        for (const axis of [0, 1]) {
          if (Math.abs(point[axis]) > 0.001) continue
          const key = `${sourceId}:${point[1 - axis].toFixed(2)}`
          const seen = seamSides[axis].get(key) ?? new Set<number>()
          seen.add(Math.sign(minimum[axis]))
          seamSides[axis].set(key, seen)
        }
      }

      for (const road of chunk.roads) {
        expect(road.points.length).toBeGreaterThanOrEqual(2)
        for (const point of road.points) {
          for (const [axis, coordinate] of point.entries()) {
            expect(coordinate).toBeGreaterThanOrEqual(minimum[axis] - 0.001)
            expect(coordinate).toBeLessThanOrEqual(minimum[axis] + CHUNK_SIZE + 0.001)
          }
        }
        if (road.dataSource === 'osm') {
          const sourceId = road.id.split('@')[0]
          recordSeam(sourceId, road.points[0])
          recordSeam(sourceId, road.points[road.points.length - 1])
        }
      }
    }

    for (const axis of seamSides) {
      expect([...axis.values()].some(sides => sides.size === 2)).toBe(true)
    }
  })
})
