import {expect,it} from 'vitest'
import {FrameWindow} from '../src/ui/PerformanceHud'

it('counts a stall in throughput and the slowest one percent',()=>{
  const frames = new FrameWindow()
  for(let i=0;i<99;i++) frames.add(10)
  expect(frames.snapshot().low).toBeNull()
  frames.add(100)
  expect(frames.snapshot().low).toBe(10)
  expect(frames.snapshot().average).toBeCloseTo(100000/1090)
  frames.reset()
  expect(frames.snapshot().average).toBeNull()
})

it('evicts the oldest intervals in chronological order',()=>{
  const frames=new FrameWindow()
  for(let i=1;i<=250;i++)frames.add(i)
  expect(frames.snapshot().ordered).toEqual(Array.from({length:240},(_,i)=>11+i))
})
