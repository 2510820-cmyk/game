import { describe, expect, it } from 'vitest'
import { IntersectionSignal } from '../src/rendering/IntersectionSignal'

describe('west junction', () => {
  it('reserves the whole crossing and its clearance interval before admitting a walker', () => {
    const signal = new IntersectionSignal()
    const duration = 42.6 / 1.55
    expect(signal.green('east')).toBe(true)
    expect(signal.mayStartWestCrossing(duration)).toBe(false)
    signal.advance(18)
    expect(signal.green('east') || signal.green('north')).toBe(false)
    signal.advance(3)
    expect(signal.mayStartWestCrossing(duration)).toBe(true)
    signal.advance(duration)
    expect(signal.green('east')).toBe(false)
    expect(signal.mayStartWestCrossing(duration)).toBe(false)
    signal.advance(42 - duration)
    expect(signal.green('east')).toBe(true)
  })
})
