import {expect,it} from 'vitest'
import {readSettings} from '../src/input/DrivingSettings'
it('retains supported settings and restores invalid, obsolete or damaged values',()=>{
  const defaults=readSettings(null)
  expect(readSettings('bad')).toEqual(defaults)
  expect(readSettings('null')).toEqual(defaults)
  expect(readSettings('{"scale":0,"look":1.5,"opacity":"1"}')).toEqual({...defaults,look:1.5})
})
