import type { Point, Road } from '../world/types'

interface Approach {
  road: Road
  toward: Point
}

interface RoadNode {
  center: Point
  approaches: Approach[]
}

export function sourceRoadId(road: Road) {
  return road.id.split('@', 1)[0]
}

function turn(a: Point, b: Point, c: Point) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

function hull(points: Point[]): Point[] {
  points.sort(([x, z], [nextX, nextZ]) => x - nextX || z - nextZ)
  function half(ordered: Point[]) {
    const edge: Point[] = []
    for (const point of ordered) {
      while (edge.length >= 2 && turn(edge[edge.length - 2], edge[edge.length - 1], point) <= 1e-6) edge.pop()
      edge.push(point)
    }
    return edge.slice(0, -1)
  }
  return [...half(points), ...half(points.reverse())]
}

/**
 * The caps of consecutive ways can fan apart at shared nodes. Connect their
 * edges within a short distance of the node, including turns and lane changes.
 */
export function roadConnections(roads: Road[]) {
  const nodes = new Map<string, RoadNode>()
  function approach(id: string, center: Point, toward: Point, road: Road) {
    const node = nodes.get(id)
    if (node) node.approaches.push({ road, toward })
    else nodes.set(id, { center, approaches: [{ road, toward }] })
  }

  for (const road of roads) {
    if (road.sourceNodeIds?.length !== road.points.length) continue
    for (let i = 1; i < road.points.length; i++) {
      const from = road.points[i - 1]
      const to = road.points[i]
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.05) continue
      approach(road.sourceNodeIds[i - 1], from, to, road)
      approach(road.sourceNodeIds[i], to, from, road)
    }
  }

  const connections: { center: Point; outline: Point[] }[] = []
  for (const node of nodes.values()) {
    const sourceIds = new Set(node.approaches.map(({ road }) => sourceRoadId(road)))
    if (sourceIds.size < 2) continue
    const { center, approaches } = node
    const tips = approaches.flatMap(({ road, toward }): Point[] => {
      const x = toward[0] - center[0]
      const z = toward[1] - center[1]
      const length = Math.hypot(x, z)
      const reach = Math.min(3.2, length * 0.35) / length
      const radius = road.width * 0.5 / length
      return [0, reach].flatMap(distance => [-radius, radius].map((side): Point => [
        center[0] + x * distance - z * side, center[1] + z * distance + x * side,
      ]))
    })
    const outline = hull(tips)
    if (outline.length >= 3) connections.push({ center, outline })
  }
  return connections
}
