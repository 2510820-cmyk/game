// Capture the same parked-car pose on the actual game path, then drive using the keyboard or touch.
import { chromium } from 'playwright'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [address, tier, backend, directory] = process.argv.slice(2)
const url = new URL(address)
url.search = new URLSearchParams({quality:tier,backend,mode:'vehicle-trial'})
const mobile = tier === 'mobile'
await mkdir(directory,{recursive:true})
const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args:['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--enable-unsafe-webgpu',...(backend==='webgpu'?['--use-webgpu-adapter=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']:[])]})
const report = {url:url.href, chromium:browser.version(), errors:[], captures:[]}
try {
  const page = await browser.newPage({viewport:{width:800,height:464},isMobile:mobile,hasTouch:mobile,
    proxy:url.protocol==='https:' && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY}:undefined})
  if (process.env.LIGHTING_SITE_TOKEN) {
    assert.equal(url.origin,process.env.LIGHTING_SITE_ORIGIN)
    await page.route(u=>u.origin===url.origin,async route=>{
      const response=await route.fetch({headers:{...route.request().headers(),'OAI-Sites-Authorization':'Bearer '+process.env.LIGHTING_SITE_TOKEN},maxRedirects:0,timeout:120000})
      try {await route.fulfill({response})} finally {await response.dispose()}
    })
  }
  page.on('pageerror',e=>{report.errors.push(e.message); console.error(e.message)})
  page.on('console',m=>{if (/validation error|error while parsing|error compiling|shader error|uncaptured error|invalid shader module/i.test(m.text()) || m.type()==='error') {
    if(report.errors.length<15){report.errors.push(m.text().slice(0,1200)); console.error(m.text().slice(0,180))}
  }})
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
  report.adapter=await page.evaluate(async()=>{
    const a=await navigator.gpu?.requestAdapter()
    return a ? [a.info?.vendor,a.info?.architecture,a.info?.description,a.info?.isFallbackAdapter] : null
  })
  const canvas=page.locator('#viewport')
  await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.ready==='true' ||
    document.querySelector('#status')?.dataset.state==='error', null,{timeout:180000})
  assert.equal(await canvas.getAttribute('data-ready'),'true',await page.locator('#status').innerText())
  report.actual=await canvas.getAttribute('data-backend')
  if (backend!=='baseline') assert.equal(report.actual, backend==='webgpu'?'WebGPU':'WebGL 2')
  await page.locator('#enter-world').click()
  await page.keyboard.press('Escape')
  const position=await canvas.getAttribute('data-car-position')
  const appearance={style:'.vignette,#location,#menu,#hud,#map-shortcut,#touch,#drive-controls,#interact-hint,#hud-pause,.bearing,#dashboard,#minimap-button {visibility:hidden!important}',timeout:95000}
  for(const period of backend==='baseline'?['day']:['day','morning','sunset','night']){
    if(backend!=='baseline'){
      await page.locator('#open-settings').click()
      await page.locator('#period').selectOption(period)
      await page.locator('#wet').setChecked(period==='night'||period==='sunset')
      await page.locator('#settings-close').click()
      await page.waitForFunction(p=>document.querySelector('#viewport').dataset.period===p,period)
    }
    assert.equal(await canvas.getAttribute('data-car-position'),position)
    await canvas.screenshot({...appearance,path:directory+'/'+period+'.jpg',quality:91})
    report.captures.push({period,position,camera:await canvas.getAttribute('data-camera')})
  }
  if(backend!=='baseline'){
    await page.locator('#enter-world').click()
    if(mobile){
      const box=await page.locator('#drive-throttle').boundingBox()
      const cdp=await page.context().newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]})
      await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.carSpeed)>1,null,{timeout:90000})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }else{
      await page.keyboard.down('w')
      await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.carSpeed)>1,null,{timeout:90000})
      await page.keyboard.up('w')
    }
    report.driving=await canvas.evaluate(el=>({speed:el.dataset.carSpeed,position:el.dataset.carPosition,mirrors:el.dataset.sideMirrors,wheels:el.dataset.carWheels,physics:el.dataset.physics}))
    await page.screenshot({path:directory+'/drive.jpg',quality:90})
    for(const mode of ['orbit','cabin']) {
      if(mobile) await page.locator('#drive-camera').tap()
      else await page.keyboard.press('c')
      await page.waitForFunction(v=>document.querySelector('#viewport').dataset.carView===v, mode)
    }
    await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.mirrorPasses)>0,
      null,{timeout:90000})
    report.mirrorPasses=Number(await canvas.getAttribute('data-mirror-passes'))
    await page.screenshot({path:directory+'/cabin.jpg',quality:92,timeout:95000})
  }
  assert.deepEqual(report.errors,[])
} finally {
  await writeFile(directory+'/report.json',JSON.stringify(report,null,2)+'\n')
  await browser.close()
}
