import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import type { Building, ChunkData, Point, Road } from '../world/types'
import { BuildingGeometry, FacadeEdge, cleanFootprint } from './BuildingGeometry'
import type { BuildingMaterial } from './BuildingMaterials'

interface FacadeStyle {
  wall: BuildingMaterial
  frame: BuildingMaterial
  podium: BuildingMaterial
  glass: [BuildingMaterial, BuildingMaterial, BuildingMaterial]
  rhythm: number
  glazed: boolean
  finDepth?: number
  compactWindows?: boolean
}

const styles: FacadeStyle[] = [
  { wall: 'charcoal', frame: 'aluminum', podium: 'limestone',
    glass: ['glassBlue', 'glassGrey', 'glassShadow'], rhythm: 2.3, glazed: true },
  { wall: 'limestone', frame: 'warmConcrete', podium: 'charcoal',
    glass: ['glassGrey', 'glassPale', 'glassShadow'], rhythm: 3.2, glazed: false },
  { wall: 'paleConcrete', frame: 'aluminum', podium: 'warmConcrete',
    glass: ['glassPale', 'glassBlue', 'glassGrey'], rhythm: 2.2, glazed: true },
  { wall: 'brick', frame: 'charcoal', podium: 'limestone',
    glass: ['glassShadow', 'glassGreen', 'glassGrey'], rhythm: 2.8, glazed: false },
  { wall: 'warmConcrete', frame: 'trim', podium: 'paleConcrete',
    glass: ['glassGrey', 'glassShadow', 'glassBlue'], rhythm: 3.4, glazed: false },
  { wall: 'charcoal', frame: 'aluminum', podium: 'charcoal',
    glass: ['glassGreen', 'glassBlue', 'glassPale'], rhythm: 1.85, glazed: true },
]

const gtStyle: FacadeStyle = {
  wall: 'gtFin', frame: 'gtFin', podium: 'araGranite',
  glass: ['gtGlass', 'glassBlue', 'glassShadow'], rhythm: 1.55, glazed: true, finDepth: 0.51,
}
const meritzGlassStyle: FacadeStyle = {
  wall: 'meritzGlass', frame: 'aluminum', podium: 'meritzGranite',
  glass: ['meritzGlass', 'glassGreen', 'glassGrey'], rhythm: 2.85, glazed: true,
}
const meritzStoneStyle: FacadeStyle = {
  wall: 'meritzGranite', frame: 'trim', podium: 'meritzGranite',
  glass: ['glassGrey', 'glassShadow', 'glassGrey'], rhythm: 4.8, glazed: false, compactWindows: true,
}
const samsungVertical: FacadeStyle = {
  wall: 'charcoal', frame: 'samsungSteel', podium: 'limestone',
  glass: ['glassBlue', 'glassGrey', 'glassPale'], rhythm: 1.65, glazed: true, finDepth: 0.28,
}
const samsungHorizontal: FacadeStyle = {
  wall: 'glassGrey', frame: 'samsungSteel', podium: 'limestone',
  glass: ['glassPale', 'glassGrey', 'glassBlue'], rhythm: 4.95, glazed: true,
}
const araStyle: FacadeStyle = {
  wall: 'araStone', frame: 'araGranite', podium: 'araGranite',
  glass: ['glassGrey', 'glassGreen', 'glassShadow'], rhythm: 2.9, glazed: false,
}
const araGlazing: FacadeStyle = {
  ...araStyle, wall: 'glassGreen', frame: 'araGranite', rhythm: 2.6, glazed: true,
}

const shopSigns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21, 23, 27, 29, 30, 31]
const officeSigns = [16, 17, 22, 28]

function hash(id: string) {
  let seed = 2166136261
  for (const character of id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619)
  return seed >>> 0
}

function variation(seed: number): number {
  const bits = Math.imul(seed ^ (seed >>> 15), 0x85ebca6b)
  return ((bits ^ (bits >>> 13)) >>> 0) / 4294967296
}

function edges(ring: Point[]) {
  return ring.map((point, index) => new FacadeEdge(point, ring[(index + 1) % ring.length], index))
}

function frontageDistance(edge: FacadeEdge, roads: Road[]): number {
  const [x, , z] = edge.at(edge.length / 2, 0, 0)
  let nearest = Infinity
  for (const road of roads) {
    if (road.width < 4) continue
    for (let i = 1; i < road.points.length; i++) {
      const [fromX, fromZ] = road.points[i - 1]
      const dx = road.points[i][0] - fromX
      const dz = road.points[i][1] - fromZ
      const lengthSquared = dx * dx + dz * dz
      if (lengthSquared === 0) continue
      const t = Math.min(1, Math.max(0, ((x - fromX) * dx + (z - fromZ) * dz) / lengthSquared))
      const sideX = fromX + t * dx - x
      const sideZ = fromZ + t * dz - z
      const distance = Math.hypot(sideX, sideZ)
      // Only consider a street located in front of this wall.
      if (sideX * edge.dz - sideZ * edge.dx >= distance * 0.34) {
        nearest = Math.min(nearest, Math.max(0, distance - road.width / 2))
      }
    }
  }
  return nearest
}

function upperFacade(
  geometry: BuildingGeometry, edge: FacadeEdge, style: FacadeStyle,
  from: number, to: number, levels: number, seed: number, lod: number,
) {
  if (to - from < 0.8 || edge.length < 1.35 || levels < 1 || lod >= 2) return

  const bayCount = Math.max(1, Math.round(edge.length / style.rhythm))
  const bayWidth = edge.length / bayCount
  const floorHeight = (to - from) / levels
  const reveal = style.compactWindows ? bayWidth * 0.32 : style.glazed ? 0.078 : Math.min(0.42, bayWidth * 0.18)
  for (let floor = 0; floor < levels; floor++) {
    const sill = from + floor * floorHeight
    const lower = sill + floorHeight * (style.glazed ? 0.15 : 0.24)
    const upper = sill + floorHeight * (style.compactWindows ? 0.63 : style.glazed ? 0.96 : 0.85)

    for (let bay = 0; bay < bayCount; bay++) {
      const left = bay * bayWidth + reveal
      const right = (bay + 1) * bayWidth - reveal
      const choice = variation(seed ^ (edge.index * 809 + bay * 53 + floor * 2317))
      const glass = style.glass[choice < 0.70 ? 0 : choice < 0.9 ? 1 : 2]
      geometry.panel(edge, left - 0.044, right + 0.044, lower - 0.07, upper + 0.064, 0.038, style.frame)
      geometry.panel(edge, left, right, lower, upper, 0.074, glass)
      if (lod === 0 && !style.glazed && bayWidth > 1.6) {
        geometry.box(edge, left - 0.07, right + 0.07, lower - 0.12, lower - 0.039, 0, 0.21, style.frame)
      }
      if (lod === 0 && bayWidth > 2.15 && (!style.glazed || choice > 0.62)) {
        const mid = left + (right - left) * 0.66
        geometry.panel(edge, mid - 0.026, mid + 0.026, lower, upper, 0.102, style.frame)
      }
      if (lod === 0 && choice > 0.974 && upper - lower > 0.9) {
        geometry.panel(edge, left + 0.17, right - 0.14, upper - 0.31, upper - 0.27, 0.102, 'shopWarm')
      }
    }

    if (!style.finDepth && (style.glazed || floor % 3 === 0)) {
      geometry.box(edge, 0, edge.length, sill + 0.012, sill + 0.1, 0, style.glazed ? 0.16 : 0.12, style.frame)
    }
  }

  if (style.glazed && (lod === 0 || style.finDepth)) {
    const depth = style.finDepth ?? 0.21
    for (let bay = 0; bay <= bayCount; bay++) {
      const offset = bay * bayWidth
      if (geometry.sway) {
        for (let floor = 0; floor < levels; floor++) {
          const bottom = from + floor * floorHeight
          if (style.finDepth) {
            geometry.box(edge, offset - 0.076, offset + 0.076, bottom, bottom + floorHeight, 0.08, depth, style.frame)
          } else {
            geometry.panel(edge, offset - 0.06, offset + 0.06, bottom, bottom + floorHeight, 0.16, style.frame)
          }
        }
      } else {
        geometry.box(edge, offset - 0.057, offset + 0.057, from, to, 0, depth, style.frame)
      }
    }
    geometry.box(edge, 0, edge.length, to - 0.065, to + 0.049, 0, 0.19, style.frame)
  }
}

function storefront(
  geometry: BuildingGeometry, edge: FacadeEdge, style: FacadeStyle, ground: number,
  height: number, seed: number, frontage: boolean, exposure: number, lod: number,
) {
  geometry.panel(edge, 0, edge.length, ground, height, 0.007, style.podium)
  if (lod >= 2 || !frontage || edge.length < 2.5 || height - ground < 2.5) return

  const count = Math.max(1, Math.floor(edge.length / 4.1))
  const bayWidth = edge.length / count
  const lintel = Math.min(2.76, height - 0.91)
  const canProject = exposure > 0.5
  for (let index = 0; index < count; index++) {
    const variant = variation(seed + index * 81 + edge.index * 177)
    const left = index * bayWidth + 0.21
    const right = (index + 1) * bayWidth - 0.21
    const door = right - 0.92
    const glass: BuildingMaterial = variant < 0.67 ? 'shopDark' : 'shopInterior'
    geometry.box(edge, left - 0.04, right + 0.04, ground + 0.06, lintel + 0.078, 0.015, 0.074, 'trim')
    geometry.panel(edge, left + 0.04, right - 0.03, ground + 0.37, lintel - 0.09, 0.079, glass)
    geometry.panel(edge, door, right - 0.03, ground + 0.08, lintel - 0.09, 0.083, 'glassShadow')
    const glazingSplit = left + (door - left) * 0.52
    for (const divider of [glazingSplit, door]) {
      geometry.box(edge, divider - 0.028, divider + 0.028, ground + 0.07, lintel + 0.04, 0.078, 0.14, 'aluminum')
    }
    geometry.box(edge, left, right, ground + 1.94, ground + 1.99, 0.076, 0.108, 'trim')
    geometry.panel(edge, left + 0.12, door - 0.16, lintel - 0.28, lintel - 0.22, 0.085, 'shopWarm')
    geometry.box(edge, right - 0.24, right - 0.205, ground + 0.88, ground + 1.08, 0.085, 0.153, 'aluminum')
    if (lod === 0 && door - left > 1.08) {
      const shelf = left + 0.2
      const shelfEnd = Math.min(door - 0.12, shelf + 1.46)
      const display: BuildingMaterial = variant < 0.4 ? 'wood' : 'shopWarm'
      geometry.panel(edge, shelf, shelfEnd, ground + 0.38, ground + 0.72, 0.086, display)
      geometry.panel(edge, shelf, shelfEnd, ground + 0.69, ground + 0.73, 0.094, 'trim')
      if (variant > 0.39) {
        for (let product = 0; product < 5; product++) {
          const x = shelf + 0.07 + product * (shelfEnd - shelf) * 0.17
          const top = ground + 0.91 + variation(seed ^ (index * 19 + product * 34)) * 0.18
          geometry.panel(edge, x, x + 0.078, ground + 0.74, top, 0.092,
            product % 2 === 0 ? 'warmConcrete' : 'awningRed')
        }
      }
    }

    const boardTop = Math.min(height - 0.07, lintel + 1.06)
    const boardBottom = lintel + 0.12
    const sign = shopSigns[Math.floor(variation(seed + edge.index * 109 + index * 34) * shopSigns.length)]
    geometry.box(edge, left, right, boardBottom - 0.03, boardTop + 0.04, 0.022, 0.174, 'charcoal')
    const signWidth = Math.min(right - left - 0.064, (boardTop - boardBottom) * 3.01)
    const center = (left + right) * 0.5
    geometry.panel(edge, center - signWidth / 2, center + signWidth / 2, boardBottom, boardTop, 0.18, 'sign', false, { sign })

    if (lod === 0 && canProject && variant > 0.55) {
      const awning = variant > 0.82 ? 'awningRed' : 'awningGreen'
      geometry.box(edge, left, right, lintel + 0.03, lintel + 0.13, 0.08, 0.89, awning)
      geometry.box(edge, left, right, lintel - 0.07, lintel + 0.04, 0.81, 0.91, awning)
      geometry.box(edge, left + 0.06, right - 0.05, ground - 0.035, ground + 0.05, 0, 0.39, 'limestone')
      if (exposure > 2.3 && variant > 0.71) {
        geometry.box(edge, left + 0.05, left + 0.56, ground, ground + 0.37, 0.13, 0.47, 'warmConcrete')
        geometry.box(edge, left + 0.04, left + 0.57, ground + 0.35, ground + 0.41, 0.12, 0.49, 'plantSoil')
        for (let stem = 0; stem < 4; stem++) {
          const x = left + 0.1 + stem * 0.12
          geometry.box(edge, x, x + 0.084, ground + 0.4, ground + 0.54 + stem % 3 * 0.1,
            0.22 - (stem % 2) * 0.06, 0.35 + (stem % 2) * 0.03, 'plantLeaf')
        }
      }
    }
    if (lod === 0 && canProject && index === 0 && variant > 0.37) {
      const blade = new FacadeEdge([edge.at(left, 0, 0)[0], edge.at(left, 0, 0)[2]],
        [edge.at(left, 0, 1)[0], edge.at(left, 0, 1)[2]])
      const boardY = Math.min(height + 0.45, boardTop + 1.1)
      geometry.box(blade, 0.05, 0.87, boardY - 0.91, boardY + 0.07, -0.06, 0.06, 'trim')
      geometry.panel(blade, 0.09, 0.82, boardY - 0.57, boardY - 0.2, 0.064, 'sign', false, { sign })
      const reverse = new FacadeEdge([blade.at(0.87, 0, -0.069)[0], blade.at(0.87, 0, -0.069)[2]],
        [blade.at(0, 0, -0.069)[0], blade.at(0, 0, -0.069)[2]])
      geometry.panel(reverse, 0.05, 0.78, boardY - 0.57, boardY - 0.2, 0, 'sign', false, { sign })
    }
  }
}

function lobbyFacade(
  geometry: BuildingGeometry, edge: FacadeEdge, style: FacadeStyle,
  ground: number, podium: number, front: boolean, lod: number,
) {
  geometry.panel(edge, 0, edge.length, ground, podium, 0.008, style.podium)
  if (edge.length < 2 || lod >= 2) return
  const count = Math.max(1, Math.round(edge.length / 2.15))
  const width = edge.length / count
  const transom = podium * 0.7
  for (let bay = 0; bay < count; bay++) {
    const x = bay * width + 0.075
    const right = (bay + 1) * width - 0.075
    geometry.panel(edge, x, right, ground + 0.15, transom - 0.04, 0.021,
      bay % 4 === 0 ? 'glassGrey' : 'glassShadow')
    geometry.panel(edge, x, right, transom + 0.04, podium - 0.16, 0.021, 'glassBlue')
    geometry.box(edge, x - 0.05, x + 0.07, ground + 0.08, podium - 0.02, 0.025, 0.17, 'aluminum')
    if (bay % 3 === 1) {
      geometry.panel(edge, x + 0.11, right - 0.11, transom - 0.48, transom - 0.39, 0.025, 'shopWarm')
    }
  }
  if (front && edge.length > 7 && lod === 0) {
    const center = edge.length * 0.49
    geometry.box(edge, center - 3.1, center + 3.1, transom - 0.06, transom + 0.18, 0.07, 1.8, 'trim')
    geometry.box(edge, center - 3, center + 3, transom + 0.15, transom + 0.215, 0.04, 1.79, 'aluminum')
    for (const pillar of [center - 2.85, center + 2.67]) {
      geometry.box(edge, pillar, pillar + 0.14, ground, transom - 0.02, 1.55, 1.69, 'trim')
    }
  }
}

function roofFurniture(geometry: BuildingGeometry, roofEdges: FacadeEdge[], height: number, seed: number, lod: number) {
  if (lod >= 2) return
  for (const edge of roofEdges) {
    geometry.box(edge, 0, edge.length, height - 0.05, height + 0.46, -0.22, 0.03, 'roof')
    if (lod === 0) geometry.box(edge, -0.02, edge.length + 0.02, height + 0.45, height + 0.52, -0.25, 0.06, 'aluminum')
  }
  const longEdge = roofEdges.reduce((longest, edge) => edge.length > longest.length ? edge : longest)
  if (longEdge.length < 7) return
  const centerDistance = longEdge.length * (0.36 + variation(seed) * 0.28)
  const width = Math.min(4.2, longEdge.length * 0.26)
  const top = height + (height > 35 ? 2.7 : 1.45)
  geometry.box(longEdge, centerDistance - width, centerDistance + width, height, top, -4.2, -0.7, 'warmConcrete')
  geometry.box(longEdge, centerDistance - width - 0.15, centerDistance + width + 0.15,
    top, top + 0.12, -4.35, -0.54, 'roof')

  if (lod === 0) {
    for (let unit = 0; unit < 3; unit++) {
      const position = centerDistance - width + 0.3 + unit * 1.36
      if (position + 1 > centerDistance + width) break
      geometry.box(longEdge, position, position + 1, height + 0.12, height + 1.04, -0.65, -0.08, 'rooftopSteel')
      for (let slat = 0; slat < 5; slat++) {
        const y = height + 0.38 + slat * 0.105
        geometry.panel(longEdge, position + 0.12, position + 0.88, y, y + 0.039, -0.074, 'trim')
      }
    }
    if (height > 20 && variation(seed ^ 53) > 0.31) {
      const mast = centerDistance + width * 0.6
      geometry.box(longEdge, mast, mast + 0.11, top, top + 2.46, -1.59, -1.48, 'rooftopSteel')
      for (let aerial = 0; aerial < 3; aerial++) {
        geometry.box(longEdge, mast - 0.44, mast + 0.51, top + 1.38 + aerial * 0.38,
          top + 1.43 + aerial * 0.38, -1.63, -1.43, 'rooftopSteel')
      }
    }
  }
}

function interpolate(a: Point, b: Point, weight: number): Point {
  return [a[0] + (b[0] - a[0]) * weight, a[1] + (b[1] - a[1]) * weight]
}

function meritzFacade(
  geometry: BuildingGeometry, ring: Point[], main: FacadeEdge, podium: number,
  height: number, ground: number, levels: number, seed: number, lod: number,
) {
  const [a, b, c, d] = ring.map((_, index) => ring[(main.index + index) % ring.length])
  const seamA = interpolate(a, d, 0.68)
  const seamB = interpolate(b, c, 0.68)
  const glassRing = [a, b, seamB, seamA]
  const graniteRing = [seamA, seamB, c, d]
  const officeRoof = height * 0.76
  const stoneRoof = height * 0.91
  geometry.roof(glassRing, officeRoof, 'roof')
  geometry.roof(graniteRing, stoneRoof, 'roof')
  const glassWalls = edges(glassRing)
  for (const wall of glassWalls) {
    if (wall.index === 2) continue
    geometry.panel(wall, 0, wall.length, 0.02, officeRoof, 0, meritzGlassStyle.wall, true)
    lobbyFacade(geometry, wall, meritzGlassStyle, ground, podium, wall.index === 0, lod)
    upperFacade(geometry, wall, meritzGlassStyle, podium, officeRoof, Math.round(levels * 0.76), seed, lod)
  }
  for (const wall of edges(graniteRing)) {
    const lower = wall.index === 0 ? officeRoof : podium
    geometry.panel(wall, 0, wall.length, wall.index === 0 ? lower : 0.02, stoneRoof, 0, meritzStoneStyle.wall, true)
    upperFacade(geometry, wall, meritzStoneStyle, lower, stoneRoof,
      Math.max(1, Math.round(levels * (stoneRoof - lower) / height)), seed, lod)
  }

  // The inclined canopy projects forward above the dark core and its open upper terrace.
  const canopyFrontA = interpolate(a, d, 0.41)
  const canopyFrontB = interpolate(b, c, 0.41)
  const canopy = [canopyFrontA, canopyFrontB, c, d]
  const depth = (d[0] - canopyFrontA[0]) * -main.dz + (d[1] - canopyFrontA[1]) * main.dx
  const rise = ([x, z]: Point) => height - 9
    + 9 * ((x - canopyFrontA[0]) * -main.dz + (z - canopyFrontA[1]) * main.dx) / depth
  geometry.roof(canopy, rise, 'meritzGranite')
  geometry.roof(canopy, point => rise(point) - 0.95, 'meritzGranite', true)
  for (const wall of edges(canopy)) {
    geometry.roofEdge(wall, rise, 0.95, 'meritzGranite')
  }
  const stoneBack = edges(graniteRing)[2]
  for (const distance of [1.6, stoneBack.length - 3.3]) {
    const [x, , z] = stoneBack.at(distance, stoneRoof, -0.28)
    geometry.box(stoneBack, distance, distance + 1.7, stoneRoof, rise([x, z]) - 0.92, -1.95, -0.28, 'meritzGranite')
  }
}

function araFacade(
  geometry: BuildingGeometry, wall: FacadeEdge, podium: number, height: number, levels: number,
  seed: number, frontage: boolean, lod: number,
) {
  if (wall.length < 5) {
    upperFacade(geometry, wall, araGlazing, podium, height, levels, seed, lod)
    return
  }
  const glassWidth = wall.length * (frontage ? 0.38 : 0.52)
  const glassStart = frontage ? wall.length - glassWidth : 0
  const glassEnd = glassStart + glassWidth
  const [ax, , az] = wall.at(glassStart, 0, 0)
  const [bx, , bz] = wall.at(glassEnd, 0, 0)
  const channel = new FacadeEdge([ax, az], [bx, bz], wall.index)
  geometry.panel(channel, 0, channel.length, podium, height, 0.033, 'glassGreen')
  upperFacade(geometry, channel, araGlazing, podium, height, levels, seed, lod)
  const stoneStart = frontage ? 0 : glassEnd
  const stoneEnd = frontage ? glassStart : wall.length
  const glassBase = podium + (height - podium) * (frontage ? 0.21 : 0.31)
  geometry.panel(wall, stoneStart, stoneEnd, podium, glassBase, 0.042, 'glassBlue')
  for (let course = 0; course < levels; course++) {
    const sill = glassBase + (height - glassBase) * course / levels
    geometry.panel(wall, stoneStart, stoneEnd, sill, sill + 0.048, 0.039, 'araGranite')
  }
  if (lod === 0) {
    geometry.box(wall, glassStart - 0.065, glassStart + 0.086, podium, height, 0.014, 0.24, 'araGranite')
    geometry.box(wall, glassEnd - 0.065, glassEnd + 0.086, podium, height, 0.014, 0.24, 'araGranite')
  }
}

function constructBuilding(geometry: BuildingGeometry, building: Building, roads: Road[], lod: number) {
  const footprint = cleanFootprint(building.footprint)
  if (footprint.length < 3) return
  const walls = edges(footprint)
  const height = Math.max(2.7, building.height)
  const ground = 0.16
  const seed = hash(building.id)
  const samsung = building.name === '삼성전자 서초사옥'
  const meritz = building.name === '메리츠타워'
  const ara = building.name === '아라타워'
  const office = samsung || meritz
  const streetFloor = office ? 5.7 : ara ? 6.15 : 3.49 + variation(seed ^ 715) * 1.16
  const podium = Math.min(height - 0.19, height >= 7 ? streetFloor : height - 0.21)
  const curved = building.name === 'GT타워'
  const baseStyle = curved ? gtStyle : ara ? araStyle : samsung ? samsungVertical
    : styles[height > 49 ? [0, 2, 5][seed % 3] : seed % styles.length]
  const levels = Math.max(1, Math.round(building.levels) - 1)
  if (curved) {
    geometry.sway = (elevation) => {
      const factor = Math.min(1, Math.max(0, (elevation - podium) / (height - podium)))
      return [5.7 * Math.sin(factor * Math.PI * 1.65) * factor, 4.3 * Math.sin(factor * Math.PI * 2.4) * factor]
    }
  }
  const frontageScores = new Map(walls.map((edge) => [edge, frontageDistance(edge, roads)]))
  const main = [...walls].filter((edge) => edge.length > 3.4).sort((a, b) => {
    const first = frontageScores.get(a)!
    const second = frontageScores.get(b)!
    return (first === second ? 0 : first - second) + (b.length - a.length) * 0.23
  })[0]

  if (meritz && footprint.length === 4 && main && height > 30) {
    meritzFacade(geometry, footprint, main, podium, height, ground, levels, seed, Math.min(lod, 1))
    return
  }

  geometry.roof(footprint, height, 'roof')
  for (const wall of walls) {
    const style = samsung && Math.abs(wall.dx) > Math.abs(wall.dz) ? samsungHorizontal : baseStyle
    const exposure = frontageScores.get(wall)!
    const frontage = wall === main || exposure < 13
    if (lod >= 2 && !curved && !ara) {
      const material = style.glazed ? 'distantCurtain' : seed % 2 ? 'distantLimestone' : 'distantConcrete'
      const tiles: Point = [Math.max(1, Math.round(wall.length / style.rhythm)), Math.max(1, levels)]
      geometry.panel(wall, 0, wall.length, 0.02, podium, 0, style.podium)
      geometry.panel(wall, 0, wall.length, podium, height, 0, material, false, { tiles })
      continue
    }
    if (curved) {
      geometry.panel(wall, 0, wall.length, 0.02, podium, 0, style.wall, true)
      for (let floor = 0; floor < levels; floor++) {
        const bottom = podium + floor * (height - podium) / levels
        const top = podium + (floor + 1) * (height - podium) / levels
        geometry.panel(wall, 0, wall.length, bottom, top, 0, style.wall, true)
      }
    } else {
      geometry.panel(wall, 0, wall.length, 0.02, height, 0, style.wall, true)
    }
    if (office || (ara && wall === main)) lobbyFacade(geometry, wall, style, ground, podium, wall === main, lod)
    else storefront(geometry, wall, style, ground, podium, seed, frontage, exposure, lod)
    if (wall.length > 1.4 && lod < 2) {
      geometry.box(wall, 0, wall.length, podium - 0.077, podium + 0.072, 0, 0.16, style.frame)
      if (ara) araFacade(geometry, wall, podium + 0.076, height, levels, seed, wall === main, lod)
      else upperFacade(geometry, wall, style, podium + 0.076, height, levels, seed, lod)
    }

    if (!office && lod === 0 && wall === main && podium > 3 && wall.length > 10 && levels > 2) {
      const board = Math.min(3.1, wall.length * 0.34)
      const position = wall.length - board - 0.91
      geometry.box(wall, position, position + board, podium + 0.29, podium + 1.13, 0.02, 0.154, 'charcoal')
      geometry.panel(wall, position + 0.045, position + board - 0.045, podium + 0.34, podium + 1.09,
        0.158, 'sign', false, { sign: officeSigns[seed % officeSigns.length] })
    }
  }
  roofFurniture(geometry, walls, height, seed, lod)
  geometry.sway = undefined
}

/** Build disposable per-material geometry. Shared scene materials survive chunk eviction. */
export function buildBuildings(scene: Scene, chunk: ChunkData, lod: number): Mesh[] {
  const geometry = new BuildingGeometry()
  const roads = [...chunk.roads, ...(chunk.adjacentRoads ?? [])]
  for (const building of chunk.buildings) constructBuilding(geometry, building, roads, lod)
  return geometry.finish(scene, chunk.id, lod === 0)
}
