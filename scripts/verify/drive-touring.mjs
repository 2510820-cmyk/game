// Run against a Vite preview or the owner-private touring trial.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const [url, tier, output, model = 'touring', scenario = 'review'] = process.argv.slice(2)
const trial = new URL(url)
const mobile = tier === 'mobile'
const hosted = trial.origin === 'https://gangnam-touring-drive.glazeddeck64.chatgpt.site'
trial.searchParams.set('mode', 'vehicle-trial')
trial.searchParams.set('quality', tier)
await mkdir(output, {recursive: true})
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: mobile ? {width:844, height:390} : {width:1024, height:600},
    isMobile:mobile, hasTouch:mobile, deviceScaleFactor:1,
    proxy: hosted && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY} : undefined,
  })
  if (hosted && process.env.TOURING_SITE_TOKEN) {
    await page.route(u => u.origin === trial.origin, async route => {
      const response = await route.fetch({headers:{...route.request().headers(),
        'OAI-Sites-Authorization':'Bearer '+process.env.TOURING_SITE_TOKEN},maxRedirects:0,timeout:90000})
      try {await route.fulfill({response})} finally {await response.dispose()}
    })
  }
  const file = model === 'legacy' ? 'driving-sedan.glb' : 'touring-'+tier+'.glb'
  // Use the same supported viewing preferences in both builds.
  await page.addInitScript(() => localStorage.setItem('gangnam:presentation:v1',
    JSON.stringify({orbitDistance:4.8,viewAngle:.95,resolution:1.25})))
  const errors = [], models = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if(msg.type()==='error') console.error(msg.text().slice(0,300)) })
  page.on('response', r => {
    if (r.url().endsWith('/'+file)) models.push([new URL(r.url()).pathname,r.status()])
  })
  await page.goto(trial.href,{waitUntil:'domcontentloaded',timeout:120000})
  const canvas = page.locator('#viewport')
  await page.waitForFunction(() => document.querySelector('#viewport').dataset.ready === 'true' ||
    document.querySelector('#status').dataset.state === 'error',null,{timeout:150000})
  assert.equal(await canvas.getAttribute('data-ready'), 'true', await page.locator('#status').innerText())
  assert.deepEqual(models, [['/assets/models/'+file,200]])
  await page.locator('#enter-world').click()
  const state = () => canvas.evaluate(el => ({pos:el.dataset.carPosition,speed:Number(el.dataset.carSpeed),
    gear:el.dataset.carGear,view:el.dataset.carView,wheels:el.dataset.carWheels,state:el.dataset.playerState}))
  const start = await state()
  assert.equal(start.state,'Driving')
  const cdp = await page.context().newCDPSession(page)
  async function pedal(down) {
    if (!mobile) return down ? page.keyboard.down('w') : page.keyboard.up('w')
    const box = await page.locator('#drive-throttle').boundingBox()
    await cdp.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',
      touchPoints:down?[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]:[]})
  }
  async function switchView(view) {
    if(mobile) await page.locator('#drive-camera').tap()
    else await page.keyboard.press('c')
    await page.waitForFunction(v=>document.querySelector('#viewport').dataset.carView===v,view,{timeout:30000})
  }
  if (scenario === 'instruments') {
    await switchView('orbit')
    await switchView('cabin')
    await page.waitForFunction(() => document.querySelector('#viewport').dataset.carWheels === '4')
    const dialState = async () => ({...await state(), rpm:Number(await canvas.getAttribute('data-car-rpm'))})
    const idle = await dialState()
    await page.screenshot({path:output+'/gauges-idle.png',timeout:60000})
    await pedal(true)
    await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.carSpeed)>8,null,{timeout:95000})
    const accelerating = await dialState()
    await page.screenshot({path:output+'/gauges-accelerating.png',timeout:60000})
    await pedal(false)
    assert(accelerating.rpm > idle.rpm)
    assert.deepEqual(errors,[])
    await writeFile(output+'/gauge-run.json',JSON.stringify({url:trial.href,idle,accelerating},null,2)+'\n')
  } else {
    await pedal(true)
    await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.carSpeed)>2,null,{timeout:90000})
    const moving = await state()
    await pedal(false)
    assert.notEqual(moving.pos,start.pos)
    await page.screenshot({path:output+'/'+tier+'-drive.jpg',type:'jpeg',quality:90,timeout:60000})
    await switchView('orbit')
    if(!mobile) {
      await page.mouse.move(500,290)
      await page.mouse.down()
      await page.mouse.move(855,291,{steps:7})
      await page.mouse.up()
    }
    await page.screenshot({path:output+'/'+tier+'-orbit.jpg',type:'jpeg',quality:90,timeout:60000})
    await switchView('cabin')
    await page.screenshot({path:output+'/'+tier+'-cabin.jpg',type:'jpeg',quality:90,timeout:60000})
    assert.deepEqual(errors,[])
    await writeFile(output+'/'+tier+'.json', JSON.stringify({url:trial.href,backend:'Chromium ANGLE SwiftShader',
      input:mobile?'CDP touch pedal':'keyboard',models,start,moving,end:await state(),errors},null,2)+'\n')
  }
} finally { await browser.close() }
