import { expect, test } from '@playwright/test'

test('streams and renders the district and responds to navigation input', async ({ page }, testInfo) => {
  const runtimeErrors: string[] = []
  page.on('pageerror', error => runtimeErrors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && message.text().startsWith('BJS -')) runtimeErrors.push(message.text())
  })

  const response = await page.goto('./')
  expect(response?.ok()).toBe(true)
  await expect(page).toHaveTitle(/SEOUL.*GANGNAM/)

  const canvas = page.locator('#viewport')
  const enter = page.locator('#enter-world')
  await expect(enter).toBeVisible({ timeout: 40_000 })
  await enter.click()
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 })
  await expect(page.locator('#status')).toBeHidden()
  await expect(canvas).toHaveAttribute('data-chunks', /^[1-9]\d*$/)

  const webGLVersion = await canvas.evaluate(element => {
    const context = (element as HTMLCanvasElement).getContext('webgl2')
    return context && String(context.getParameter(context.VERSION))
  })
  expect(webGLVersion).toContain('WebGL 2.0')

  const [x, , z] = (await canvas.getAttribute('data-position'))!.split(',').map(Number)
  await page.keyboard.down('w')
  try {
    await expect.poll(async () => {
      const [currentX, , currentZ] = (await canvas.getAttribute('data-position'))!.split(',').map(Number)
      return Math.hypot(currentX - x, currentZ - z)
    }, { timeout: 20_000 }).toBeGreaterThan(0.05)
  } finally {
    await page.keyboard.up('w')
  }

  await page.keyboard.press('c')
  await expect(page.locator('#mode')).toHaveText('자유 시점')
  await page.keyboard.down('Space')
  try {
    await expect.poll(async () => {
      const [, height] = (await canvas.getAttribute('data-position'))!.split(',').map(Number)
      return height
    }, { timeout: 20_000 }).toBeGreaterThan(1.8)
  } finally {
    await page.keyboard.up('Space')
  }

  await page.keyboard.press('Escape')
  await expect(enter).toBeVisible()
  expect(runtimeErrors).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('seoul-gangnam.png') })
})
