import { expect, test } from '@playwright/test'

test('loads the local Havok WASM from the deployment path and attaches its world', async ({ page, baseURL }) => {
  const wasm = page.waitForResponse(response => response.url().split('?')[0].endsWith('.wasm'))
  await page.goto('./')
  const response = await wasm
  expect(response.ok()).toBe(true)
  expect(response.url().startsWith(baseURL!)).toBe(true)
  await expect(page.locator('#viewport')).toHaveAttribute('data-physics', 'HavokPlugin', { timeout: 60000 })
})

test('reports an unavailable physics download and keeps exploration disabled', async ({ page }) => {
  await page.route(/\.wasm(\?|$)/, route => route.abort())
  await page.goto('./')
  await expect(page.locator('#status')).toContainText('물리 엔진', { timeout: 60000 })
  await expect(page.locator('#enter-world')).toBeDisabled()
})
