export type Point = [x: number, z: number]
export type DataSource = 'osm' | 'authored'

export interface Road {
  id: string
  name?: string
  kind: string
  points: Point[]
  width: number
  lanes: number
  dataSource: DataSource
  oneWay?: boolean
  /** Distance from the first point of the original way to this fragment. */
  distanceFromStart?: number
  widthSource?: 'osm' | 'estimated'
  lanesSource?: 'osm' | 'estimated'
  sourceNodeIds?: string[]
  crossing?: boolean
  surface?: string
  speedLimit?: number
}

export interface Building {
  id: string
  footprint: Point[]
  height: number
  levels: number
  name?: string
  dataSource: DataSource
  heightSource: 'osm' | 'estimated'
  levelsSource?: 'osm' | 'estimated'
}

export interface Entrance {
  id: string
  position: Point
  name: string
  /** Clockwise radians from north, estimated from neighboring roads. */
  bearing: number
  dataSource: DataSource
  ref?: string
}

export interface MappedPoint {
  id: string
  position: Point
  kind: 'traffic_signals' | 'crossing' | 'bus_stop'
  dataSource: DataSource
  name?: string
  ref?: string
}

export interface GreenSpace {
  id: string
  footprint: Point[]
  kind: string
  dataSource: DataSource
}

export interface ChunkData {
  id: string
  x: number
  z: number
  roads: Road[]
  buildings: Building[]
  /** Surveyed silhouettes beyond the playable world edge. */
  backgroundBuildings?: Building[]
  /** Continuations of surveyed roads in the visible, non-playable surroundings. */
  backgroundRoads?: Road[]
  backgroundGround?: WorldBounds[]
  entrances: Entrance[]
  /** Nearby clipped road segments for placement and adjacency checks. */
  adjacentRoads?: Road[]
  mappedPoints?: MappedPoint[]
  greenSpaces?: GreenSpace[]
}

export interface WorldBounds {
  minX: number
  minZ: number
  maxX: number
  maxZ: number
}

export interface ChunkReference {
  id: string
  x: number
  z: number
  url: string
}

export interface WorldManifest {
  chunkSize: number
  bounds: WorldBounds
  spawn: { position: Point; heading: number }
  chunks: ChunkReference[]
  attribution: string
  origin?: { latitude: number; longitude: number }
  licenseUrl?: string
  sourceUrl?: string
  schemaVersion?: number
}
