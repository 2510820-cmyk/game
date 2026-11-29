// Build a temporary instrumented production bundle. No profiling hook ships with the game.
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { chromium } from '@playwright/test'
import { build, preview } from 'vite'

const root = resolve(process.argv[2] || '.')
const output = resolve(process.argv[3] || 'test-results/profile')
const dist = await mkdtemp(join(tmpdir(), 'gangnam-profile-'))
let server, browser
try {
  await build({ root, base: '/game/', logLevel: 'warn', build: { outDir: dist }, plugins: [{
    name: 'profile-game', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/src/core/Game.ts')) return
      const marker = 'const scene = this.scene;'
      if (!code.includes(marker)) throw Error('Profile scene hook missing')
      return code.replace(marker, marker + ' window.profileScene = scene;')
    },
  }] })
  server = await preview({ root, base: '/game/', build: { outDir: dist }, preview: { port: 4199, strictPort: true } })
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 1 })
  await page.goto('http://localhost:4199/game/?quality=balanced')
  await page.locator('#enter-world').click({ timeout: 120000 })
  const report = await page.evaluate(async () => {
    const scene = window.profileScene, engine = scene.getEngine()
    const calls = engine._drawCalls
    const intervals = [], draws = [], meshes = [], triangles = []
    let previous
    await new Promise(resolve => {
      const reset = scene.onBeforeAnimationsObservable.add(() => calls.fetchNewFrame())
      const observer = scene.onAfterRenderObservable.add(() => {
        const now = performance.now()
        if (previous !== undefined) {
          intervals.push(now - previous)
          draws.push(calls.current)
          meshes.push(scene.getActiveMeshes().length)
          triangles.push(scene.getActiveIndices() / 3)
        }
        previous = now
        if (intervals.length === 20) {
          scene.onAfterRenderObservable.remove(observer)
          scene.onBeforeAnimationsObservable.remove(reset)
          resolve()
        }
      })
    })
    const mean = arr => arr.reduce((a,b) => a+b,0)/arr.length
    return { renderer:engine.getGlInfo().renderer, viewport:[innerWidth,innerHeight],
      buffer:[engine.getRenderWidth(),engine.getRenderHeight()], pose:scene.activeCamera.position.asArray(),
      averageFps:1000/mean(intervals), meanFrameMs:mean(intervals), p95Ms:[...intervals].sort((a,b)=>a-b)[18],
      drawCalls:mean(draws), activeMeshes:mean(meshes), triangles:mean(triangles), samplesMs:intervals,
      chunks:Number(document.querySelector('#viewport').dataset.chunks), residentTextures:engine.getLoadedTexturesCache().length }
  })
  const cdp = await page.context().newCDPSession(page)
  report.jsHeapBytes = (await cdp.send('Runtime.getHeapUsage')).usedSize
  report.browser = browser.version()
  await mkdir(output, {recursive:true})
  await writeFile(join(output,'profile.json'), JSON.stringify(report,null,2)+'\n')
  await page.screenshot({path:join(output,'spawn.jpg'),quality:88})
  console.log(JSON.stringify(report))
} finally {
  await browser?.close()
  if (server) await new Promise(resolve => server.httpServer.close(resolve))
  await rm(dist,{recursive:true,force:true})
}
