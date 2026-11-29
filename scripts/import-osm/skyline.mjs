import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { projectCoordinate, WORLD_ORIGIN } from '../../src/world/WorldCoordinates.ts'

const tileSize = 200

/** Save the separate, visual-only district outside the street-level backdrop. */
export async function writeSkyline({
  root, sourceUrl, sourceBounds, nearBounds, buildings, roads, clippedRoad, bboxOf, overlaps,
}) {
  if (!sourceBounds) throw new Error('Expected bounds in the wider OpenStreetMap extract.')
  const [west, south] = projectCoordinate(sourceBounds.minlat, sourceBounds.minlon)
  const [east, north] = projectCoordinate(sourceBounds.maxlat, sourceBounds.maxlon)
  const bounds = { minX: Math.ceil(west), minZ: Math.ceil(south), maxX: Math.floor(east), maxZ: Math.floor(north) }
  if (bounds.minX >= nearBounds.minX || bounds.maxX <= nearBounds.maxX ||
    bounds.minZ >= nearBounds.minZ || bounds.maxZ <= nearBounds.maxZ) {
    throw new Error('The wider extract must surround the playable district and its near backdrop.')
  }

  const base = new URL('../', root)
  const playable = JSON.parse(await readFile(new URL('metadata/gangnam.json', root), 'utf8'))
  const nearChunks = await Promise.all(playable.chunks.map(async ({ url }) =>
    JSON.parse(await readFile(new URL(url, base), 'utf8')),
  ))
  const nearIds = new Set(nearChunks.flatMap(chunk =>
    [...chunk.buildings, ...chunk.backgroundBuildings].map(building => building.id),
  ))

  const tiles = new Map()
  for (let x = Math.floor(bounds.minX / tileSize); x < Math.ceil(bounds.maxX / tileSize); x++) {
    for (let z = Math.floor(bounds.minZ / tileSize); z < Math.ceil(bounds.maxZ / tileSize); z++) {
      const area = {
        minX: Math.max(bounds.minX, x * tileSize), minZ: Math.max(bounds.minZ, z * tileSize),
        maxX: Math.min(bounds.maxX, (x + 1) * tileSize), maxZ: Math.min(bounds.maxZ, (z + 1) * tileSize),
      }
      if (overlaps(area, nearBounds)) continue
      const id = `${x}_${z}`
      const fragments = roads.flatMap(road => clippedRoad(road, area, `skyline-${id}`)).map(road => ({
        id: road.id, name: road.name, kind: road.kind, points: road.points, width: road.width, widthSource: road.widthSource,
      }))
      tiles.set(id, { id, bounds: area, buildings: [], roads: fragments })
    }
  }

  for (const building of buildings) {
    if (nearIds.has(building.id) || building.height < 2.5) continue
    const area = bboxOf(building.footprint)
    const x = (area.minX + area.maxX) / 2
    const z = (area.minZ + area.maxZ) / 2
    if (x < bounds.minX || x >= bounds.maxX || z < bounds.minZ || z >= bounds.maxZ) continue
    const tile = tiles.get(`${Math.floor(x / tileSize)}_${Math.floor(z / tileSize)}`)
    tile?.buildings.push({
      id: building.id, name: building.name, footprint: building.footprint,
      height: building.height, heightSource: building.heightSource,
    })
  }

  const district = [...tiles.values()]
  const buildingCount = district.reduce((sum, tile) => sum + tile.buildings.length, 0)
  const roadCount = district.reduce((sum, tile) => sum + tile.roads.length, 0)
  const manifest = {
    schemaVersion: 1,
    visualOnly: true,
    origin: WORLD_ORIGIN,
    bounds,
    nearBounds,
    tileSize,
    buildings: buildingCount,
    roads: roadCount,
    data: 'world/skyline/tiles.json',
    attribution: '© OpenStreetMap contributors',
    sourceUrl,
    licenseUrl: 'https://www.openstreetmap.org/copyright',
  }
  await mkdir(new URL('skyline/', root), { recursive: true })
  await writeFile(new URL('skyline/tiles.json', root), JSON.stringify(district) + '\n')
  await writeFile(new URL('metadata/skyline.json', root), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`Skyline · ${tiles.size} tiles · ${buildingCount} mapped buildings · ${roadCount} mapped road fragments`)
}
