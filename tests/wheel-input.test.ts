import { expect, it } from 'vitest'
import { WheelInput, wheelLimit } from '../src/input/DriveTouch'

it('unwraps pointer bearings, saturates at each lock and returns consistently at different frame rates',()=>{
  const wheel=new WheelInput()
  wheel.begin(3.1);wheel.move(-3.1)
  expect(wheel.angle).toBeCloseTo(2*Math.PI-6.2)
  wheel.move(-2);expect(wheel.advance(0,7,1)).toBeGreaterThan(.4)
  wheel.move(0);expect(wheel.angle).toBe(wheelLimit)
  wheel.move(-2);wheel.move(2.2);wheel.move(.2)
  expect(wheel.angle).toBe(-wheelLimit)
  function release(frames:number) {
    const w=new WheelInput();w.begin(0);w.move(1);w.release()
    for(let i=0;i<frames;i++) w.advance(.3/frames,7,1)
    return w.angle
  }
  expect(release(9)).toBeCloseTo(release(36),8)
  wheel.clear();expect(wheel.advance(.1,7,1)).toBe(0)
})
