import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import type { AssetPlacement } from '../assets/AssetRegistry'
import type { Building, ChunkData, Point, Road } from '../world/types'
import { BuildingGeometry, FacadeEdge, cleanFootprint } from './BuildingGeometry'
import type { BuildingMaterial } from './BuildingMaterials'
import { archetypeStyle, classifyBuilding, type FacadeStyle } from './BuildingArchetypes'
import { commercialGallery, curtainWallFacade, recessedFacade } from './OfficeFacades'
import { seochoArcade } from './SeochoArcade'
import { graphicsFor, mobileGraphics } from './GraphicsQuality'

import { seochoPortico } from './SeochoPortico'

const gtStyle = archetypeStyle('curvedFacade')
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
const officeSigns = [17, 28, 8, 11, 15, 19, 22, 31]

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
  const masonryPiers = !style.glazed && lod === 0 && edge.length > 8
    && variation(seed ^ (edge.index * 1901)) > .30
  const deep = masonryPiers ? 0.30 : 0.21
  for (let floor = 0; floor < levels; floor++) {
    const sill = from + floor * floorHeight
    const lower = sill + floorHeight * (style.glazed ? 0.15 : 0.24)
    const upper = sill + floorHeight * (style.compactWindows ? 0.63 : style.glazed ? 0.96 : 0.85)

    for (let bay = 0; bay < bayCount; bay++) {
      const left = bay * bayWidth + reveal
      const right = (bay + 1) * bayWidth - reveal
      const choice = variation(seed ^ (edge.index * 809 + bay * 53 + floor * 2317))
      const glass = style.glass[style.glazed && floor === levels - 1 && levels > 6 && !style.finDepth ? 1 : 0]
      geometry.panel(edge, left - 0.044, right + 0.044, lower - 0.07, upper + 0.064, 0.038, style.frame)
      geometry.panel(edge, left, right, lower, upper, 0.074, glass)
      if (lod === 0 && !style.glazed && bayWidth > 1.6) {
        geometry.box(edge, left - 0.07, right + 0.07, lower - 0.12, lower - 0.039, 0, deep, style.frame)
      }
      if (lod === 0 && bayWidth > 2.15 && (!style.glazed || choice > 0.62)) {
        const mid = left + (right - left) * 0.66
        geometry.panel(edge, mid - 0.026, mid + 0.026, lower, upper, 0.102, style.frame)
      }
      if (lod === 0 && floor < 4 && choice > .993 && upper - lower > 0.9) {
        geometry.panel(edge, left + 0.17, right - 0.14, upper - 0.31, upper - 0.27, 0.102, 'shopWarm')
      }
      if (lod === 0 && style.glazed && floor <= 4 && choice > .986 && upper - lower > .65) {
        const blindY = upper - (upper - lower) * .17
        geometry.panel(edge, left + .04, right - .04, blindY, upper - .03, .086, 'glassBlind')
      }
    }

    if (!style.finDepth && (style.glazed || floor % 3 === 0)) {
      geometry.box(edge, 0, edge.length, sill + 0.012, sill + 0.1, 0, style.glazed ? 0.16 : 0.12, style.frame)
    }
  }

  if (masonryPiers) {
    for (let bay = 0; bay <= bayCount; bay += 2) {
      const x = bay * bayWidth
      geometry.box(edge, Math.max(0, x - .14), Math.min(edge.length, x + .14),
        from, to - .06, .007, deep, style.wall)
    }
    geometry.box(edge, -.05, edge.length + .05, to - .24, to + .05, .009, deep + .035, style.frame)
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

function bladeSign(
  geometry: BuildingGeometry, wall: FacadeEdge, x: number, bottom: number, top: number, sign: number,
) {
  const [ax, , az] = wall.at(x, 0, 0.10)
  const [bx, , bz] = wall.at(x, 0, 0.99)
  const blade = new FacadeEdge([ax, az], [bx, bz])
  geometry.box(blade, 0, blade.length, bottom, top, -0.065, 0.065, 'trim')
  geometry.panel(blade, 0.055, blade.length - 0.055, bottom + 0.067, top - 0.067,
    0.071, 'signBlade', false, { sign })
  const [rx, , rz] = blade.at(blade.length, 0, -0.071)
  const [sx, , sz] = blade.at(0, 0, -0.071)
  const reverse = new FacadeEdge([rx, rz], [sx, sz])
  geometry.panel(reverse, 0.055, blade.length - 0.055, bottom + 0.067, top - 0.067,
    0, 'signBlade', false, { sign })
  geometry.box(wall, x - 0.11, x + 0.11, bottom + 0.16, bottom + 0.22, 0.006, 0.33, 'trim')
  geometry.box(wall, x - 0.11, x + 0.11, top - 0.23, top - 0.17, 0.006, 0.33, 'trim')
}

interface StorefrontAssets {
  scene: Scene
  chunkId: string
  limit: number
  placements: AssetPlacement[]
  fallbacks: Mesh[]
}

function storefront(
  geometry: BuildingGeometry, edge: FacadeEdge, style: FacadeStyle, ground: number,
  height: number, seed: number, frontage: boolean, exposure: number, lod: number,
  assets?: StorefrontAssets, featured = false,
) {
  geometry.panel(edge, 0, edge.length, ground, height, 0.007, style.podium)
  if (lod >= 2 || !frontage || edge.length < 2.5 || height - ground < 2.5) return

  const count = Math.max(1, Math.floor(edge.length / (3.9 + variation(seed ^ 221) * 1.2)))
  const bayWidth = edge.length / count
  const lintel = Math.min(3.05, height - 0.84)
  const canProject = exposure > 0.54
  const depth = lod === 0 && canProject ? Math.min(0.54, 0.11 + exposure * 0.15) : 0.13
  for (let index = 0; index < count; index++) {
    const variant = variation(seed + index * 81 + edge.index * 177)
    const left = index * bayWidth + 0.20
    const right = (index + 1) * bayWidth - 0.20
    const doorsOnRight = variant > 0.37
    const doorWidth = Math.min(1.14, bayWidth * 0.34)
    const doorLeft = doorsOnRight ? right - doorWidth : left
    const doorRight = doorLeft + doorWidth
    const displayLeft = doorsOnRight ? left : doorRight
    const displayRight = doorsOnRight ? doorLeft : right
    const displaySpan = displayRight - displayLeft
    const surround: BuildingMaterial = variant > 0.69 ? 'wood' : variant > 0.36 ? 'trim' : 'shopPorcelain'
    const back: BuildingMaterial = variant > 0.38 ? 'shopInterior' : 'shopDark'
    const sign = shopSigns[Math.floor(variation(seed + edge.index * 109 + index * 34) * shopSigns.length)]
    const placed = assets && assets.placements.length < assets.limit && depth > .19 && right - left > 2.4
      && index === (featured ? Math.min(1, count - 1) : Math.floor(count * .55))
    const display = placed ? new BuildingGeometry() : geometry

    display.panel(edge, left, right, ground + .08, lintel, 0.037, back)
    display.box(edge, left, right, ground, ground + 0.09, 0.019, depth, surround)
    display.box(edge, left - 0.058, right + 0.058, lintel - 0.045, lintel + 0.112, 0.019, depth + 0.035, surround)
    for (const upright of [left, doorLeft, doorRight, right]) {
      display.box(edge, upright - 0.043, upright + 0.043, ground + 0.09, lintel, 0.027, depth + 0.014, surround)
    }

    display.panel(edge, doorLeft + 0.04, doorRight - 0.05, ground + 0.091, lintel - 0.08, 0.091, 'glassShadow')
    display.box(edge, doorLeft + 0.029, doorRight - 0.03, ground + 1.92, ground + 1.97, 0.085, 0.129, surround)
    display.box(edge, doorRight - 0.15, doorRight - 0.112, ground + 0.91, ground + 1.13, 0.095, 0.166, 'aluminum')
    display.box(edge, displayLeft, displayRight, ground + .18, ground + .42, 0.024, depth, surround)
    if (lod === 0 && displaySpan > 1.08) {
      display.panel(edge, displayLeft + 0.058, displayRight - 0.058, ground + .42, lintel - .10, depth - .015,
        depth > .18 ? 'shopGlass' : 'shopDark')
      const center = (displayLeft + displayRight) / 2
      display.box(edge, center - 0.023, center + 0.023, ground + .41, lintel - .05, depth - 0.031, depth + 0.012, surround)
      display.box(edge, displayLeft + .09, displayRight - .09, lintel - .225, lintel - .165, .07, Math.max(.13, depth - .05), 'shopWarm')

      const counterY = ground + (variant > 0.62 ? 0.95 : 0.71)
      display.box(edge, displayLeft + .12, displayRight - .11, counterY - .28, counterY, .055, depth * .8, 'wood')
      display.box(edge, displayLeft + .09, displayRight - .09, counterY, counterY + .046, .037, depth * .86, 'shopPorcelain')
      const items = Math.min(6, Math.floor(displaySpan * 2.1))
      for (let item = 0; item < items; item++) {
        const x = displayLeft + 0.18 + item * (displaySpan - .35) / items
        const itemHeight = .08 + variation(seed ^ (item * 141 + index * 913)) * .22
        const material = item % 3 === 1 ? 'awningRed' : item % 3 === 2 ? 'awningGreen' : 'shopPorcelain'
        display.box(edge, x, x + .094, counterY + .047, counterY + .047 + itemHeight,
          .073, Math.max(.11, depth * .7), material)
      }
    }

    if (placed) {
      const fallback = display.finish(assets.scene, assets.chunkId + '-module-' + assets.placements.length, false)
      assets.fallbacks.push(...fallback)
      assets.placements.push({
        asset: 'retailStorefront',
        position: edge.at((left + right) / 2, ground + .015, .042),
        yaw: Math.atan2(edge.dz, -edge.dx),
        scale: [(right - left) / 3.5, (lintel - ground - .045) / 2.45, Math.max(.70, depth / .638)],
        onReady: () => { for (const mesh of fallback) mesh.setEnabled(false) },
      })
    }

    const boardTop = Math.min(height - .046, lintel + 1.17)
    const boardBottom = lintel + 0.105
    const signWidth = Math.min(right - left - 0.08, (boardTop - boardBottom) * (variant < 0.35 ? 2.82 : 4.1))
    const center = variant < 0.35 ? left + signWidth * .53 : (left + right) * .5
    geometry.box(edge, left - .06, right + .06, boardBottom - .037, boardTop + .041, .021, depth + .063, surround)
    geometry.panel(edge, center - signWidth / 2, center + signWidth / 2, boardBottom, boardTop,
      depth + .07, 'sign', false, { sign })

    if (lod === 0 && canProject && variant > 0.4) {
      const awning = variant > 0.74 ? 'awningRed' : 'awningGreen'
      const overhang = Math.min(.98, depth + exposure * .25)
      geometry.box(edge, left - .07, right + .07, lintel + .008, lintel + .099, .10, overhang, awning, -.19)
      geometry.box(edge, left - .07, right + .07, lintel - .265, lintel - .10, overhang - .062, overhang + .02, awning)
      geometry.box(edge, doorLeft + .05, doorRight - .04, ground - .037, ground + .048, .013, depth + .28, 'limestone')
    }
    if (lod === 0 && exposure > 2.0 && variant > .67) {
      geometry.box(edge, left + .10, left + .63, ground, ground + .34, depth, depth + .36, 'warmConcrete')
      geometry.box(edge, left + .08, left + .65, ground + .335, ground + .39, depth - .02, depth + .37, 'plantSoil')
      for (let stem = 0; stem < 5; stem++) {
        const x = left + .13 + stem * .085
        geometry.box(edge, x, x + .088, ground + .38, ground + .51 + stem % 3 * .091,
          depth + .045, depth + .28, 'plantLeaf')
      }
    }
    if (lod === 0 && canProject && index === 0 && variant > .34 && height > 3.8) {
      bladeSign(geometry, edge, left, lintel - .14, lintel + 1.46, sign)
    }
  }
}

function upperShops(
  geometry: BuildingGeometry, edge: FacadeEdge, podium: number, height: number,
  levels: number, seed: number, exposure: number, lod: number,
) {
  if (edge.length < 6 || levels < 2 || height - podium < 5 || lod > 1) return
  const storyHeight = (height - podium) / levels
  const floors = lod === 0 && edge.length > 10.3 && height - podium > 7.6
    && variation(seed + 109 * edge.index) > .32 ? 2 : 1
  const width = Math.min(edge.length - .65, Math.max(5.4, edge.length * .71))
  const offset = width === edge.length - .65 ? .325 : (edge.length - width) * (.1 + .72 * variation(seed ^ 1911))
  const groups = 1 + Number(width > 10.6)
  for (let floor = 0; floor < floors; floor++) {
    const y = podium + storyHeight * floor + .39
    const x = offset + floor * .29
    for (let group = 0; group < groups; group++) {
      const left = x + width / groups * group
      const right = left + width / groups - .1 - floor * .22
      const sign = officeSigns[(seed + floor * 13 + group * 17 + edge.index) % officeSigns.length]
      const tall = floor === 0 ? 1.20 : .88
      if (y + tall >= height - .16 || right >= edge.length - .04) continue
      geometry.box(edge, left - .057, right + .055, y - .028, y + tall + .036, .11, .30,
        group % 2 ? 'trim' : 'shopPorcelain')
      geometry.panel(edge, left, right, y, y + tall, .309, 'sign', false, { sign })
      if (lod === 0 && floor === 0) {
        geometry.box(edge, left, right, y - .116, y - .071, .093, .37, 'aluminum')
      }
    }
  }
  if (lod === 0 && exposure >= .9 && height > podium + storyHeight * 1.55) {
    const sign = officeSigns[(seed + edge.index + 4) % officeSigns.length]
    const bottom = podium + .17
    bladeSign(geometry, edge, Math.min(edge.length - .48, offset + width + .33), bottom,
      Math.min(height - .17, bottom + 2.11), sign)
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
    if (lod === 0 && front && width > 1.35) {
      geometry.box(edge, x, right, ground + .09, ground + .245, .026, .32, style.podium)
      geometry.box(edge, x - .092, x + .14, ground + .24, transom, .048, .329, style.podium)
      geometry.panel(edge, x + .17, right - .10, ground + .25, transom - .15, .272, 'shopGlass')
      geometry.box(edge, x + .19, right - .12, transom - .419, transom - .371, .045, .247, 'shopWarm')
      if (bay % 3 === 1) {
        geometry.box(edge, x + .30, right - .26, ground + .26, ground + .82, .034, .201, 'wood')
      }
    } else if (bay % 3 === 1) {
      geometry.panel(edge, x + 0.11, right - 0.11, transom - 0.48, transom - 0.39, 0.035, 'shopWarm')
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
  const wideCore = height > 22 && variation(seed ^ 1403) > .62
  const width = Math.min(wideCore ? 8.1 : 4.2, longEdge.length * 0.26)
  const top = height + (height > 35 ? 1.9 + variation(seed + 6492) * 2.15 : 1.45)
  const core: BuildingMaterial = wideCore ? 'charcoal' : 'warmConcrete'
  geometry.box(longEdge, centerDistance - width, centerDistance + width, height, top, -4.2, -0.7, core)
  geometry.box(longEdge, centerDistance - width - 0.15, centerDistance + width + 0.15,
    top, top + 0.12, -4.35, -0.54, 'roof')

  if (lod === 0) {
    if (wideCore) {
      geometry.box(longEdge, centerDistance - width * .62, centerDistance + width * .62,
        top + .12, top + .85, -3.64, -1.46, 'charcoal')
      for (let slat = 0; slat < 7; slat++) {
        const y = height + .52 + slat * .13
        geometry.box(longEdge, centerDistance - width + .2, centerDistance + width - .2,
          y, y + .048, -.695, -.562, 'rooftopSteel')
      }
    }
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
  // Six floors and six bays per sheet. Keep the stone piers, spandrels,
  // glass roughness and recess normals visible from across the junction.
  geometry.panel(wall,stoneStart,stoneEnd,glassBase,height,.055,'westStoneBays',false,{
    tiles:[Math.max(1,Math.round((stoneEnd-stoneStart)/2.9))/6,(height-glassBase)/22.5],
  })
  for (let level=3; level<levels; level+=3) {
    const y=glassBase+(height-glassBase)*level/levels
    geometry.box(wall,stoneStart,stoneEnd,y,y+.13,.06,.32,'araGranite')
  }
  if (lod === 0) {
    geometry.box(wall, glassStart - 0.065, glassStart + 0.086, podium, height, 0.014, 0.24, 'araGranite')
    geometry.box(wall, glassEnd - 0.065, glassEnd + 0.086, podium, height, 0.014, 0.24, 'araGranite')
  }
}

function constructBuilding(
  geometry: BuildingGeometry, building: Building, roads: Road[], lod: number, high: boolean, mobile: boolean,
  assets?: StorefrontAssets,
) {
  const footprint = cleanFootprint(building.footprint)
  if (footprint.length < 3) return
  const walls = edges(footprint)
  const height = Math.max(2.7, building.height)
  const ground = 0.16
  const seed = hash(building.id)
  const samsung = building.name === '삼성전자 서초사옥'
  const meritz = building.name === '메리츠타워'
  const ara = building.name === '아라타워'
  const kind = classifyBuilding(building, seed)
  const curved = kind === 'curvedFacade'
  const commercial = kind === 'commercialComplex'
  const recessed = kind === 'stoneCladOffice' || kind === 'lowRiseRetail' || kind === 'metalPanelStructure'
  const office = samsung || meritz || ((kind === 'curtainWallOffice' || kind === 'stoneCladOffice') && height > 56)
  let streetFloor = 3.49 + variation(seed ^ 715) * 1.16
  if (office) streetFloor = 5.73
  else if (commercial) streetFloor = ara ? 6.15 : 5.28 + variation(seed ^ 11471) * .91
  const podium = Math.min(height - 0.19, height >= 7 ? streetFloor : height - 0.21)
  const baseStyle = curved ? gtStyle : ara ? araStyle : samsung ? samsungVertical : archetypeStyle(kind)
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
      const west = wall.start[0] < -25
      const material = west && !style.glazed ? 'westBrickBays' : style.glazed ? 'distantCurtain' : seed % 2 ? 'distantLimestone' : 'distantConcrete'
      const tiles: Point = [Math.max(1, Math.round(wall.length / style.rhythm)), Math.max(1, levels)]
      geometry.panel(wall, 0, wall.length, 0.02, podium, 0, style.podium)
      if (material === 'westBrickBays') { tiles[0] /= 6; tiles[1] /= 6 }
      geometry.panel(wall, 0, wall.length, podium, height, 0, material, false, { tiles })
      continue
    }
    const portico = samsung && lod < 2 && wall.length > 12 && wall.start[1] > -130 && wall.dz > -.60 && wall.dx < -.4
    if (portico) {
      geometry.collisionWall(wall,.02,height)
      geometry.panel(wall,0,wall.length,podium-.12,height,0,style.wall)
    } else if (curved) {
      geometry.panel(wall, 0, wall.length, 0.02, podium, 0, style.wall, true)
      for (let floor = 0; floor < levels; floor++) {
        const bottom = podium + floor * (height - podium) / levels
        const top = podium + (floor + 1) * (height - podium) / levels
        geometry.panel(wall, 0, wall.length, bottom, top, 0, !high || lod >= 2 ? 'westCurtainGlass' : style.wall, true,
          { tiles: [Math.max(1, Math.round(wall.length/style.rhythm)) / 14, 1/8], vOffset: floor/8 })
      }
    } else if (recessed) {
      geometry.collisionWall(wall, 0.02, height)
      geometry.panel(wall, 0, wall.length, 0.02, podium + .085, 0, style.wall)
    } else {
      geometry.panel(wall, 0, wall.length, 0.02, height, 0, style.wall, true)
    }
    // The opposite station corners remain visible across the width of the junction.
    const cornerGallery = ['미진프라자','한결빌딩','몬테소리빌딩','강남센터빌딩'].includes(building.name ?? '') && wall === main
    const westernArcade = lod === 0 && wall.length > 8 && frontage && exposure > 2 &&
      (ara || building.name === '모람센터' || building.name === '대각빌딩' || cornerGallery)
    if (portico) {
      seochoPortico(geometry,wall,podium)
    } else if (westernArcade) {
      seochoArcade(geometry, wall, podium, office, ara || office || cornerGallery)
      if (wall.length >= 12) {
        bladeSign(geometry, wall, wall.length * .33, podium + .7, podium + 3.8, seed % 32)
      }
    } else if (office || (ara && wall === main)) {
      lobbyFacade(geometry, wall, style, ground, podium, wall === main, lod)
    } else {
      const featured = ara && wall.length > 14 && wall.start[1] < -8
      const useModule = featured || (wall === main && commercial && seed % 2 === 0)
      storefront(geometry, wall, style, ground, podium, seed, frontage, exposure, lod,
        useModule ? assets : undefined, featured)
      if (commercial && frontage && lod < 2) commercialGallery(geometry, wall, podium, lod, high)
    }
    if (ara && lod >= 2) araFacade(geometry,wall,podium,height,levels,seed,wall===main,lod)
    if (lod < 2) {
      geometry.box(wall, 0, wall.length, podium - 0.077, podium + 0.085, 0, 0.16, style.frame)
      const start = podium + .079
      // Keep the first four storeys modelled at pedestrian viewing distance.
      // Upper repetitive bays share a mipmapped facade sheet on touch presets.
      const nearLevels = !high && !ara ? Math.min(levels, mobile ? 4 : 6) : levels
      const modelTop = start + (height - start) * nearLevels / levels
      if (nearLevels < levels && !curved) {
        const atlas = style.glazed ? 'westCurtainGlass' : 'westStoneBays'
        const columns = style.glazed ? 14 : 6
        const rows = style.glazed ? 8 : 6
        geometry.panel(wall, 0, wall.length, modelTop, height, .09, atlas, false, {
          tiles: [Math.max(1, Math.round(wall.length / style.rhythm)) / columns, (levels - nearLevels) / rows],
        })
      }
      if (ara) araFacade(geometry, wall, start, modelTop, nearLevels, seed, wall === main, lod)
      else if (recessed) recessedFacade(geometry, wall, style, kind, start, modelTop, nearLevels, seed, lod, high)
      else if (curved || samsung) upperFacade(geometry, wall, style, start, modelTop, nearLevels, seed, lod)
      else curtainWallFacade(geometry, wall, style, start, modelTop, nearLevels, seed, lod, high)
    }

    if (!office && !ara && !curved && podium > 3 && (wall === main || (exposure < 6 && height < 32))) {
      upperShops(geometry, wall, podium, height, levels, seed, exposure, lod)
    }
  }
  roofFurniture(geometry, walls, height, seed, lod)
  geometry.sway = undefined
}

/** Build disposable per-material geometry. Shared scene materials survive chunk eviction. */
export function buildBuildings(scene: Scene, chunk: ChunkData, lod: number, assetPlacements?: AssetPlacement[]): Mesh[] {
  const geometry = new BuildingGeometry()
  const roads = [...chunk.roads, ...(chunk.adjacentRoads ?? [])]
  const tier = graphicsFor(scene).tier
  const assets = lod === 0 && assetPlacements
    ? { scene, chunkId: chunk.id, limit: assetPlacements.length + ((tier === 'high' || tier === 'ultra') ? 3 : 1),
      placements: assetPlacements, fallbacks: [] as Mesh[] }
    : undefined
  const featured = assets && chunk.buildings.find(building => building.name === '아라타워')
  if (featured) constructBuilding(geometry, featured, roads, lod, tier === 'high' || tier === 'ultra', mobileGraphics(tier), assets)
  for (const building of chunk.buildings) {
    if (building !== featured) constructBuilding(geometry, building, roads, lod, tier === 'high' || tier === 'ultra', mobileGraphics(tier), assets)
  }
  return [...geometry.finish(scene, chunk.id, lod === 0), ...(assets?.fallbacks ?? [])]
}
