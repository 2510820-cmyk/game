import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { AssetPlacement } from '../assets/AssetRegistry'
import type { ChunkData, Point, Road, WorldBounds } from '../world/types'
import { roadConnections, sourceRoadId } from './RoadConnections'
import { StreetProps } from './StreetProps'
import { StreetSurfaces, streetPalette } from './StreetSurfaces'

interface Alignment {
  from: Point
  dx: number
  dz: number
}

interface Segment extends Alignment {
  road: Road
  to: Point
  length: number
}

interface Crossing {
  center: Point
  direction: Point
  halfWidth: number
  depth: number
}

const plazaY = -0.013
const roadY = 0.012
const paintY = 0.026
const sidewalkY = 0.15
const east: Point = [0.933, 0.36]
const north: Point = [-east[1], east[0]]
const junction: Point = [0, 2]
const gangnamJunction: Crossing[] = [
  { center: [40, 17.4], direction: east, halfWidth: 21, depth: 4 },
  { center: [-41, -13.8], direction: [-east[0], -east[1]], halfWidth: 20, depth: 4 },
  { center: [-14.5, 39.6], direction: north, halfWidth: 21, depth: 4 },
  { center: [15.4, -38], direction: [-north[0], -north[1]], halfWidth: 20, depth: 4 },
]

function isBoulevard(road: Road) {
  return road.kind === 'primary' && road.width >= 8
}

function isPedestrian(road: Road) {
  return ['footway', 'pedestrian', 'path', 'steps', 'cycleway'].includes(road.kind)
}

function segments(roads: Road[]) {
  return roads.flatMap(road => road.points.slice(1).flatMap((to, i): Segment[] => {
    const from = road.points[i]
    const x = to[0] - from[0]
    const z = to[1] - from[1]
    const length = Math.hypot(x, z)
    return length > 0.01 ? [{ road, from, to, dx: x / length, dz: z / length, length }] : []
  }))
}

function at(segment: Alignment, distance: number, offset: number): Point {
  return [
    segment.from[0] + segment.dx * distance - segment.dz * offset,
    segment.from[1] + segment.dz * distance + segment.dx * offset,
  ]
}

function distanceToSegment(point: Point, segment: Segment) {
  const x = point[0] - segment.from[0]
  const z = point[1] - segment.from[1]
  const distance = Math.max(0, Math.min(segment.length, x * segment.dx + z * segment.dz))
  return Math.hypot(x - segment.dx * distance, z - segment.dz * distance)
}

function pointInFootprint(point: Point, ring: Point[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, z] = ring[i]
    const [lastX, lastZ] = ring[j]
    if ((z > point[1]) !== (lastZ > point[1])
        && point[0] < ((lastX - x) * (point[1] - z)) / (lastZ - z) + x) inside = !inside
  }
  return inside
}

function belongsToChunk(point: Point, chunk: ChunkData, size: number) {
  return Math.floor(point[0] / size) === chunk.x && Math.floor(point[1] / size) === chunk.z
}

function roadStrip(section: Alignment, start: number, end: number, left: number, right: number) {
  return [at(section, start, left), at(section, end, left), at(section, end, right), at(section, start, right)]
}

function axis(center: Point, direction: Point): Alignment {
  return { from: center, dx: direction[0], dz: direction[1] }
}

// The surveyed centerlines omit the continuous asphalt between the through and turning lanes.
const junctionDeck: Point[][] = (() => {
  const center = axis(junction, east)
  // Mapped center nodes lie about 9 m either side of each axis. Half
  // widths of the 3–5 lane branches are 5.18–8.43 m. Beyond their
  // meeting point let the surveyed arm meshes and sidewalks define the curb.
  const pavedHalfWidth = 18.2
  const corners: Point[] = []
  for (const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
    corners.push(at(center,u*pavedHalfWidth,v*pavedHalfWidth))
  }
  const arms = gangnamJunction.map(({direction}) =>
    roadStrip(axis(junction,direction), pavedHalfWidth, 43, -pavedHalfWidth, pavedHalfWidth))
  // Fill the apron inside each right-turn arc. The rectangular through lanes
  // otherwise expose four triangular pieces of the underlying plaza.
  const aprons: Point[][] = []
  const radius = 14
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const corner = at(center, sx*pavedHalfWidth, sz*pavedHalfWidth)
    let previous = at(center, sx*(pavedHalfWidth+radius), sz*pavedHalfWidth)
    for (let segment=1; segment<=10; segment++) {
      const angle = segment*Math.PI/20
      const next = at(center,sx*(pavedHalfWidth+radius*(1-Math.sin(angle))),
        sz*(pavedHalfWidth+radius*(1-Math.cos(angle))))
      const face = [corner,previous,next]
      aprons.push(sx*sz > 0 ? face : face.reverse())
      previous = next
    }
  }
  return [corners,...arms,...aprons]
})()

function inJunctionDeck(point: Point) {
  return junctionDeck.some(ring => pointInFootprint(point, ring))
}

function proceduralSeed(point: Point) {
  return (Math.imul(Math.round(point[0] * 19), 20341) ^ Math.imul(Math.round(point[1] * 23), 52067)) >>> 0
}

function bendOffset(atPoint: Point, before: Segment, after: Segment, halfWidth: number): Point {
  const scale = Math.max(0.65, 1 + before.dx * after.dx + before.dz * after.dz)
  return [
    atPoint[0] - ((before.dz + after.dz) / scale) * halfWidth,
    atPoint[1] + ((before.dx + after.dx) / scale) * halfWidth,
  ]
}

function distanceToJunction([x, z]: Point) {
  return Math.hypot(x - junction[0], z - junction[1])
}

function inCrossingArea(point: Point, margin = 2) {
  return gangnamJunction.some(crossing => {
    const dx = point[0] - crossing.center[0]
    const dz = point[1] - crossing.center[1]
    const [tx, tz] = crossing.direction
    return Math.abs(dx * tx + dz * tz) < crossing.depth * 0.5 + margin
      && Math.abs(-dx * tz + dz * tx) < crossing.halfWidth + 1
  })
}

function turnGuides(
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, context: Segment[],
) {
  const nodes = new Map<string, { inbound: Segment[]; outbound: Segment[] }>()
  for (const segment of context) {
    if (!segment.road.oneWay || !isBoulevard(segment.road)) continue
    const points = segment.road.points
    const source = segment.road.sourceNodeIds
    if (source?.length !== points.length) continue
    const index = points.indexOf(segment.from)
    for (const [point, id, direction] of [
      [segment.from, source[index], 'outbound'],
      [segment.to, source[index + 1], 'inbound'],
    ] as const) {
      if (!id?.startsWith('node/') || distanceToJunction(point) > 19) continue
      const entry = nodes.get(id) ?? { inbound: [], outbound: [] }
      entry[direction].push(segment)
      nodes.set(id, entry)
    }
  }

  // Keep one illustrative main approach. Opposing inferred paths can cross when
  // the mapped road junctions include no lane-level paint geometry.
  for (const { inbound, outbound } of nodes.values()) {
    for (const incoming of inbound) {
      if (incoming.road.name !== '강남대로' || incoming.dz <= 0.82) continue
      for (const outgoing of outbound) {
        const leftTurn = incoming.dx * outgoing.dz - incoming.dz * outgoing.dx
        if (leftTurn < .82) continue
        const pivot = incoming.to
        const from = at(axis(pivot, [incoming.dx, incoming.dz]), -23, -1.15)
        const to = at(axis(pivot, [outgoing.dx, outgoing.dz]), 24, -1.15)
        const curve = (t: number): Point => {
          const s = 1 - t
          return [
            s * s * from[0] + 2 * s * t * pivot[0] + t * t * to[0],
            s * s * from[1] + 2 * s * t * pivot[1] + t * t * to[1],
          ]
        }
        for (let dash = .04; dash < .94; dash += .085) {
          const start = curve(dash)
          const end = curve(dash + .041)
          if (!inJunctionDeck(start) || !inJunctionDeck(end)
              || inCrossingArea(start, 1) || inCrossingArea(end, 1)) continue
          const dx = end[0] - start[0]
          const dz = end[1] - start[1]
          const length = Math.hypot(dx, dz)
          const guide = axis(start, [dx / length, dz / length])
          geometry.flat(palette.guide, roadStrip(guide, 0, length, -.085, .085), paintY + .002)
        }
        return
      }
    }
  }
}

function makeRoad(
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, road: Road, lod: number,
) {
  if (road.crossing) return
  const path = segments([road])
  const half = road.width * 0.5
  const pedestrian = isPedestrian(road)
  const y = pedestrian ? sidewalkY - 0.005 : roadY + (road.kind.endsWith('_link') ? 0.002 : 0)
  let traveled = 0
  const first = path[0]
  const phaseOrigin = road.distanceFromStart ?? (first ? first.from[0] * first.dx + first.from[1] * first.dz : 0)
  path.forEach((section, i) => {
    const midpoint = at(section, section.length * .5, 0)
    const junctionLink = road.kind.endsWith('_link') && distanceToJunction(midpoint) < 60
    const surface = pedestrian ? palette.sidewalk : isBoulevard(road) || junctionLink ? palette.boulevard : palette.asphalt
    const leftStart = i === 0 ? at(section, 0, -half) : bendOffset(section.from, path[i - 1], section, -half)
    const rightStart = i === 0 ? at(section, 0, half) : bendOffset(section.from, path[i - 1], section, half)
    const leftEnd = i === path.length - 1 ? at(section, section.length, -half) : bendOffset(section.to, section, path[i + 1], -half)
    const rightEnd = i === path.length - 1 ? at(section, section.length, half) : bendOffset(section.to, section, path[i + 1], half)
    const strip = [leftStart, leftEnd, rightEnd, rightStart]
    if (!pedestrian || !inJunctionDeck(at(section, section.length * 0.5, 0))) {
      if (road.name === '서초대로' && isBoulevard(road) && lod < 2) {
        // Interpolate between the mitered edges. Both tracks therefore meet
        // across bends and chunk cuts without a separate decal or depth bias.
        const lanes = Math.max(1, Math.min(8, road.lanes))
        const mix = (a: Point, b: Point, u: number): Point =>
          [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
        const wear = [[0,.89],[.17,.93],[.26,.73],[.34,.81],[.5,1],[.67,.83],[.75,.74],[.86,.92],[1,.89]]
        for (let lane = 0; lane < lanes; lane++) {
          for (let j = 1; j < wear.length; j++) {
            const [a, ta] = wear[j - 1], [b, tb] = wear[j]
            const u = (lane + a) / lanes, v = (lane + b) / lanes
            geometry.flat(surface, [mix(leftStart,rightStart,u), mix(leftEnd,rightEnd,u),
              mix(leftEnd,rightEnd,v), mix(leftStart,rightStart,v)], y, undefined, [ta,ta,tb,tb])
          }
        }
      } else geometry.flat(surface, strip, y)
    }

    if (!pedestrian && road.width >= 5.8 && (lod < 2 || isBoulevard(road))) {
      const major = isBoulevard(road)
      const count = Math.max(1, Math.min(8, road.lanes))
      const laneWidth = road.width / count
      if (major) {
        for (const side of [-1, 1]) {
          const edge = side * (half - 0.21)
          for (let start = 0; start < section.length; start += 2.7) {
            const end = Math.min(section.length, start + 2.7)
            const sample = at(section, (start + end) * 0.5, edge)
            if (distanceToJunction(sample) > 50)
              geometry.flat(palette.white, roadStrip(section, start, end, edge - 0.08, edge + 0.08), paintY)
          }
        }
      }
      const phase = phaseOrigin + traveled
      if (major && lod === 0 && section.length > 8.6) {
        const seam = ((phase % 23) + 23) % 23
        for (let t = 8 - seam; t < section.length - 4; t += 23) {
          if (t < 2.6) continue
          const offset = (proceduralSeed(at(section, t, 0)) % 2 ? 1 : -1) * half * .49
          const center = at(section, t, offset)
          if (distanceToJunction(center) < 54 || inCrossingArea(center, 3.5)) continue
          geometry.flat(palette.asphaltRepair, [
            at(section, t - 2.12, offset - .78), at(section, t + 3.52, offset - .65),
            at(section, t + 3.68, offset + .41), at(section, t - 1.84, offset + .59),
          ], roadY + .007)
        }
      }
      if (major && lod === 0 && road.oneWay) {
        const x = section.from[0] - junction[0]
        const z = section.from[1] - junction[1]
        const along = x * section.dx + z * section.dz
        const squareRoot = 61 ** 2 - x ** 2 - z ** 2 + along ** 2
        const arrow = squareRoot > 0 ? -along - Math.sqrt(squareRoot) : -1
        if (arrow > 2.7 && arrow < section.length - 1.7) {
          for (let lane = 0; lane < count; lane++) {
            const lateral = -half + (lane + 0.5) * laneWidth
            geometry.flat(palette.white, roadStrip(section, arrow - 1.9, arrow + 0.24, lateral - 0.105, lateral + 0.105), paintY)
            geometry.flat(palette.white, [
              at(section, arrow + 0.23, lateral - 0.47),
              at(section, arrow + 1.63, lateral),
              at(section, arrow + 0.23, lateral + 0.47),
            ], paintY)
          }
        }
      }
      for (let lane = 1; lane < count; lane++) {
        const lateral = -half + lane * laneWidth
        const opposing = !road.oneWay && lane === Math.ceil(count * 0.5)
        const transit = major && road.oneWay && count >= 4 &&
          lane === count - 1 && road.name === '강남대로'
        if (!opposing && !transit) {
          // Split at the intersection clearance circle in world space so chunk
          // cuts change neither the dash phase nor the road's termination.
          const startPoint = at(section,0,lateral)
          const x=startPoint[0]-junction[0], z=startPoint[1]-junction[1]
          const projection=x*section.dx+z*section.dz
          const disc=projection*projection+44*44-x*x-z*z
          const cuts=[0,section.length]
          if(major && disc>0) for(const t of [-projection-Math.sqrt(disc),-projection+Math.sqrt(disc)])
            if(t>0 && t<section.length)cuts.push(t)
          cuts.sort((a,b)=>a-b)
          for(let j=1;j<cuts.length;j++){
            const a=cuts[j-1], b=cuts[j]
            const midpoint=at(section,(a+b)/2,lateral)
            if ((major && distanceToJunction(midpoint)<44) || inCrossingArea(midpoint,1.8))continue
            const v1=(phase+a)/8,v2=(phase+b)/8
            geometry.flat(palette.lane, roadStrip(section,a,b,lateral-.5,lateral+.5),paintY,
              [[0,v1],[0,v2],[1,v2],[1,v1]])
          }
          continue
        }
        const interval = opposing ? 2 : 8
        const dash = opposing ? 2 : 3.6
        let start = -((phase % interval + interval) % interval)
        for (; start < section.length; start += interval) {
          const from = Math.max(0, start)
          const to = Math.min(section.length, start + dash)
          if (to <= from) continue
          const midpoint = at(section, (from + to) * 0.5, lateral)
          if ((major && distanceToJunction(midpoint) < 48) || inCrossingArea(midpoint, 1.8)) continue
          const busApproach = transit && distanceToJunction(midpoint) > 74
          const mat = opposing ? palette.warm : busApproach ? palette.blue : palette.white
          const width = busApproach ? 0.14 : 0.072
          geometry.flat(mat, roadStrip(section, from, to, lateral - width, lateral + width), paintY)
        }
      }
    }
    traveled += section.length
  })
}

function roadIsCovered(point: Point, context: Segment[], except?: Road, padding = 0) {
  const excluded = except && sourceRoadId(except)
  return context.some(segment =>
    (!excluded || sourceRoadId(segment.road) !== excluded)
    && !isPedestrian(segment.road)
    && distanceToSegment(point, segment) < segment.road.width * 0.5 + padding,
  )
}

function sidewalkWidth(road: Road) {
  if (isPedestrian(road) || road.kind.endsWith('_link')) return 0
  if (isBoulevard(road)) return 4.8
  return road.width > 5 ? 1.65 : 0
}

function gutterGrate(geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, section: Segment, distance: number, offset: number) {
  geometry.flat(palette.dark, roadStrip(section, distance - 0.35, distance + 0.35, offset - 0.16, offset + 0.16), paintY)
  for (let slat = -0.29; slat <= 0.31; slat += 0.095) {
    geometry.flat(palette.iron, roadStrip(section, distance + slat - 0.025, distance + slat + 0.025, offset - 0.14, offset + 0.14), paintY + 0.002)
  }
}

function manhole(geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, [x, z]: Point) {
  function circle(radius: number): Point[] {
    return Array.from({ length: 14 }, (_, i) => {
      const angle = i / 14 * 2 * Math.PI
      return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius]
    })
  }
  geometry.flat(palette.dark, circle(0.36), paintY - 0.005)
  geometry.flat(palette.iron, circle(0.315), paintY - 0.003)
  // Recessed grip slots on the iron lid share the existing drain batch.
  for (let i=-2;i<=2;i++) {
    const offset = i * .094
    const span = Math.sqrt(.24 ** 2 - offset ** 2)
    geometry.flat(palette.dark, [[x-span,z+offset],[x+span,z+offset],
      [x+span,z+offset+.015],[x-span,z+offset+.015]], paintY-.001)
  }
}

function sidewalks(
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, section: Segment, context: Segment[],
  highDetail: boolean,
) {
  const width = sidewalkWidth(section.road)
  if (!width) return
  const half = section.road.width * 0.5
  for (const side of [-1, 1]) {
    const inside = side * (half - 0.02)
    const outside = side * (half + width)
    const chamfer = side * (half + 0.18)
    let start: number | undefined
    const steps = Math.ceil(section.length / 1.4)
    const step = section.length / steps
    for (let sample = 0; sample <= steps; sample++) {
      const distance = sample * step
      const concrete = at(section, distance, inside + side * 0.55)
      const roadOnSide = roadIsCovered(concrete, context, section.road, 0.1)
      const central = [inside, (inside + outside) * 0.5, outside]
        .some(offset => inJunctionDeck(at(section, distance, offset)))
      const skip = roadOnSide || central || inCrossingArea(concrete, 0.25)
      if (!skip && start === undefined) start = distance
      if ((!skip && sample < steps) || start === undefined) continue
      const t = skip ? distance - step : distance
      if (t > start + 0.15) {
        const top = [at(section, start, chamfer), at(section, t, chamfer), at(section, t, outside), at(section, start, outside)]
        const facing = [at(section, start, inside), at(section, t, inside)]
        const order = <T,>(points: T[]) => side === 1 ? points : points.reverse()
        const startUV = (section.from[0] * section.dx + section.from[1] * section.dz + start) / 3.52
        const endUV = startUV + (t - start) / 3.52
        const widthUV = width / 3.52
        const west = section.road.name === '서초대로'
        geometry.flat(west ? palette.forecourt : palette.sidewalk, order(top), sidewalkY, order<Point>([[startUV, 0], [endUV, 0], [endUV, widthUV], [startUV, widthUV]]))
        geometry.face(palette.curb, order([
          [facing[0][0], roadY, facing[0][1]], [facing[1][0], roadY, facing[1][1]],
          [facing[1][0], sidewalkY - 0.03, facing[1][1]], [facing[0][0], sidewalkY - 0.03, facing[0][1]],
        ]))
        geometry.face(palette.curbBevel, order([
          [facing[0][0], sidewalkY - 0.03, facing[0][1]], [facing[1][0], sidewalkY - 0.03, facing[1][1]],
          [top[side === 1 ? 1 : 2][0], sidewalkY, top[side === 1 ? 1 : 2][1]],
          [top[side === 1 ? 0 : 3][0], sidewalkY, top[side === 1 ? 0 : 3][1]],
        ]))
        if (west) {
          // Edge courses run along usable sidewalk segments, breaking at crossings and driveways.
          geometry.flat(palette.curb, order(roadStrip(section, start, t, chamfer, chamfer + side * .38)), sidewalkY + .003)
          for (let joint = start + 1.15; joint < t - .02; joint += 1.15)
            geometry.flat(palette.iron, order(roadStrip(section, joint, joint + .015, chamfer, chamfer + side * .38)), sidewalkY + .005)
        }
        if (highDetail && t - start > 9) {
          const middle = (start + t) * 0.5
          gutterGrate(geometry, palette, section, middle, inside - side * 0.22)
          if (side === 1 && t - start > 16) manhole(geometry, palette, at(section, middle + 4, side * half * 0.38))
        }
      }
      start = undefined
    }
  }
}

function markCrossing(
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, crossing: Crossing, context?: Segment[],
) {
  const section = axis(crossing.center, crossing.direction)
  for (let stripe = -crossing.halfWidth + 0.25; stripe < crossing.halfWidth - 0.2; stripe += 1.02) {
    const midpoint = at(section, 0, stripe)
    if (context && !inJunctionDeck(midpoint) && !roadIsCovered(midpoint, context, undefined, 0.15)) continue
    geometry.flat(palette.white, roadStrip(section, -crossing.depth * 0.5, crossing.depth * 0.5, stripe, stripe + 0.54), paintY + 0.004)
  }
  if (context) {
    const stopT = crossing.depth * 0.5 + 1.25
    const inbound = context.filter(road => isBoulevard(road.road) &&
      road.dx * section.dx + road.dz * section.dz < -.72)
    const end = crossing.halfWidth - .6
    let start: number | undefined
    for (let offset = -end; offset <= end + .38; offset += .38) {
      const onApproach = offset <= end &&
        roadIsCovered(at(section, stopT + .16, offset), inbound, undefined, -.18)
      if (onApproach && start === undefined) start = offset
      if (!onApproach && start !== undefined) {
        if (offset - start > 1.52) {
          geometry.flat(palette.white, roadStrip(section, stopT, stopT + .32, start, offset - .38), paintY + .004)
        }
        start = undefined
      }
    }
  }
}

function raisedPad(
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, points: Point[], height: number,
) {
  geometry.flat(palette.sidewalk, points, height)
  points.forEach(([x, z], i) => {
    const [nextX, nextZ] = points[(i + 1) % points.length]
    geometry.face(palette.curb, [[x, plazaY, z], [nextX, plazaY, nextZ], [nextX, height, nextZ], [x, height, z]])
  })
}

function pavedGround(geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, area: WorldBounds) {
  const { minX, minZ, maxX, maxZ } = area
  const ground: Point[] = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]]
  const uv = ground.map(([u, v]): Point => [
    (u * east[0] + v * east[1]) / 3.52,
    (u * north[0] + v * north[1]) / 3.52,
  ])
  geometry.flat(palette.plaza, ground, plazaY, uv)
}

function stationForecourt(
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, point: Point, direction: Point,
) {
  const section = axis(point, direction)
  raisedPad(geometry, palette, roadStrip(section, -2.8, 3.1, -2.65, 2.65), sidewalkY + 0.002)
  geometry.flat(palette.tactile, roadStrip(section, -2.45, -2.10, -1.05, 1.05), sidewalkY + 0.006)
  for (const row of [-2.39, -2.275, -2.16]) {
    for (let offset = -.96; offset <= .97; offset += .12) {
      const stud: Point[] = []
      for (let side = 0; side < 6; side++) {
        const angle = side * Math.PI / 3
        stud.push(at(section, row + .021 * Math.cos(angle), offset + .021 * Math.sin(angle)))
      }
      geometry.flat(palette.warm, stud, sidewalkY + .011)
    }
  }
}

function decorateMedians(
  chunk: ChunkData, chunkSize: number, context: Segment[], props: StreetProps,
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>,
) {
  const carriageways = context.filter(section => section.road.name === '강남대로' && isBoulevard(section.road))
  for (const side of [-1, 1]) {
    const alignment = axis(junction, [side * north[0], side * north[1]])
    const medianAt = (distance: number): [number, number] | undefined => {
      let innerLeft = -Infinity
      let innerRight = Infinity
      for (const section of carriageways) {
        const direction = section.dx * alignment.dx + section.dz * alignment.dz
        if (Math.abs(direction) < 0.75) continue
        const x = section.from[0] - junction[0]
        const z = section.from[1] - junction[1]
        const t = (distance - x * alignment.dx - z * alignment.dz) / direction
        if (t < 0 || t > section.length) continue
        const [px, pz] = at(section, t, 0)
        const offset = -(px - junction[0]) * alignment.dz + (pz - junction[1]) * alignment.dx
        const radius = section.road.width * 0.5 / Math.abs(direction)
        if (offset < -2.5) innerLeft = Math.max(innerLeft, offset + radius)
        if (offset > 2.5) innerRight = Math.min(innerRight, offset - radius)
      }
      if (!Number.isFinite(innerLeft) || !Number.isFinite(innerRight) || innerRight - innerLeft < .80) return undefined
      const center = (innerLeft + innerRight) / 2
      const taper = Math.min(1, (distance - 76) / 7)
      const halfWidth = Math.max(.12, (innerRight - innerLeft - .18) * .5 * taper)
      return [center - halfWidth, center + halfWidth]
    }

    for (let distance = 77; distance < 130; distance += 4) {
      const nextDistance = distance + 4
      const initial = medianAt(distance)
      const next = medianAt(nextDistance)
      if (!initial || !next) continue
      const middle = at(alignment, distance + 2, (initial[0] + initial[1] + next[0] + next[1]) / 4)
      if (!belongsToChunk(middle, chunk, chunkSize)) continue
      raisedPad(geometry, palette, [
        at(alignment, distance, initial[0]), at(alignment, nextDistance, next[0]),
        at(alignment, nextDistance, next[1]), at(alignment, distance, initial[1]),
      ], sidewalkY)
      if (distance % 12 === 5 && distance >= 89) {
        props.medianRail(middle[0], middle[1], Math.atan2(-alignment.dz, alignment.dx), 3.3)
      }
      if (distance === 85) {
        props.busPrioritySign(middle[0], middle[1], Math.atan2(alignment.dx, alignment.dz) + Math.PI)
      }
    }
  }
}

function populateStreets(
  chunk: ChunkData, context: Segment[], sectionList: Segment[], props: StreetProps,
  geometry: StreetSurfaces, palette: ReturnType<typeof streetPalette>, chunkSize: number, lod: number,
  assetPlacements?: AssetPlacement[],
) {
  const placed: Point[] = []
  decorateMedians(chunk, chunkSize, context, props, geometry, palette)
  const closeToBuilding = (p: Point) => chunk.buildings.some(building => pointInFootprint(p, building.footprint))
  const freeSpot = (point: Point, radius: number) =>
    belongsToChunk(point, chunk, chunkSize)
    && !placed.some(other => Math.hypot(other[0] - point[0], other[1] - point[1]) < radius)
    && !chunk.entrances.some(entrance => Math.hypot(entrance.position[0] - point[0], entrance.position[1] - point[1]) < 6)
    && !closeToBuilding(point)
    && !roadIsCovered(point, context, undefined, 0.2)

  if (lod === 0 && assetPlacements) {
    const centerline = axis(junction,east)
    const signPoint = at(centerline, -72, -21.5)
    if (freeSpot(signPoint, 2)) {
      props.approachSign(...signPoint, Math.atan2(east[0], east[1]))
      placed.push(signPoint)
    }
    for (const side of [-1,1]) {
      for (const along of [-105,-92,-79,-66,-53,-40]) {
        const [x,z] = at(centerline,along,side*(side>0?19:24))
        if (!freeSpot([x,z],3) || inCrossingArea([x,z])) continue
        const seed=proceduralSeed([x,z])
        assetPlacements.push({asset:'boulevardTree',position:[x,sidewalkY,z],
          yaw:seed%628/100,scale:1.54+(seed%29)/100})
        const angle = Math.atan2(-east[1],east[0])
        const bed = axis([x,z],east)
        if (roadStrip(bed,-2.3,2.3,-.8,.8).every(p=>!roadIsCovered(p,context) && !closeToBuilding(p))) {
          props.plazaPlanter(x,z,angle,4.4)
          props.supportTree(x,z,angle)
        }
        placed.push([x,z])
      }
    }
  }
  const plazaPlanter: Point = [-34.7, -47.4]
  if (lod === 0 && freeSpot(plazaPlanter, 2.8)) {
    const base = axis(plazaPlanter, east)
    raisedPad(geometry, palette, roadStrip(base, -1.52, 1.52, -0.95, .82), sidewalkY + 0.002)
    props.planterBench(plazaPlanter[0], plazaPlanter[1], Math.atan2(-east[1], east[0]))
    placed.push(plazaPlanter)
  }

  if (lod === 0) {
    // Set out the furnishings along forecourt edges while keeping mapped paths open.
    const openPaving = (point: Point) => !closeToBuilding(point) && !inJunctionDeck(point) &&
      !context.some(segment => segment.road.kind !== 'pedestrian' &&
        distanceToSegment(point, segment) < segment.road.width * .5 + .26)
    const providePlazaPad = (position: Point, angle: number, length: number, depth: number) => {
      if (!freeSpot(position, 3.4)) return false
      const alignment = axis(position, [Math.cos(angle), -Math.sin(angle)])
      const pad = roadStrip(alignment, -length / 2, length / 2, -depth / 2, depth / 2)
      const edgeMidpoints = pad.map(([x, z], index): Point => {
        const [nextX, nextZ] = pad[(index + 1) % pad.length]
        return [(x + nextX) / 2, (z + nextZ) / 2]
      })
      if (![position, ...pad, ...edgeMidpoints].every(openPaving)) return false
      raisedPad(geometry, palette, pad, sidewalkY + .002)
      placed.push(position)
      return true
    }
    const beds: { position: Point; length: number }[] = [
      { position: [-42, -36], length: 4.85 },
      { position: [-31, -44], length: 4.1 },
      { position: [-38, -59], length: 3.8 },
      { position: [-65, 16], length: 4.0 },
      { position: [45, -29], length: 3.5 },
      { position: [56, 48], length: 3.7 },
    ]
    // Continue the canopy rhythm around station corners on setbacks outside
    // mapped carriageways, crosswalks, station entrances and building footprints.
    if (assetPlacements) {
      for (const direction of [east,north]) {
        const approach = axis(junction,direction)
        for (const u of [-71,-56,-38,38,56,71]) for (const v of [-26,26]) {
          if (direction === east && u < -40) continue
          const point = at(approach,u,v)
          if (!freeSpot(point,4.8) || inCrossingArea(point,2)) continue
          if (!roadStrip(axis(point,direction),-2,2,-1,1).every(openPaving)) continue
          const seed = proceduralSeed(point)
          assetPlacements.push({asset:'boulevardTree',position:[point[0],sidewalkY,point[1]],yaw:(seed%628)/100,scale:1.45+(seed%30)/100})
          props.plazaPlanter(...point,Math.atan2(-direction[1],direction[0]),3.6)
          placed.push(point)
        }
      }
    }
    const plantingAngle = Math.atan2(-east[1], east[0])
    for (const { position, length } of beds) {
      if (providePlazaPad(position, plantingAngle, length + .22, 1.68)) {
        props.plazaPlanter(position[0], position[1], plantingAngle, length)
      }
    }
    const kiosks: { position: Point; angle: number }[] = [
      { position: [-49, -37], angle: -.17 },
      { position: [-49, 21], angle: -.79 },
    ]
    for (const { position, angle } of kiosks) {
      if (providePlazaPad(position, angle, 1.38, .65)) props.wayfindingKiosk(position[0], position[1], angle)
    }
    if (assetPlacements) {
      const furniture: { asset: AssetPlacement['asset']; position: Point; yaw: number; width: number; depth: number }[] = [
        { asset: 'streetTree', position: [-26, -48], yaw: .46, width: 1.22, depth: 1.22 },
        { asset: 'streetBench', position: [-27, -43.2], yaw: plantingAngle, width: 2.16, depth: .91 },
        { asset: 'streetBench', position: [-71, 9], yaw: plantingAngle, width: 2.16, depth: .91 },
        { asset: 'streetTree', position: [52, -77], yaw: -.32, width: 1.22, depth: 1.22 },
        { asset: 'streetBench', position: [56, 41], yaw: plantingAngle, width: 2.16, depth: .91 },
      ]
      for (const { asset, position, yaw, width, depth } of furniture) {
        if (!providePlazaPad(position, yaw, width, depth)) continue
        assetPlacements.push({ asset, position: [position[0], sidewalkY + .002, position[1]], yaw })
      }
    }
  }

  for (const stop of chunk.mappedPoints ?? []) {
    if (stop.kind !== 'bus_stop') continue
    const near = context.filter(section => isBoulevard(section.road) && distanceToSegment(stop.position, section) < 27)
      .sort((a, b) => distanceToSegment(stop.position, a) - distanceToSegment(stop.position, b))
    for (const section of near) {
      const x = stop.position[0] - section.from[0]
      const z = stop.position[1] - section.from[1]
      const along = x * section.dx + z * section.dz
      if (along < 0 || along > section.length) continue
      const side = Math.sign(-x * section.dz + z * section.dx) || 1
      const offset = side * Math.max(section.road.width * 0.5 + 1.3, Math.abs(-x * section.dz + z * section.dx))
      const spot = at(section, along, offset)
      const shelterCorners = [-2.2, 2.2].flatMap(length =>
        [-0.72, 0.72].map(depth => at(section, along + length, offset + depth)),
      )
      if (!freeSpot(spot, 10) || shelterCorners.some(corner => closeToBuilding(corner) || roadIsCovered(corner, context))) continue
      raisedPad(geometry, palette, roadStrip(section, along - 2.7, along + 2.7, offset - 1.18, offset + 1.18), sidewalkY + 0.003)
      props.busShelter(spot[0], spot[1], Math.atan2(side * section.dz, -side * section.dx) + Math.PI)
      placed.push(spot)
      break
    }
  }

  for (const section of sectionList) {
    if (!isBoulevard(section.road) || section.length < 3) continue
    const [dx, dz] = [section.dx, section.dz]
    const phase = section.from[0] * dx + section.from[1] * dz
    const pitch = lod === 0 ? 13.7 : 27.4
    const base = (phase % pitch + pitch) % pitch
    const half = section.road.width * 0.5
    for (const side of [-1, 1]) {
      for (let t = 0.9 * pitch - base; t < section.length; t += pitch) {
        if (t < 0.5) continue
        const curb = at(section, t, side * (half + 0.83))
        const ratio = Math.abs(dx * east[0] + dz * east[1])
        const offAxis = ratio > 0.7 ? Math.abs((curb[0] - junction[0]) * north[0] + (curb[1] - junction[1]) * north[1]) : Math.abs((curb[0] - junction[0]) * east[0] + (curb[1] - junction[1]) * east[1])
        if (distanceToJunction(curb) < 41 || offAxis < 12 || inCrossingArea(curb, 2.4)) continue
        const seed = proceduralSeed(curb)
        if (seed % 3 === 0) {
          if (freeSpot(curb, 5)) {
            props.lamp(curb[0], curb[1], Math.atan2(-side * dx, side * dz), false)
            placed.push(curb)
          }
        } else {
          const tree = at(section, t, side * (half + 1.65))
          if (freeSpot(tree, 8)) {
            props.tree(tree[0], tree[1], seed)
            placed.push(tree)
          }
        }
      }
    }
  }
  for (const crossing of gangnamJunction) {
    if (belongsToChunk(crossing.center, chunk, chunkSize)) {
      markCrossing(geometry, palette, crossing, context)
    }
    const alignment = axis(crossing.center, crossing.direction)
    const signal = at(alignment, -2.7, -crossing.halfWidth - 1)
    if (freeSpot(signal, 2)) {
      const [x, z] = crossing.direction
      const eastward = x * east[0] + z * east[1]
      const direction = eastward > .7 ? 'west' : eastward < -.7 ? 'east' : z > 0 ? 'south' : 'north'
      props.signal(signal[0], signal[1], Math.atan2(x, z) + Math.PI, direction)
      const offset = -crossing.halfWidth - 1
      raisedPad(geometry, palette, roadStrip(alignment, -3.05, -2.35, offset - 0.35, offset + 0.35), sidewalkY + 0.001)
      placed.push(signal)
    }
    for (const side of [-1, 1]) {
      const walkEdge = side * (crossing.halfWidth + 1.25)
      const pad = at(alignment, 0, walkEdge)
      if (!freeSpot(pad, 1.7)) continue
      raisedPad(geometry, palette, roadStrip(alignment, -2.6, 2.6, walkEdge - 1.03, walkEdge + 1.03), sidewalkY + 0.002)
      geometry.flat(palette.tactile, roadStrip(alignment, -2.10, 2.10,
        walkEdge - side * 0.57 - 0.24, walkEdge - side * 0.57 + 0.24), sidewalkY + 0.006)
      const bollard = at(alignment, 2.28, walkEdge)
      if (lod === 0) props.bollard(bollard[0], bollard[1])
      placed.push(pad)
    }
  }
  for (const point of chunk.mappedPoints ?? []) {
    if (point.kind !== 'crossing' || inCrossingArea(point.position, 2)) continue
    const candidates = context.filter(section => !isPedestrian(section.road)
      && !isBoulevard(section.road) && distanceToSegment(point.position, section) < 2.5)
    const road = candidates.reduce<Segment | undefined>((nearest, candidate) =>
      !nearest || distanceToSegment(point.position, candidate) < distanceToSegment(point.position, nearest) ? candidate : nearest,
    undefined)
    if (road) markCrossing(geometry, palette, {
      center: point.position, direction: [road.dx, road.dz],
      halfWidth: road.road.width * 0.46, depth: 2.6,
    })
  }
  for (const entrance of chunk.entrances) {
    stationForecourt(geometry, palette, entrance.position, [Math.sin(entrance.bearing), Math.cos(entrance.bearing)])
    props.entrance(entrance)
  }
}

export function buildStreets(
  scene: Scene, chunk: ChunkData, lod: number, shadows?: ShadowGenerator, chunkSize = 128,
  assetPlacements?: AssetPlacement[],
) {
  const root = new TransformNode(`streets ${chunk.id}`, scene)
  const geometry = new StreetSurfaces()
  const palette = streetPalette(scene)
  const x = chunk.x * chunkSize
  const z = chunk.z * chunkSize
  // Plaza paving fills setbacks and unmapped sidewalk areas below both the curbs and roadway.
  const ground = { minX: x, minZ: z, maxX: x + chunkSize, maxZ: z + chunkSize }
  const background = chunk.backgroundGround ?? []
  for (const area of [ground, ...background]) pavedGround(geometry, palette, area)
  // Continuous pedestrian forecourts outside the surveyed carriageway.
  for (const [from, to, left, right] of [[-100,-35,17,29],[-92,-40,-31,-23]]) {
    const section = axis(junction, east)
    const corners = roadStrip(section,from,to,left,right)
    if (belongsToChunk(at(section,(from+to)/2,(left+right)/2),chunk,chunkSize))
      geometry.flat(palette.forecourt,corners,plazaY+.002)
  }
  const sectionList = segments(chunk.roads)
  const surroundings = chunk.adjacentRoads ?? []
  const surroundingIds = new Set(surroundings.map(sourceRoadId))
  const contextRoads = [...surroundings, ...chunk.roads.filter(road => !surroundingIds.has(sourceRoadId(road)))]
  const context = segments(contextRoads)
  for (const { center, outline } of roadConnections(contextRoads.filter(road => !isPedestrian(road)))) {
    if (belongsToChunk(center, chunk, chunkSize)) geometry.flat(palette.boulevard, outline, roadY - 0.006)
  }
  for (const road of chunk.roads) makeRoad(geometry, palette, road, lod)
  for (const road of chunk.backgroundRoads ?? []) {
    if (!isPedestrian(road)) makeRoad(geometry, palette, road, Math.max(lod, 1))
  }
  if (belongsToChunk(junction, chunk, chunkSize)) {
    geometry.flat(palette.boulevard, junctionDeck[0], roadY - 0.003)
    for (const apron of junctionDeck.slice(1 + gangnamJunction.length))
      geometry.flat(palette.boulevard, apron, roadY - .003)
    // Infill the unmapped asphalt between divided approaches, leaving their outer surveyed edges intact.
    for (const direction of [east, north]) {
      const alignment = axis(junction, direction)
      for (const side of [-1, 1]) {
        const deck = [
          at(alignment,side*18.2,-18.2),at(alignment,side*43,-18.2),
          at(alignment,side*43,18.2),at(alignment,side*18.2,18.2)]
        const approach = [
          at(alignment,side*43,-18.2),at(alignment,side*56,-10.5),
          at(alignment,side*56,10.5),at(alignment,side*43,18.2)]
        for (const slab of [deck,approach])
          geometry.flat(palette.boulevard,side > 0 ? slab : slab.reverse(),roadY-.003)
        const ring = [at(alignment, side * 56, -10.5), at(alignment, side * 76, -4.6),
          at(alignment, side * 76, 4.6), at(alignment, side * 56, 10.5)]
        geometry.flat(palette.boulevard, side > 0 ? ring : ring.reverse(), roadY - 0.003)
      }
    }
    if (lod < 2) turnGuides(geometry, palette, context)
  }
  if (lod < 2) {
    for (const section of sectionList) sidewalks(geometry, palette, section, context, lod === 0)
    const props = new StreetProps(scene, root, shadows)
    populateStreets(chunk, context, sectionList, props, geometry, palette, chunkSize, lod, assetPlacements)
    props.finish()
  }
  geometry.finish(scene, root)
  return root
}
