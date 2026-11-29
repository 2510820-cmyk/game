import type { BuildingArchetype, FacadeStyle } from './BuildingArchetypes'
import type { BuildingGeometry, FacadeEdge } from './BuildingGeometry'

type RecessedKind = Extract<BuildingArchetype, 'stoneCladOffice' | 'lowRiseRetail' | 'metalPanelStructure'>

// Recesses have real returns, cutouts in the visible wall, and a separate
// footprint collider. Each window is one recessed pane with divided framing.
export function recessedFacade(
  geometry: BuildingGeometry, edge: FacadeEdge, style: FacadeStyle, kind: RecessedKind,
  from: number, to: number, levels: number, seed: number, lod: number, high: boolean,
) {
  if (edge.length < 1.6 || to - from < 1.3) {
    geometry.panel(edge, 0, edge.length, from, to, .017, style.wall)
    return
  }
  const metal = kind === 'metalPanelStructure'
  const retail = kind === 'lowRiseRetail'
  const bays = Math.max(1, Math.round(edge.length / style.rhythm))
  const bayWidth = edge.length / bays
  const level = (to - from) / levels
  const front = .061
  const setback = high ? metal ? .21 : .30 : metal ? .13 : .23
  const recess = front - setback
  const pierRatio = metal ? .25 : retail ? .16 : .18
  const jamb = Math.min(.62, bayWidth * pierRatio)
  const topFraction = metal ? .77 : retail ? .84 : .81
  const bottomFraction = metal ? .34 : .25

  for (let floor = 0; floor < levels; floor++) {
    const y = from + floor * level
    const bottom = y + level * bottomFraction
    const top = y + level * topFraction
    geometry.panel(edge, 0, edge.length, y, bottom, front, style.wall)
    geometry.panel(edge, 0, edge.length, top, y + level, front, style.wall)
    for (let bay = 0; bay < bays; bay++) {
      const left = bay * bayWidth
      const width = (metal && (bay + Math.floor(floor / 2) + seed) % 5 === 0) ? 1.51 * jamb : jamb
      const start = left + width
      const end = left + bayWidth - jamb
      geometry.panel(edge, left, start, bottom, top, front, style.wall)
      geometry.panel(edge, end, left + bayWidth, bottom, top, front, style.wall)
      if (end - start < .09) {
        geometry.panel(edge, start, end, bottom, top, front, style.wall)
        continue
      }
      const shade = (bay * 23 + floor * 19 + seed + edge.index) % 13
      const glass = style.glass[metal && (bay + seed) % 7 === 0 ? 1 : 0]
      geometry.reveal(edge, start, end, bottom, top, setback, front, style.frame)
      geometry.panel(edge, start, end, bottom, top, recess, glass)
      if (lod === 0 && end - start > .65) {
        const transom = start + (end - start) * (retail ? .47 : .58)
        geometry.panel(edge, transom - .017, transom + .017, bottom, top, recess + .022, style.frame)
        geometry.panel(edge, start, end, top - .044, top, recess + .021, style.frame)
        if (high && floor < 4 && shade === 12 && (seed + bay) % 3 === 0) {
          geometry.panel(edge, start + .051, end - .055, bottom + .039,
            bottom + (top - bottom) * .20, recess + .013, 'glassBlind')
        }
      }
    }
    if (metal || (lod === 0 && floor % (retail ? 2 : 3) === 0)) {
      const face = metal ? 'rainscreenDark' : style.frame
      geometry.panel(edge, 0, edge.length, y + .078, y + .104, front + .004, face)
    }
    if (retail && lod === 0 && floor < 3 && floor % 2 === 0 && (edge.index + seed) % 3 !== 0) {
      for (let bay = 1; bay < bays; bay += 2) {
        const x = bay * bayWidth + .25
        if (x + .62 > edge.length - .16) break
        geometry.box(edge, x, x + .61, bottom - .50, bottom - .114, front, front + .22, 'rooftopSteel')
        for (let vent = 0; vent < 5; vent++) {
          const h = bottom - .416 + vent * .05
          geometry.panel(edge, x + .052, x + .561, h, h + .020, front + .225, 'serviceWall')
        }
      }
    }
  }
  if (metal && lod === 0) {
    for (let bay = 1; bay < bays; bay++) {
      const x = bay * bayWidth
      if (high && bay % 3 === 0) {
        geometry.box(edge, x - .037, x + .037, from, to, front - .01, front + .22, 'rainscreenDark')
      } else {
        geometry.panel(edge, x - .015, x + .015, from, to, front + .007, 'rainscreenDark')
      }
    }
  }
  if (lod === 0) geometry.box(edge, 0, edge.length, to - .17, to + .055, .02, .20, style.frame)
}

export function curtainWallFacade(
  geometry: BuildingGeometry, edge: FacadeEdge, style: FacadeStyle,
  from: number, to: number, levels: number, seed: number, lod: number, high: boolean,
) {
  if (edge.length < 1.2 || to - from < 1.65) {
    geometry.panel(edge, 0, edge.length, from, to, .03, style.wall)
    return
  }

  const count = Math.max(1, Math.round(edge.length / style.rhythm))
  const span = edge.length / count
  const level = (to - from) / levels
  const horizontal = (seed + edge.index) % 4 >= 2
  const depth = horizontal ? .25 : .19
  const finish = horizontal ? 'aluminum' : style.frame
  // One tint per elevation, with an uninterrupted top band where appropriate.
  const facePane = style.glass[(seed >>> 8) % 5 === 0 ? 1 : 0]
  for (let floor = 0; floor < levels; floor++) {
    const y = from + floor * level
    const sill = y + level * (horizontal ? .19 : .13)
    const top = y + level * .984
    geometry.panel(edge, 0, edge.length, y, sill, .069, 'curtainSpandrel')
    geometry.panel(edge, 0, edge.length, top, y + level, .065, style.frame)
    if (horizontal && (lod === 0 || floor % 2 === 0)) {
      const projection = high ? .33 : .205
      geometry.box(edge, 0, edge.length, y + .041, y + .136, .017, projection, finish)
    }
    for (let bay = 0; bay < count; bay++) {
      const x = bay * span
      const left = x + .052
      const right = x + span - .052
      const pane = horizontal && floor === levels - 1 && levels > 4 ? style.glass[1] : facePane
      geometry.panel(edge, left, right, sill, top, .03, pane)
      const blind = (bay * 13 + floor * 7 + edge.index * 3 + seed) % 53 === 0
      if (lod === 0 && high && floor <= 4 && blind && span > .9) {
        geometry.panel(edge, left + .02, right - .019, top - level * .17, top - .051, .042, 'glassBlind')
      }
    }
  }
  for (let bay = 0; bay <= count; bay++) {
    const x = bay * span
    if (lod === 0 && !horizontal && (high || bay % 2 === 0)) {
      geometry.box(edge, Math.max(0, x - .060), Math.min(edge.length, x + .060),
        from, to, .015, high ? depth + .092 : depth, finish)
    } else {
      geometry.panel(edge, Math.max(0, x - .047), Math.min(edge.length, x + .047),
        from, to, .065, finish)
    }
  }
}

export function commercialGallery(
  geometry: BuildingGeometry, edge: FacadeEdge, podium: number, lod: number, high: boolean,
) {
  const lower = 4.12
  if (podium < lower + .75 || edge.length < 4.6) return
  const count = Math.max(1, Math.round(edge.length / 3.05))
  const span = edge.length / count
  const upper = podium - .15
  for (let bay = 0; bay < count; bay++) {
    const left = bay * span + .13
    const right = (bay + 1) * span - .13
    geometry.reveal(edge, left, right, lower, upper, .28, .341, 'stoneSpandrel')
    geometry.panel(edge, left, right, lower, upper, .062, 'glassGreen')
    if (lod === 0) {
      const center = (left + right) / 2
      geometry.box(edge, center - .026, center + .026, lower, upper, .059, high ? .282 : .204, 'aluminum')
      if (bay % 2 === 0) {
        geometry.panel(edge, left + .06, right - .07, upper - .16, upper - .113, .104, 'shopWarm')
      }
    }
  }
  geometry.box(edge, 0, edge.length, upper, podium + .046, .025, .381, 'stoneSpandrel')
  geometry.box(edge, 0, edge.length, lower - .16, lower, .027, .348, 'rainscreenDark')
}
