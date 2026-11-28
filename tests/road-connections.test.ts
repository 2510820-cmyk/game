import { expect, it } from 'vitest'
import { roadConnections } from '../src/rendering/RoadConnections'
import type { Point, Road } from '../src/world/types'

function contains(outline: Point[], [x, z]: Point) {
  return outline.every(([aX, aZ], index) => {
    const [bX, bZ] = outline[(index + 1) % outline.length]
    return (bX - aX) * (z - aZ) - (bZ - aZ) * (x - aX) > 0
  })
}

it('paves the wedge between turning roads at their shared map node only', () => {
  const fromWest: Road = {
    id: 'way/1@0_0/0', kind: 'residential', width: 6, lanes: 2, dataSource: 'osm',
    points: [[-20, 0], [0, 0]], sourceNodeIds: ['node/1', 'node/2'],
  }
  const toNorth: Road = {
    ...fromWest, id: 'way/2@0_0/0',
    points: [[0, 0], [0, 20]], sourceNodeIds: ['node/2', 'node/3'],
  }
  const [join] = roadConnections([fromWest, toNorth])
  expect(join.center).toEqual([0, 0])
  expect(contains(join.outline, [1, -1])).toBe(true)
  expect(contains(join.outline, [3, -3])).toBe(false)
  expect(roadConnections([{ ...toNorth, sourceNodeIds: ['node/4', 'node/3'] }, fromWest])).toEqual([])
})
