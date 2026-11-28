import type { Point } from './types'

export const WORLD_ORIGIN = { latitude: 37.49794, longitude: 127.0276 }
export const CHUNK_SIZE = 128

// WGS84 tangent scale at the project origin. The city uses one local frame.
const radians = (degrees: number): number => degrees * Math.PI / 180
const originLatitude = radians(WORLD_ORIGIN.latitude)
const semiMajorAxis = 6_378_137
const eccentricitySquared = 0.00669437999014
const originScale = Math.sqrt(1 - eccentricitySquared * Math.sin(originLatitude) ** 2)
const eastRadius = semiMajorAxis * Math.cos(originLatitude) / originScale
const northRadius = semiMajorAxis * (1 - eccentricitySquared) / originScale ** 3

/** East-positive x and north-positive z, in meters. */
export function projectCoordinate(latitude: number, longitude: number): Point {
  return [
    radians(longitude - WORLD_ORIGIN.longitude) * eastRadius,
    radians(latitude - WORLD_ORIGIN.latitude) * northRadius,
  ]
}

export function chunkIndex(x: number, z: number, chunkSize = CHUNK_SIZE): Point {
  return [Math.floor(x / chunkSize), Math.floor(z / chunkSize)]
}

export function chunkId(x: number, z: number): string {
  return `${x}_${z}`
}
