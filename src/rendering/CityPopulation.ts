export const fleet = [
  {id:'boulevardSedan', width:1.84,length:4.58,height:1.40},
  {id:'hatch', width:1.64,length:3.65,height:1.50},
  {id:'crossover', width:1.89,length:4.60,height:1.76},
  {id:'coupe', width:1.93,length:4.52,height:1.26},
  {id:'fastback', width:1.91,length:4.88,height:1.46},
  {id:'van', width:1.97,length:5.18,height:1.94},
  {id:'boxtruck', width:1.93,length:5.16,height:2.62},
  {id:'citybus', width:2.45,length:9.60,height:3.09},
] as const

export function citySeed(query='') {
  const value = new URLSearchParams(query).get('seed')
  if (value && /^\d{1,10}$/.test(value) && Number(value) <= 0xffffffff) return Number(value)
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

/** Chunk-local streams keep actor identity independent of network/LOD completion order. */
export function cityRandom(seed: number, identity: string) {
  let state = seed
  for (const c of identity) state = Math.imul(state ^ c.charCodeAt(0), 16777619)
  return () => {
    state = state + 0x6d2b79f5 | 0
    let h = Math.imul(state ^ state >>> 15, state | 1)
    h ^= h + Math.imul(h ^ h >>> 7, h | 61)
    return ((h ^ h >>> 14) >>> 0) / 4294967296
  }
}

/** A quarter circle tangent to both carriageways; distance is arc length. */
export function lanePose(distance:number, bend:number, radius:number, out:{along:number;side:number;angle:number}) {
  const turning = Math.max(0,distance-bend)
  const arc = Math.min(turning/radius,Math.PI/2)
  out.along = Math.min(distance,bend) + radius*Math.sin(arc)
  out.side = radius*(1-Math.cos(arc)) + Math.max(0,turning-radius*Math.PI/2)
  out.angle = arc
}
