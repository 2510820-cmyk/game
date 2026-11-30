import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CHUNK_SIZE, WORLD_ORIGIN, chunkId, projectCoordinate } from '../../src/world/WorldCoordinates.ts'
import { writeSkyline } from './skyline.mjs'

const skyline = process.argv[2] === '--skyline'
const bbox = skyline ? '127.0214,37.4928,127.0376,37.5039' : '127.0252,37.4960,127.0300,37.4999'
const sourceUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`
const root = new URL('../../public/world/', import.meta.url)
const infill = skyline ? [] : JSON.parse(await readFile(new URL('infill.json', import.meta.url), 'utf8'))
const input = process.argv[skyline ? 3 : 2]
const source = input
  ? JSON.parse(await readFile(resolve(input), 'utf8'))
  : await fetch(sourceUrl).then(async response => {
      if (!response.ok) throw new Error(`OSM map request failed (${response.status})`)
      return response.json()
    })

if (!Array.isArray(source.elements)) throw new Error('Expected an OSM 0.6 JSON map extract.')

const bounds = { minX: -CHUNK_SIZE, minZ: -CHUNK_SIZE, maxX: CHUNK_SIZE, maxZ: CHUNK_SIZE }
const projectedNodes = new Map()
const osmWays = new Map()
const relations = []
const mappedPoints = []
const stationNodes = []

const round = number => Math.round(number * 100) / 100
const roundPoint = point => point.map(round)
const size = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const within = ([x, z], area) => x >= area.minX && x < area.maxX && z >= area.minZ && z < area.maxZ
const stretch = (b, meters) => ({
  minX: b.minX - meters, minZ: b.minZ - meters,
  maxX: b.maxX + meters, maxZ: b.maxZ + meters,
})

for (const element of source.elements) {
  if (element.type === 'way') osmWays.set(element.id, element)
  if (element.type === 'relation') relations.push(element)
  if (element.type !== 'node') continue
  const position = projectCoordinate(element.lat, element.lon)
  projectedNodes.set(element.id, position)
  if (!within(position, bounds)) continue
  const tags = element.tags ?? {}
  if (['traffic_signals', 'crossing', 'bus_stop'].includes(tags.highway)) {
    mappedPoints.push({
      id: `node/${element.id}`, position: roundPoint(position), kind: tags.highway, dataSource: 'osm',
      name: tags['name:ko'] ?? tags.name, ref: tags.ref,
    })
  }
  if (tags.railway === 'subway_entrance') stationNodes.push({ element, position })
}

const laneWidths = {
  motorway: 3.45, trunk: 3.35, primary: 3.25, primary_link: 3.20, secondary: 3.20, tertiary: 3.10,
  unclassified: 2.85, residential: 2.80, living_street: 2.65, service: 2.65, busway: 3.25,
}
const footWidths = { footway: 1.9, path: 1.7, pedestrian: 4.5, cycleway: 2.1, steps: 2.1 }
const knownWidths = { ...laneWidths, ...footWidths }
const asphaltRoads = new Set(Object.keys(laneWidths))
const nodesOf = way => way.nodes?.map(id => projectedNodes.get(id))
const groundLevel = tags => tags.location !== 'underground' && !['yes', 'building_passage'].includes(tags.tunnel)
  && tags.covered !== 'yes' && tags.bridge !== 'yes' && Number(tags.layer ?? 0) === 0

function numberTag(value) {
  if (typeof value !== 'string' || !/^\d+(\.\d+)?( ?m)?$/.test(value.trim())) return undefined
  const amount = Number.parseFloat(value)
  return amount > 0 ? amount : undefined
}

function getRoad(way) {
  const tags = way.tags ?? {}
  const kind = tags.highway
  if (!Object.hasOwn(knownWidths, kind) || !groundLevel(tags)) return undefined
  const points = nodesOf(way)
  if (!points || points.length < 2 || points.some(point => !point)) return undefined
  const oneWay = ['yes', '-1', 'true', '1'].includes(tags.oneway) || kind === 'busway'
  const tagLanes = numberTag(tags.lanes)
  const assumedLanes = kind === 'primary' ? (oneWay ? 4 : 6) : (oneWay || !asphaltRoads.has(kind) ? 1 : 2)
  const lanes = Math.min(10, Math.max(1, Math.round(tagLanes ?? assumedLanes)))
  const tagWidth = numberTag(tags.width)
  const width = tagWidth ?? (knownWidths[kind] * (asphaltRoads.has(kind) ? lanes : 1) + (asphaltRoads.has(kind) ? 0.6 : 0))
  return {
    id: `way/${way.id}`, name: tags['name:ko'] ?? tags.name, kind,
    points: tags.oneway === '-1' ? points.toReversed() : points,
    sourceNodeIds: (tags.oneway === '-1' ? way.nodes.toReversed() : way.nodes).map(id => `node/${id}`),
    width: round(width), lanes, oneWay,
    widthSource: tagWidth ? 'osm' : 'estimated', lanesSource: tagLanes ? 'osm' : 'estimated',
    crossing: tags.footway === 'crossing' || undefined,
    surface: tags.surface, speedLimit: numberTag(tags.maxspeed),
    dataSource: 'osm',
  }
}

const roads = [...osmWays.values()].map(getRoad).filter(Boolean)

function closerPoint(from, to, point) {
  const x = to[0] - from[0]
  const z = to[1] - from[1]
  const t = Math.max(0, Math.min(1, ((point[0] - from[0]) * x + (point[1] - from[1]) * z) / (x * x + z * z)))
  return [from[0] + x * t, from[1] + z * t]
}

function createEntrance({ element, position }) {
  let bearing = 0
  let bestDistance = Infinity
  for (const road of roads) {
    if (road.kind !== 'primary') continue
    for (let i = 1; i < road.points.length; i++) {
      const from = road.points[i - 1]
      const to = road.points[i]
      if (size(from, to) < 1) continue
      const nearest = closerPoint(from, to, position)
      const distance = size(nearest, position)
      if (distance >= bestDistance) continue
      bestDistance = distance
      // Choose the road heading with a forward direction away from the junction.
      const alignment = (to[0] - from[0]) * position[0] + (to[1] - from[1]) * position[1]
      bearing = alignment >= 0 ? Math.atan2(to[0] - from[0], to[1] - from[1]) : Math.atan2(from[0] - to[0], from[1] - to[1])
    }
  }
  const ref = element.tags.ref
  const name = ref ? `강남역 ${ref}번 출구` : element.tags['name:ko'] ?? element.tags.name ?? element.tags.description ?? '강남역 출입구'
  return { id: `node/${element.id}`, position: roundPoint(position), name, ref, bearing: round(bearing), dataSource: 'osm' }
}

function clipSegment(a, b, area) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  let start = 0
  let end = 1
  for (const [outward, offset] of [
    [-dx, a[0] - area.minX], [dx, area.maxX - a[0]],
    [-dz, a[1] - area.minZ], [dz, area.maxZ - a[1]],
  ]) {
    if (outward === 0) {
      if (offset < 0) return undefined
      continue
    }
    if (outward < 0) start = Math.max(start, offset / outward)
    if (outward > 0) end = Math.min(end, offset / outward)
    if (start >= end) return undefined
  }
  return { start, end, from: roundPoint([a[0] + dx * start, a[1] + dz * start]), to: roundPoint([a[0] + dx * end, a[1] + dz * end]) }
}

function clippedRoad(road, area, owner, includeSharedEdge = false) {
  const fragments = []
  let points = []
  let sourceNodeIds = []
  let distanceFromStart = 0
  let traveled = 0
  function saveFragment() {
    if (points.length >= 2) fragments.push({
      ...road, id: `${road.id}@${owner}/${fragments.length}`, points, sourceNodeIds, distanceFromStart: round(distanceFromStart),
    })
    points = []
    sourceNodeIds = []
  }
  for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i - 1]
    const b = road.points[i]
    const length = size(a, b)
    const segmentStart = traveled
    traveled += length
    const clip = clipSegment(a, b, area)
    if (!clip) {
      saveFragment()
      continue
    }
    const { start, end, from, to } = clip
    if (size(from, to) < 0.01) continue
    const ridesUpperEdge = (from[0] === area.maxX && to[0] === area.maxX)
      || (from[1] === area.maxZ && to[1] === area.maxZ)
    if (!includeSharedEdge && ridesUpperEdge) {
      saveFragment()
      continue
    }
    if (points.length && size(points.at(-1), from) > 0.001) saveFragment()
    if (!points.length) {
      points.push(from)
      distanceFromStart = segmentStart + start * length
      sourceNodeIds.push(start === 0 ? road.sourceNodeIds[i - 1] : `${road.id}/boundary/${from.join(',')}`)
    }
    points.push(to)
    sourceNodeIds.push(end === 1 ? road.sourceNodeIds[i] : `${road.id}/boundary/${to.join(',')}`)
    if (end < 1) saveFragment()
  }
  saveFragment()
  return fragments
}

function signedArea(points) {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]
    return sum + point[0] * next[1] - point[1] * next[0]
  }, 0) / 2
}

function ringOf(refs) {
  if (refs.length < 4 || refs[0] !== refs.at(-1)) return undefined
  const points = refs.slice(0, -1).map(id => projectedNodes.get(id))
  if (points.some(point => !point)) return undefined
  const ring = points.map(roundPoint).filter((point, index, all) => !index || size(point, all[index - 1]) >= 0.05)
  if (ring.length < 3 || Math.abs(signedArea(ring)) < 4) return undefined
  return signedArea(ring) >= 0 ? ring : ring.reverse()
}

function splitRings(ways) {
  const pending = ways.map(way => [...way.nodes])
  const rings = []
  while (pending.length) {
    const current = pending.shift()
    while (current[0] !== current.at(-1)) {
      const match = pending.findIndex(way => way[0] === current.at(-1) || way.at(-1) === current.at(-1))
      if (match < 0) break
      const [way] = pending.splice(match, 1)
      if (way[0] !== current.at(-1)) way.reverse()
      current.push(...way.slice(1))
    }
    const footprint = ringOf(current)
    if (footprint) rings.push({ footprint, sourceWay: ways.find(way => way.nodes[0] === current[0]) })
  }
  return rings
}

function bboxOf(points) {
  return {
    minX: Math.min(...points.map(point => point[0])), maxX: Math.max(...points.map(point => point[0])),
    minZ: Math.min(...points.map(point => point[1])), maxZ: Math.max(...points.map(point => point[1])),
  }
}

function overlaps(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ
}

function defaultLevels(footprint, tags) {
  const area = Math.abs(signedArea(footprint))
  if (['kiosk', 'shed', 'roof', 'service', 'utility'].includes(tags.building)) return 1
  return area < 70 ? 2 : area < 160 ? 4 : area < 360 ? 6 : 10
}

function makeBuilding(id, footprint, tags) {
  const tagLevels = numberTag(tags['building:levels'])
  const tagHeight = numberTag(tags.height)
  const levels = tagLevels ?? (tagHeight ? Math.max(1, Math.round(tagHeight / 3.8)) : defaultLevels(footprint, tags))
  const height = tagHeight ?? round(levels * (tags.building === 'industrial' ? 4.4 : 3.7) + 0.7)
  return {
    id, footprint, height, levels, name: tags['name:ko'] ?? tags.name,
    dataSource: 'osm', heightSource: tagHeight ? 'osm' : 'estimated', levelsSource: tagLevels ? 'osm' : 'estimated',
  }
}

function greenType(tags) {
  return ['park', 'garden'].includes(tags.leisure) ? tags.leisure
    : ['grass', 'recreation_ground', 'village_green', 'forest'].includes(tags.landuse) ? tags.landuse
    : ['wood', 'scrub', 'grassland'].includes(tags.natural) ? tags.natural
    : undefined
}

const buildings = infill.map(building => ({
  ...building, dataSource: 'authored', heightSource: 'estimated', levelsSource: 'estimated',
}))
const greenSpaces = []
const relationWayIds = new Set()
for (const relation of relations) {
  const tags = relation.tags ?? {}
  const green = greenType(tags)
  if (tags.type !== 'multipolygon' || (!tags.building && !green) || !groundLevel(tags)) continue
  const ways = relation.members.filter(member => member.type === 'way' && member.role === 'outer')
    .map(member => osmWays.get(member.ref)).filter(Boolean)
  if (!ways.length) continue
  for (const way of ways) relationWayIds.add(way.id)
  const rings = splitRings(ways).sort((a, b) => Math.abs(signedArea(b.footprint)) - Math.abs(signedArea(a.footprint)))
  for (const [index, { footprint, sourceWay }] of rings.entries()) {
    const id = `relation/${relation.id}/${index}`
    if (green) greenSpaces.push({ id, footprint, kind: green, dataSource: 'osm' })
    if (!tags.building) continue
    // Height is usually a maximum for the entire complex. Preserve it on one tower
    // and estimate separate volumes for adjoining podiums when no member dimensions exist.
    const mainVolume = relation.id === 8311185 ? sourceWay?.id === 504227054 : index === 0
    const volumeTags = mainVolume ? { ...tags, ...sourceWay?.tags } : {
      building: tags.building, 'name:ko': tags['name:ko'] ?? tags.name, 'building:levels': '4', ...sourceWay?.tags,
    }
    const building = makeBuilding(id, footprint, volumeTags)
    if (!mainVolume && !sourceWay?.tags?.['building:levels']) building.levelsSource = 'estimated'
    buildings.push(building)
  }
}

for (const way of osmWays.values()) {
  const tags = way.tags ?? {}
  const green = greenType(tags)
  if (relationWayIds.has(way.id) || (!tags.building && !green) || !groundLevel(tags)) continue
  const footprint = ringOf(way.nodes)
  if (!footprint) continue
  const id = `way/${way.id}`
  if (tags.building && !['no', 'roof'].includes(tags.building)) buildings.push(makeBuilding(id, footprint, tags))
  if (green) greenSpaces.push({ id, footprint, kind: green, dataSource: 'osm' })
}

function ownerOf(polygon) {
  const box = bboxOf(polygon)
  const limit = (number, min, max) => Math.min(max - 0.01, Math.max(min, number))
  return [
    limit((box.minX + box.maxX) / 2, bounds.minX, bounds.maxX),
    limit((box.minZ + box.maxZ) / 2, bounds.minZ, bounds.maxZ),
  ]
}

const entrances = stationNodes.map(createEntrance)
const backgroundBounds = stretch(bounds, 72)
const backgroundWays = roads.filter(road => asphaltRoads.has(road.kind))
function backgroundAreas(area) {
  const x = []
  const z = []
  if (area.minX === bounds.minX) x.push({ minX: backgroundBounds.minX, maxX: area.minX })
  if (area.maxX === bounds.maxX) x.push({ minX: area.maxX, maxX: backgroundBounds.maxX })
  if (area.minZ === bounds.minZ) z.push({ minZ: backgroundBounds.minZ, maxZ: area.minZ })
  if (area.maxZ === bounds.maxZ) z.push({ minZ: area.maxZ, maxZ: backgroundBounds.maxZ })
  return [
    ...x.map(region => ({ ...area, ...region })),
    ...z.map(region => ({ ...area, ...region })),
    ...x.flatMap(horizontal => z.map(vertical => ({ ...horizontal, ...vertical }))),
  ]
}

if (skyline) {
  await writeSkyline({
    root, sourceUrl, sourceBounds: source.bounds, nearBounds: backgroundBounds, buildings,
    roads: backgroundWays, clippedRoad, bboxOf, overlaps,
  })
} else {
  await writePlayableWorld()
}

async function writePlayableWorld() {
  const chunkRefs = []
  await mkdir(new URL('chunks/', root), { recursive: true })
  await mkdir(new URL('metadata/', root), { recursive: true })
  for (let x = bounds.minX / CHUNK_SIZE; x < bounds.maxX / CHUNK_SIZE; x++) {
    for (let z = bounds.minZ / CHUNK_SIZE; z < bounds.maxZ / CHUNK_SIZE; z++) {
      const id = chunkId(x, z)
      const area = { minX: x * CHUNK_SIZE, minZ: z * CHUNK_SIZE, maxX: (x + 1) * CHUNK_SIZE, maxZ: (z + 1) * CHUNK_SIZE }
      const nearArea = stretch(area, 42)
      const backgroundGround = backgroundAreas(area)
      const localBuildings = buildings.filter(building => within(ownerOf(building.footprint), area))
      const chunk = {
        id, x, z,
        roads: roads.flatMap(road => clippedRoad(road, area, id)),
        backgroundGround,
        backgroundRoads: backgroundGround.flatMap((region, index) =>
          backgroundWays.flatMap(road => clippedRoad(road, region, `${id}-background-${index}`)),
        ),
        adjacentRoads: roads.flatMap(road => clippedRoad(road, nearArea, `${id}-context`, true)),
        buildings: localBuildings.filter(building => overlaps(bboxOf(building.footprint), bounds)),
        backgroundBuildings: localBuildings.filter(building => {
          const box = bboxOf(building.footprint)
          return !overlaps(box, bounds) && overlaps(box, backgroundBounds)
        }),
        entrances: entrances.filter(entry => within(entry.position, area)),
        mappedPoints: mappedPoints.filter(entry => within(entry.position, area)),
        greenSpaces: greenSpaces.filter(space => overlaps(bboxOf(space.footprint), bounds) && within(ownerOf(space.footprint), area)),
      }
      const url = `world/chunks/${id}.json`
      chunkRefs.push({ id, x, z, url })
      await writeFile(new URL(`chunks/${id}.json`, root), JSON.stringify(chunk) + '\n')
      console.log(`${id} · ${chunk.roads.length} road/path fragments · ${chunk.buildings.length} building outlines · ${chunk.entrances.length} station entrances`)
    }
  }

  const manifest = {
    schemaVersion: 1,
    origin: WORLD_ORIGIN,
    bounds,
    chunkSize: CHUNK_SIZE,
    spawn: { position: [-43.296, -33.858], heading: 0.66556 },
    chunks: chunkRefs,
    attribution: '© OpenStreetMap contributors',
    sourceUrl,
    licenseUrl: 'https://www.openstreetmap.org/copyright',
  }
  await writeFile(new URL('metadata/gangnam.json', root), JSON.stringify(manifest, null, 2) + '\n')
}
