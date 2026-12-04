import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [address,out,quality='mobile-high',countArg='32']=process.argv.slice(2)
const count=Number(countArg), mobile=quality.startsWith('mobile'), gpu=quality==='ultra'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--enable-unsafe-webgpu',...(gpu?['--use-webgpu-adapter=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']:[])]})
const result={quality,browser:browser.version(),software:true,stages:{},photos:{},errors:[]}
const url=new URL(address)
const page=await browser.newPage({viewport:{width:900,height:504},hasTouch:mobile,isMobile:mobile,proxy:url.protocol==='https:' && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY}:undefined})
page.setDefaultTimeout(180000)
page.on('pageerror',e=>result.errors.push(e.message))
page.on('console',m=>{if(/error compiling|error while parsing|invalid shader module|GPUValidationError/i.test(m.text())&&result.errors.length<10)result.errors.push(m.text().slice(0,280))})
const canvas=page.locator('#viewport')
await page.addInitScript(()=>{
 let calls=0,triangles=0,shadows=0,pass=false
 document.addEventListener('shadowbegin',()=>pass=true,true);document.addEventListener('shadowend',()=>pass=false,true)
 for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
  const proto=WebGL2RenderingContext.prototype, original=proto[method]
  proto[method]=function(mode,...args){calls++;if(pass)shadows++;if(mode===4)triangles+=(method.startsWith('drawElements')?args[0]:args[1])*(method.endsWith('Instanced')?args.at(-1):1)/3;return original.call(this,mode,...args)}
 }
 window.pilotSample=n=>new Promise(resolve=>{
  let prev=0;const samples=[]
  function tick(now){const el=document.querySelector('#viewport')
   if(prev)samples.push({ms:now-prev,...el.pilotFrame,...(el.dataset.backend==='WebGL 2'?{calls,triangles,shadows}:{})})
   calls=triangles=shadows=0;prev=now
   if(samples.length<n+3)requestAnimationFrame(tick);else resolve(samples.slice(3))}
  requestAnimationFrame(tick)
 })
})
async function load(drive) {
 url.searchParams.set('backend',gpu?'webgpu':'webgl2');url.searchParams.set('quality',quality);url.searchParams.set('profile','1')
 if(drive){url.searchParams.set('mode','vehicle-trial');url.searchParams.set('route','seocho')}
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.ready==='true'||document.querySelector('#status')?.dataset.state==='error');assert.equal(await canvas.getAttribute('data-ready'),'true',await page.locator('#status').textContent())
 result.backend=await canvas.getAttribute('data-backend');result.resolution=await canvas.evaluate(c=>[c.width,c.height])
}
async function sample(name,keys=[]) {
 for(const k of keys)await page.keyboard.down(k)
 const pending=page.evaluate(n=>window.pilotSample(n),count)
 if(name==='rotate'){await page.mouse.move(420,200);await page.mouse.down();await page.mouse.move(615,235,{steps:32});await page.mouse.up()}
 const frames=await pending
 for(const k of keys)await page.keyboard.up(k)
 const state=await canvas.evaluate(c=>({...c.dataset})); result.stages[name]={frames,state}
 await writeFile(out+'/report.json',JSON.stringify(result)+'\n')
}
try{
 await load(false)
 const poses={junction:[-46,99,-63,.93,.61,.92],eye:[-80,1.7,-53,-.045,1.03,1.02],lanes:[-100,3.1,-45.8,.035,1.201,.85],city:[-108,165,-115,.82,.72,1.05]}
 for(const [name,pose] of Object.entries(poses)){
  await canvas.evaluate((c,p)=>c.photoPose(p),pose)
  await page.evaluate(()=>window.pilotSample(2))
  await canvas.screenshot({path:out+'/'+name+'.jpg',quality:91,style:'#game > :not(canvas) {visibility:hidden !important}'})
  result.photos[name]=pose
 }
 await canvas.evaluate(c=>c.photoPose())
 await page.locator('#enter-world').click()
 if(!gpu){await sample('idle');await sample('walk',['w']);await sample('run',['w','Shift']);await sample('rotate')
 await page.keyboard.press('c');await page.keyboard.press('c');await sample('fly',['Space','w'])}
 await load(true);await page.locator('#enter-world').click()
 await canvas.screenshot({path:out+'/drive.jpg',quality:91})
 if(!gpu)await sample('drive',['w'])
 assert.deepEqual(result.errors,[])
}finally{await writeFile(out+'/report.json',JSON.stringify(result)+'\n');await browser.close()}
