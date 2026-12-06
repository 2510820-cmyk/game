import { describe, expect, it } from 'vitest'
import {citySeed,cityRandom,laneBend,lanePose,fleet} from '../src/rendering/CityPopulation'
import {westPavement,nextPavementLink} from '../src/rendering/SidewalkJourneys'

describe('west intersection population',()=>{
  it('replays an explicit seed independently of actor loading order',()=>{
    expect(citySeed('?seed=0')).toBe(0)
    const run=(s:number,id:string)=>{const rng=cityRandom(s,id);return Array.from({length:12},()=>rng())}
    expect(run(199,'west')).toEqual(run(199,'west'))
    expect(run(199,'west')).not.toEqual(run(199,'other'))
    expect(new Set([1,2,3,4,5].map(seed=>run(seed,'west').join())).size).toBe(5)
    expect(new Set(fleet.map(car=>car.length)).size).toBe(8)
  })
  it('joins straight lanes tangentially at the start and end of each arc',()=>{
    const out={along:0,side:0,angle:0}
    lanePose(16,Infinity,14,out);expect(out).toEqual({along:16,side:0,angle:0})
    lanePose(20,20,14,out);expect(out).toEqual({along:20,side:0,angle:0})
    lanePose(20+7*Math.PI+4,20,14,out)
    expect(out.along).toBeCloseTo(34);expect(out.side).toBeCloseTo(18);expect(out.angle).toBeCloseTo(Math.PI/2)
  })
  it('arrives tangent to right and left outbound lanes at the chosen lateral offset',()=>{
    for(const direction of [1,-1] as const){
      const radius=direction===1?15:24, offset=direction===1?11.5:5.2
      const bend=laneBend(-88,9,1,0,direction,radius,offset)
      const p={along:0,side:0,angle:0}
      lanePose(bend+Math.PI*radius/2+20,bend,radius,p,direction)
      expect(-88+p.along).toBeCloseTo(-direction*offset)
      expect(p.angle).toBeCloseTo(direction*Math.PI/2)
    }
  })
  it('reaches all destinations without jumping across the road',()=>{
    const stops=westPavement(1)
    for(let a=0;a<stops.length;a++)for(let b=0;b<stops.length;b++){
      let at=a
      for(let steps=0;at!==b && steps<stops.length;steps++){
        const next=nextPavementLink(at,b)
        expect(Math.hypot(stops[at].x-stops[next].x,stops[at].z-stops[next].z)).toBeLessThan(21)
        at=next
      }
      expect(at).toBe(b)
    }
  })
})
