// Run against the production dist. Counters and recorder hooks exist only in this browser.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir,writeFile } from 'node:fs/promises'
import { observeEngine } from '../../tests/e2e/engine-probe.ts'
const dest=process.argv[2]
if(!dest) throw Error('Pass a directory for the JSON samples')
const server=await preview({base:'/game/',preview:{host:'127.0.0.1',port:4198,strictPort:true}})
let browser
try {
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  await mkdir(dest,{recursive:true})
  for(const scenario of ['walk','drive','touch']){
    const mobile=scenario==='touch'
    const page=await browser.newPage({viewport:{width:640,height:384},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
    await observeEngine(page)
    await page.goto('http://127.0.0.1:4198/game/?quality=mobile'+(scenario==='walk'?'':'&mode=vehicle-trial'))
    await page.locator('#enter-world').click({timeout:120000})
    await page.waitForFunction(()=>window.audioProbe.read().engineLoops===4)
    const cdp=await page.context().newCDPSession(page)
    const counts=async()=>{
      await cdp.send('HeapProfiler.collectGarbage')
      return {...await cdp.send('Memory.getDOMCounters'),heapBytes:(await cdp.send('Runtime.getHeapUsage')).usedSize,
        ...await page.evaluate(()=>({domElements:document.querySelectorAll('*').length,canvases:document.querySelectorAll('canvas').length,audioNodes:window.audioProbe.read().connectedNodes,world:document.querySelector('#viewport').dataset.renderResources}))}
    }
    const before=await counts()
    for(let i=0;i<3;i++){
      await page.keyboard.press('m')
      await page.locator('#map-close').click()
      await page.keyboard.press('Escape')
      await page.locator('#open-settings').click()
      await page.getByRole('button',{name:'닫기',exact:true}).click()
      await page.locator('#enter-world').click()
    }
    const after=await counts()
    if(scenario==='drive') await page.keyboard.press('c')
    if(mobile){
      const b=await page.locator('#drive-throttle').boundingBox()
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]})
    }else await page.keyboard.down('w')
    const sample=await page.evaluate(async()=>{
      const canvas=document.querySelector('#viewport'),mini=document.querySelector('#minimap')
      const frame=[],pos=[],audio=[],start=performance.now()
      let writes=0,updates=0,mapPaints=0,previous=start
      const obs=new MutationObserver(list=>{writes+=list.length;if(list.some(m=>m.target===canvas))updates++})
      obs.observe(document.querySelector('#game'),{subtree:true,attributes:true,childList:true,characterData:true})
      const original=CanvasRenderingContext2D.prototype.fillRect
      CanvasRenderingContext2D.prototype.fillRect=function(...args){if(this.canvas===mini && args[0]===0 && args[1]===0) mapPaints++;return original.apply(this,args)}
      await new Promise(resolve=>{
        const next=t=>{
          frame.push(t-previous);previous=t;pos.push(canvas.dataset.position);audio.push(window.audioProbe.read().connectedNodes)
          if(frame.length>=35) resolve();else requestAnimationFrame(next)
        };requestAnimationFrame(next)
      })
      obs.disconnect();CanvasRenderingContext2D.prototype.fillRect=original
      frame.shift()
      const sorted=[...frame].sort((a,b)=>a-b),mean=frame.reduce((a,b)=>a+b)/frame.length
      const seconds=(performance.now()-start)/1000
      return {fps:1000/mean,meanMs:mean,p95:sorted[Math.ceil(.95*sorted.length)-1],p99:sorted.at(-1),writesPerSec:writes/seconds,hudUpdateBatchesPerSec:updates/seconds,minimapPaintsPerSec:mapPaints/seconds,frameMs:frame,positions:pos,audioNodeRange:[Math.min(...audio),Math.max(...audio)]}
    })
    if(mobile) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else await page.keyboard.up('w')
    await writeFile(dest+'/'+scenario+'.json',JSON.stringify({scenario,browser:browser.version(),viewport:[640,384],renderer:'ANGLE / SwiftShader',beforeMenus:before,afterThreeMenuCycles:after,...sample},null,2)+'\n')
    await page.close()
  }
} finally {await browser?.close();await new Promise(resolve=>server.httpServer.close(resolve))}
