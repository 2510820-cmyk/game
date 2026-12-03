import { expect, test } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

/** Production-only audit. Release credentials stay on the single authorized origin. */
const release = process.env.PHASE247_URL
const allowed = 'https://seoul-gangnam-24.glazeddeck64.chatgpt.site'
type Traffic = { files: Map<string, number>; errors: string[]; cancellations: string[] }
const reports = new WeakMap<object, Traffic>()

if (release) {
  const origin = new URL(release).origin
  test.beforeEach(async ({page}) => {
    const credential = process.env.PHASE247_SITE_TOKEN
    if (credential) {
      if (origin !== allowed) throw Error('Unexpected release origin')
      await page.route(url => url.origin === origin, async route => {
        const request = route.request()
        try {
          // Do not forward the private header across redirects.
          const response = await route.fetch({headers: {...request.headers(),
            'OAI-Sites-Authorization': 'Bearer ' + credential}, maxRedirects: 0, timeout: 90000})
          await route.fulfill({response})
          await response.dispose()
        } catch {
          await route.abort().catch(() => {})
        }
      })
    }
    const report: Traffic = {files:new Map(), errors:[], cancellations:[]}
    reports.set(page,report)
    page.on('response',r => {
      const u = new URL(r.url())
      if (u.origin !== origin) return
      report.files.set(u.pathname, r.status())
      if (r.status() >= 400) report.errors.push(r.status() + ' ' + u.pathname)
    })
    page.on('console',m => { if (m.type() === 'error') report.errors.push(m.text().slice(0,300)) })
    page.on('pageerror',e => report.errors.push(e.message))
    page.on('requestfailed',r => {
      const u = new URL(r.url())
      if (u.origin !== origin) return
      const reason = r.failure()?.errorText
      if (reason === 'net::ERR_ABORTED') report.cancellations.push(u.pathname)
      else report.errors.push(reason + ' ' + u.pathname)
    })
  })
  test.afterEach(async ({page},info) => {
    const report = reports.get(page)
    if (!report) return
    await writeFile(info.outputPath('release-network.json'),JSON.stringify({origin,
      files:Object.fromEntries(report.files), errors:report.errors,cancellations:report.cancellations},null,2))
    if (info.status !== 'passed') return
    expect(report.errors).toEqual([])
    for (const pattern of [/\.js$/, /\.css$/, /\.wasm$/, /\.glb$/, /\/textures\//,
      /\/world\/metadata\//, /\/world\/chunks\//, /\/audio\/sedan\//, /\/audio\/effects\//,
      /\/audio\/city\//, /\/audio\/steps\//]) {
      expect([...report.files].some(([p,s]) => pattern.test(p) && s >= 200 && s < 300),
        String(pattern)).toBe(true)
    }
    const license = page.locator('a[href$="city-audio.txt"]')
    expect(await license.count()).toBe(1)
    const credit = await page.evaluate(async () => {
      const href = document.querySelector<HTMLAnchorElement>('a[href$="city-audio.txt"]')!.href
      const r = await fetch(href)
      return r.ok ? await r.text() : ''
    })
    expect(credit).toContain('ultradust')
    expect(credit).toContain('CC BY 4.0')
  })
}
