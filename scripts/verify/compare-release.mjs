import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'

// Compare one reproducible view over identical cold, sequential browser sessions.
const [out, ...urls] = process.argv.slice(2)
if (!out || urls.length !== 2) throw Error('Pass an output JSON path and the two local game origins')
const results = []
for (const address of urls) {
  const url = new URL(address)
  url.search = '?mode=vehicle-trial&quality=mobile'
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try {
    const page = await browser.newPage({viewport:{width:640,height:384},deviceScaleFactor:1})
    await page.goto(url.href)
    await page.waitForSelector('#viewport[data-ready="true"]',{timeout:120000})
    const readyMs = await page.evaluate(()=>performance.now())
    await page.locator('#enter-world').click()
    await page.waitForSelector('#viewport[data-car-view="chase"]')
    const sample = await page.evaluate(async () => {
      const canvas = document.querySelector('#viewport')
      const gl = canvas.getContext('webgl2')
      const renderer = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
      const stamps = []
      await new Promise(resolve => {
        function record(t) {
          stamps.push(t)
          if (stamps.length < 57) requestAnimationFrame(record)
          else resolve()
        }
        requestAnimationFrame(record)
      })
      // Discard eight warm-up frames, then measure 48 consecutive presentation intervals.
      const frameMs = stamps.slice(9).map((t,i) => +(t-stamps[i+8]).toFixed(2))
      const ordered = [...frameMs].sort((a,b)=>a-b)
      const meanMs = frameMs.reduce((a,b)=>a+b,0)/frameMs.length
      return {renderer,framebuffer:[canvas.width,canvas.height],frameMs,meanMs,fps:1000/meanMs,
        p95:ordered[Math.ceil(.95*ordered.length)-1],p99:ordered[Math.ceil(.99*ordered.length)-1],
        render:canvas.dataset.renderResources,chunks:canvas.dataset.chunks,bodies:canvas.dataset.carBodies,
        position:canvas.dataset.carPosition,view:canvas.dataset.carView}
    })
    const cdp = await page.context().newCDPSession(page)
    const dom = await cdp.send('Memory.getDOMCounters')
    const {usedSize} = await cdp.send('Runtime.getHeapUsage')
    results.push({browser:browser.version(),readyMs,dom,heapUsed:usedSize,...sample})
    await writeFile(out,JSON.stringify(results,null,2)+'\n')
  } finally { await browser.close() }
}
