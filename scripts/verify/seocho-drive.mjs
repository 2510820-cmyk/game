// Counts submissions including shadow/offscreen passes, on the same stationary car pose.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [address,out,quality='mobile',backend='webgl2']=process.argv.slice(2)
await mkdir(out,{recursive:true})
const gpu=backend==='webgpu'
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||'/usr/bin/chromium',
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-unsafe-webgpu',
 ...(gpu?['--use-webgpu-adapter=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']:[])]})
const report={quality,backend,browser:browser.version(),software:true,errors:[]}
try {
 const mobile=quality==='mobile'
 const page=await browser.newPage({viewport:{width:900,height:504},hasTouch:mobile,isMobile:mobile})
 page.setDefaultTimeout(150000)
 page.on('pageerror',error=>report.errors.push(error.message))
 await page.addInitScript(()=>{
   let calls=0,triangles=0,shadowCalls=0,inShadow=false
   document.addEventListener('shadowbegin',()=>{inShadow=true},true)
   document.addEventListener('shadowend',()=>{inShadow=false},true)
   for(const name of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']){
     const p=WebGL2RenderingContext.prototype,draw=p[name]
     p[name]=function(mode,...args){
       calls++; if(inShadow)shadowCalls++
       const count=name.startsWith('drawElements')?args[0]:args[1]
       if(mode===4)triangles+=count/3*(name.endsWith('Instanced')?args.at(-1):1)
       return draw.call(this,mode,...args)
     }
   }
   window.measureDrive=()=>new Promise(resolve=>{
     const samples=[]
     let previous=performance.now()
     calls=0;triangles=0;shadowCalls=0
     function frame(now){
       const ms=now-previous;previous=now
       if(calls>0||!window.WebGL2RenderingContext||location.search.includes('backend=webgpu'))samples.push({ms,calls,triangles,...(location.search.includes("backend=webgpu")?{}:{shadowCalls})})
       calls=0;triangles=0;shadowCalls=0
       if(samples.length<48)requestAnimationFrame(frame)
       else resolve(samples.slice(6))
     }
     requestAnimationFrame(frame)
   })
 })
 const url=new URL(address)
 for (const [key,value] of Object.entries({mode:'vehicle-trial',quality,backend,profile:'1'}))url.searchParams.set(key,value)
 report.url=url.href
 page.on('console',message=>{
   if (/error while parsing|error compiling|GPUValidationError|invalid shader module/i.test(message.text()) && report.errors.length<12)
     report.errors.push(message.text().slice(0,500))
 })
 await page.goto(url.href,{waitUntil:'domcontentloaded'})
 const canvas=page.locator('#viewport')
 await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.ready==='true',null,{timeout:180000})
 await page.locator('#enter-world').click()
 report.actual=await canvas.getAttribute('data-backend')
 assert.equal(report.actual,gpu?'WebGPU':'WebGL 2')
 report.size=await canvas.evaluate(el=>[el.width,el.height])
 report.pose=await canvas.getAttribute('data-car-position')
 await canvas.screenshot({path:out+'/parked.jpg',quality:91,timeout:120000})
 report.stationary=await page.evaluate(()=>window.measureDrive())
 await page.keyboard.down('w')
 await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.carSpeed)>3)
 report.moving=await page.evaluate(()=>window.measureDrive())
 await page.keyboard.up('w')
 await canvas.screenshot({path:out+'/approach.jpg',quality:91,timeout:120000})
 report.end=await canvas.evaluate(el=>({...el.dataset}))
 assert.deepEqual(report.errors,[])
} finally {
 await writeFile(out+'/profile.json',JSON.stringify(report,null,2)+'\n')
 await browser.close()
}
