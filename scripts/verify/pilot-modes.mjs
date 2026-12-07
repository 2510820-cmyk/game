import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [address,out,quality='mobile-high',countArg='32']=process.argv.slice(2)
const count=Number(countArg), mobile=quality.startsWith('mobile') || process.env.PILOT_TOUCH==='1', gpu=quality==='ultra'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--enable-unsafe-webgpu',...(process.env.PILOT_PROXY_SPKI ? [`--ignore-certificate-errors-spki-list=${process.env.PILOT_PROXY_SPKI}`] : []),...(gpu?['--use-webgpu-adapter=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']:[])]})
const result={quality,browser:browser.version(),software:true,stages:{},photos:{},errors:[],failedAssets:[]}
const url=new URL(address)
const page=await browser.newPage({viewport:{width:900,height:504},hasTouch:mobile,isMobile:mobile,proxy:url.protocol==='https:' && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY}:undefined})
page.setDefaultTimeout(180000)
if (process.env.PILOT_SITE_TOKEN) {
 assert.equal(url.protocol, 'https:')
 assert.equal(url.origin, process.env.PILOT_SITE_ORIGIN)
 await page.route(u=>u.origin===url.origin, async route=>{
  const response=await route.fetch({headers:{...route.request().headers(),'OAI-Sites-Authorization':'Bearer '+process.env.PILOT_SITE_TOKEN},maxRedirects:0,timeout:120000})
  try { await route.fulfill({response}) } finally { await response.dispose() }
 })
}
const gameResource = value => {
 const resource = new URL(value)
 return resource.origin === url.origin && /\/(?:assets|world|audio)\//.test(resource.pathname)
}
page.on('response', response => {
 if (gameResource(response.url()) && response.status() >= 400) {
  result.failedAssets.push({path:new URL(response.url()).pathname,status:response.status()})
 }
})
page.on('pageerror',e=>result.errors.push(e.message))
page.on('console',m=>{if(/error compiling|error while parsing|invalid shader module|GPUValidationError/i.test(m.text())&&result.errors.length<10)result.errors.push(m.text().slice(0,280))})
const canvas=page.locator('#viewport')
await page.addInitScript(()=>{
 // Record the actual ready transition on the page clock, independent of Playwright polling.
 const readyObserver=new MutationObserver(records=>{
  if(records.some(r=>r.target.id==='viewport' && r.target.dataset.ready==='true')){
   window.pilotReadyMs=performance.now()
   readyObserver.disconnect()
  }
 })
 readyObserver.observe(document,{subtree:true,attributes:true,attributeFilter:['data-ready']})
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
async function verifyDrone(label) {
 const pose = () => canvas.evaluate(c=>c.surveyPose())
 const state = () => canvas.evaluate(c=>[c.dataset.playerState,c.dataset.carView,c.dataset.position,c.dataset.carPosition])
 const before = await pose(), entering = await state()
 const toggle = async () => {if(mobile)await page.locator('#drone-toggle').tap();else await page.keyboard.press('g')}
 await toggle()
 assert.equal(await page.locator('#game').getAttribute('data-drone'),'true')
 if(process.env.PILOT_CHECK_HUD) assert.match(await page.locator('#mode').innerText(),/드론/)
 // HUD telemetry is sampled every 120 ms of simulation. Sample the frozen
 // subject after publication, so the final pre-entry suspension step is included.
 await page.evaluate(()=>window.pilotSample(3))
 const subject=await state()
 assert.deepEqual(subject.slice(0,2),entering.slice(0,2))
 if(mobile){
  const cdp=await page.context().newCDPSession(page)
  const controls=['.dpad [data-key=KeyW]','#touch-altitude [data-key=Space]']
  const points=await Promise.all(controls.map((selector,id)=>page.locator(selector).evaluate((el,id)=>{
   const box=el.getBoundingClientRect()
   return {x:box.x+box.width/2,y:box.y+box.height/2,id:id+1}
  },id)))
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points})
  await page.evaluate(()=>window.pilotSample(5))
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await cdp.detach()
 } else {
  for(const key of ['e','w','a'])await page.keyboard.down(key)
  await page.evaluate(()=>window.pilotSample(5))
  for(const key of ['e','w','a'])await page.keyboard.up(key)
 }
 const moved=await pose()
 assert.ok(moved.eye[1]>before.eye[1]+.3 && Math.hypot(moved.eye[0]-before.eye[0],moved.eye[2]-before.eye[2])>.3)
 if(mobile){
  const cdp=await page.context().newCDPSession(page)
  const send=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id:id+1}))})
  await send('touchStart',[[410,225]])
  await send('touchMove',[[490,240]])
  await send('touchEnd',[])
  await page.evaluate(()=>window.pilotSample(3))
  await send('touchStart',[[385,230],[465,230]])
  await send('touchMove',[[325,230],[525,230]])
  await send('touchEnd',[])
  await cdp.detach()
 }else {
  await page.mouse.move(410,225);await page.mouse.down();await page.mouse.move(490,240);await page.mouse.up()
  await page.mouse.wheel(0,-180)
 }
 await page.evaluate(()=>window.pilotSample(4))
 const zoomed=await pose()
 assert.ok(Math.abs(Math.sin(zoomed.yaw-moved.yaw))>.03,'drone look rotation')
 assert.ok(zoomed.fov < moved.fov-.03,'drone optical zoom')
 await page.locator('#drone-downview').click()
 await page.evaluate(()=>window.pilotSample(5))
 const overview=await pose()
 if(label==='walk') await sample('drone-overhead')
 assert.ok(overview.eye[1]>=250 && overview.pitch>1.5,'whole-district overhead')
 await canvas.screenshot({path:out+'/drone-'+label+'.jpg',quality:90})
 assert.deepEqual(await state(),subject,'camera flight must preserve subject and driving view')
 await toggle()
 assert.equal(await page.locator('#game').getAttribute('data-drone'),'false')
 const restored=await pose()
 assert.ok(Math.hypot(...restored.eye.map((v,i)=>v-before.eye[i]))<.35,'original viewpoint restored')
 result.stages['drone-'+label]={before,moved,zoomed,overview,restored,subject}
}
async function load(drive) {
 url.searchParams.set('backend',gpu?'webgpu':'webgl2');url.searchParams.set('quality',quality);url.searchParams.set('profile','1')
 if(drive){url.searchParams.set('mode','vehicle-trial');url.searchParams.set('route','seocho')}
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.ready==='true'||document.querySelector('#status')?.dataset.state==='error');assert.equal(await canvas.getAttribute('data-ready'),'true',await page.locator('#status').textContent())
 await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.avatarReady==='true' && Number(document.querySelector('#viewport')?.dataset.models)>0)
 assert.equal(await canvas.getAttribute('data-asset-failures'),'0','placed district models')
 result.loads ??= []
 result.loads.push(await page.evaluate(()=>({navigationToReadyMs:window.pilotReadyMs,
   loadedBytes:performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.transferSize,0)})))
 result.backend=await canvas.getAttribute('data-backend');result.resolution=await canvas.evaluate(c=>[c.width,c.height]);assert.equal(result.backend,gpu?'WebGPU':'WebGL 2')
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
async function endurance(seconds) {
 await load(true)
 await page.locator('#enter-world').click()
 const started = Date.now()
 const samples = []
 const read = async () => canvas.evaluate(c=>({
  view:c.dataset.carView, position:c.dataset.carPosition, speed:Number(c.dataset.carSpeed),
  resources:c.dataset.renderResources, bodies:c.dataset.carBodies, chunks:c.dataset.chunks,
  heap:c.pilotFrame?.heap, failures:c.dataset.assetFailures,
  dom:document.querySelectorAll('*').length, canvas:document.querySelectorAll('canvas').length,
 }))
 let peakSpeed=0
 while(Date.now()-started < seconds*1000) {
  const before=await read()
  const cycle=samples.length
  const key=cycle%2===0?'w':'s'
  await page.keyboard.down(key)
  try {await page.evaluate(()=>window.pilotSample(12))} finally {await page.keyboard.up(key)}
  const moving=await read()
  peakSpeed=Math.max(peakSpeed,Math.abs(moving.speed))
  await page.keyboard.press('c')
  await page.evaluate(()=>window.pilotSample(4))
  const after=await read()
  assert.notEqual(before.view,after.view)
  assert.equal(after.failures,'0')
  samples.push({seconds:(Date.now()-started)/1000,before,moving,after})
  result.endurance={seconds:(Date.now()-started)/1000,peakSpeed,samples}
  await writeFile(out+'/report.json',JSON.stringify(result)+'\n')
 }
 assert.ok(peakSpeed>1)
 assert.deepEqual(result.failedAssets,[])
 assert.deepEqual(result.errors,[])
}
try{
 if(process.argv[6]==='sessions'){
  const runs=[]
  for(let i=0;i<7;i++){
   if(i>=5)url.searchParams.set('seed','42019')
   await load(false)
   await page.waitForFunction(()=>document.querySelector('#viewport')?.citySurvey?.().pedestrians.length>=10)
   const starting=await canvas.evaluate(c=>c.citySurvey())
   await page.locator('#enter-world').click()
   await page.evaluate(()=>window.pilotSample(3))
   const advanced=await canvas.evaluate(c=>c.citySurvey())
   runs.push({starting,advanced})
   await writeFile(out+'/sessions.json',JSON.stringify(runs,null,2)+'\n')
  }
  const layout=run=>JSON.stringify([run.starting.traffic,run.starting.pedestrians].map(points=>points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])))
  assert.equal(new Set(runs.slice(0,5).map(run=>run.starting.seed)).size,5)
  assert.equal(new Set(runs.slice(0,5).map(layout)).size,5)
  assert.equal(layout(runs[5]),layout(runs[6]))
  assert.deepEqual(result.errors,[])
  assert.deepEqual(result.failedAssets,[])
 } else if(process.argv[6]==='portico'){
  await load(false)
  // Face the 44.8 m northern podium frontage of OSM relation 8311185.
  const views={front:[-90,2.1,-80,-.10,2.79,1.04],oblique:[-101,1.75,-90,-.075,2.12,1.04]}
  for(const [name,pose] of Object.entries(views)){
   await canvas.evaluate((c,p)=>c.photoPose(p),pose)
   await page.evaluate(()=>window.pilotSample(2))
   result.photos[name]=pose
   await canvas.screenshot({path:out+'/'+name+'.jpg',quality:93,style:'#game > :not(canvas) {visibility:hidden !important}'})
  }
  assert.deepEqual(result.errors,[])
  assert.deepEqual(result.failedAssets,[])
 } else if(process.argv[6]==='movement'){
  await load(false)
  await page.locator('#enter-world').click()
  await sample('idle')
  await sample('walk',['w'])
  await sample('run',['w','Shift'])
  await sample('rotate')
  await verifyDrone('walk')
  assert.deepEqual(result.errors,[])
  assert.deepEqual(result.failedAssets,[])
 } else if(process.argv[6]==='tier'){
  await load(false)
  const pose=[-80,1.7,-53,-.045,1.03,1.02]
  await canvas.evaluate((c,p)=>c.photoPose(p),pose)
  await page.evaluate(()=>window.pilotSample(2))
  result.photos.eye=pose
  await canvas.screenshot({path:out+'/eye.jpg',quality:91,style:'#game > :not(canvas) {visibility:hidden !important}'})
  // The menu pauses the simulation. Time active driving separately below.
  await load(true)
  const survey=()=>canvas.evaluate(c=>c.citySurvey())
  result.population={parked:await survey()}
  await page.locator('#enter-world').click()
  await page.evaluate(()=>window.pilotSample(2))
  await sample('drive',['w'])
  result.population.driving=await survey()
  await canvas.screenshot({path:out+'/drive.jpg',quality:91})
  assert.ok(result.stages.drive.frames.some(f=>Number.isFinite(f.ms) && f.ms>0))
  assert.ok(Number(result.stages.drive.state.carSpeed)>.1,'car accelerated during the measured route')
  assert.deepEqual(result.failedAssets,[])
  assert.deepEqual(result.errors,[])
 } else if(process.argv[6]==='endurance') {
  await endurance(600)
 } else {
 await load(false)
 const poses={junction:[-46,99,-63,.93,.61,.92],eye:[-80,1.7,-53,-.045,1.03,1.02],lanes:[-100,3.1,-45.8,.035,1.201,.85],city:[-108,165,-115,.82,.72,1.05],overhead:[0,265,0,1.561,0,1.05],above40:[0,40,0,1.561,0,1.05],above120:[0,120,0,1.561,0,1.05],overheadDrift:[.5,265,.5,1.561,0,1.05],retail:[-78,1.7,-51,0,2.65,1.02]}
 if(gpu) Object.assign(poses, {
  araEntrance:[-77.54,2,21.73,-.18,-1.934,1.02],
  stationShops:[46.1,2,35.29,-.18,-.219,1.02],
 })
 for(const [name,pose] of Object.entries(poses)){
  if(process.env.PILOT_PHOTOS_ONLY && !['eye','lanes','overhead','retail','junction','araEntrance','stationShops'].includes(name))continue
  await canvas.evaluate((c,p)=>c.photoPose(p),pose)
  await page.evaluate(()=>window.pilotSample(2))
  await canvas.screenshot({path:out+'/'+name+'.jpg',quality:91,style:'#game > :not(canvas) {visibility:hidden !important}'})
  result.photos[name]=pose
 }
 await canvas.evaluate(c=>c.photoPose())
 if (process.env.PILOT_PHOTOS_ONLY) {
  assert.deepEqual(result.failedAssets,[])
  assert.deepEqual(result.errors,[])
 } else {
 await page.locator('#enter-world').click()
 if(!gpu){await sample('idle');await sample('walk',['w']);await sample('run',['w','Shift']);await sample('rotate')
 await verifyDrone('walk');await page.keyboard.press('c');await page.keyboard.press('c');await sample('fly',['Space','w'])}
 await load(true);await page.locator('#enter-world').click()
 await canvas.screenshot({path:out+'/drive.jpg',quality:91})
 await verifyDrone('drive')
 if(!gpu){
  await sample('drive',['w'])
  const change=page.locator('#drive-camera')
  await change.tap();await change.tap()
  await page.waitForFunction(()=>document.querySelector('#viewport').dataset.carView==='cabin')
  const pedal=await page.locator('#drive-throttle').boundingBox()
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pedal.x+pedal.width/2,y:pedal.y+pedal.height/2,id:1}]})
  try {
   await page.waitForFunction(()=>document.querySelector('#viewport').dataset.touchDrive?.split(',')[1]==='1')
   await sample('touch-cabin')
   assert.ok(Number(result.stages['touch-cabin'].state.carSpeed)>.1)
   await canvas.screenshot({path:out+'/cabin.jpg',quality:91})
   if(process.env.PILOT_CHECK_HUD) {
    // Activate the same stored option as the interface panel.
    await page.locator('#debug').evaluate(el=>{el.checked=true;el.dispatchEvent(new Event('input',{bubbles:true}))})
    await page.waitForFunction(()=>document.querySelector('#perf-readings')?.textContent.includes('1% Low'))
    result.hud=await page.locator('#performance-info').innerText()
    const reading=await canvas.evaluate(c=>({text:document.querySelector('#perf-readings').textContent,frame:c.pilotFrame,width:c.width,height:c.height}))
    assert.ok(reading.text.includes(reading.width+'×'+reading.height))
    const draws=Number(/Draw (\d+)/.exec(reading.text)?.[1])
    assert.ok(draws>0 && reading.frame.drawCalls>0)
    result.hudReading=reading
    assert.match(result.hud,/CPU/);assert.match(result.hud,/활성 삼각형/)
    await page.screenshot({path:out+'/tablet-hud.jpg',quality:91})
   }
  } finally {await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach()}
  if (process.env.PILOT_CHECK_HUD) {
   // A camera change clears the game's rolling window. Compare the resulting
   // full window to independent animation-frame timestamps and raw GL draws.
   await page.locator('#drive-camera').tap()
   const frames=await page.evaluate(()=>window.pilotSample(105))
   const hud=await page.locator('#perf-readings').innerText()
   const match=/평균 ([\d.]+) · 1% Low ([\d.]+)/.exec(hud)
   assert.ok(match,'the tail statistic must populate after 100 rendered frames')
   const ms=frames.map(f=>f.ms).sort((a,b)=>b-a)
   const fps=arr=>arr.length*1000/arr.reduce((a,b)=>a+b,0)
   const mean=fps(ms), low=fps(ms.slice(0,Math.ceil(ms.length*.01)))
   const exact=frames.filter(f=>f.calls===f.drawCalls).length
   result.hudAudit={hud,independentAverage:mean,independentLow:low,exactDrawFrames:exact,frames}
   assert.ok(Math.abs(Number(match[1])-mean)<Math.max(.15,mean*.1),'independent average FPS agrees with the HUD')
   assert.ok(exact>=frames.length*.95,'HUD draw instrumentation agrees with WebGL submissions')
  }
 }
 assert.deepEqual(result.failedAssets,[])
 assert.deepEqual(result.errors,[])
 }
}}finally{await writeFile(out+'/report.json',JSON.stringify(result)+'\n');await browser.close()}
