import { expect, test, type Locator, type Page } from '@playwright/test'

type Point = [number, number, number]

const interactionTimeout = { timeout: 25_000 }

async function enterDistrict(page: Page, touch = false) {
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
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 80_000 })
  await expect(canvas).toHaveAttribute('data-avatar-ready', 'true', interactionTimeout)
  await expect(canvas).toHaveAttribute('data-chunks', /^[1-9]\d*$/)
  await expect(canvas).toHaveAttribute('data-models', /^[1-9]\d*$/)
  await expect(canvas).toHaveAttribute('data-asset-failures', '0')
  await expect(canvas).toHaveAttribute('data-skyline', 'ready')
  await expect(canvas).toHaveAttribute('data-quality', touch ? 'mobile' : 'balanced')
  await expect(page.locator('#status')).toBeHidden()
  await expect(enter).toBeEnabled()
  if (touch) await enter.tap()
  else await enter.click()
  await expect(enter).toBeHidden()

  return { canvas, enter, mode: page.locator('#mode'), runtimeErrors }
}

async function readAvatar(canvas: Locator) {
  return canvas.evaluate(element => {
    function readPoint(value: string | undefined): Point {
      const coords = value?.split(',').map(Number)
      if (!coords || coords.length !== 3 || !coords.every(Number.isFinite)) {
        throw new Error(`Expected a position with three finite coordinates, received ${value}`)
      }
      return [coords[0], coords[1], coords[2]]
    }

    const { position, camera, speed } = (element as HTMLCanvasElement).dataset
    return {
      position: readPoint(position),
      camera: readPoint(camera),
      speed: Number(speed),
    }
  })
}

function planarDistance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[2] - b[2])
}

async function touchPoint(target: Locator, id: number) {
  const box = await target.boundingBox()
  if (!box) throw new Error('Touch control is outside the screen')
  return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('conceals the scene until the district assets and first frame are ready', async ({ page }) => {
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  const requested = page.waitForRequest(request => request.url().includes('/assets/models/seocho-canopy.glb'))
  await page.route('**/assets/models/seocho-canopy.glb', async route => {
    await blocked
    await route.continue()
  })
  await page.goto('./', { waitUntil: 'domcontentloaded' })
  try {
    await requested
    await expect(page.locator('#enter-world')).toBeDisabled()
    await expect(page.locator('#viewport')).toHaveCSS('opacity', '0')
    await expect(page.locator('#status')).toBeVisible()
  } finally { release() }
  await expect(page.locator('#enter-world')).toBeEnabled({ timeout: 80_000 })
  await expect(page.locator('#viewport')).toHaveCSS('opacity', '1')
})

test('renders the animated player, walks and runs, and cycles exploration cameras', async ({ page }, testInfo) => {
  const { canvas, enter, mode, runtimeErrors } = await enterDistrict(page)

  const webGLVersion = await canvas.evaluate(element => {
    const context = (element as HTMLCanvasElement).getContext('webgl2')
    return context && String(context.getParameter(context.VERSION))
  })
  expect(webGLVersion).toContain('WebGL 2.0')
  await expect(mode).toHaveText('3인칭 시점')
  await expect(canvas).toHaveAttribute('data-gait', 'idle')
  const start = await readAvatar(canvas)
  expect(planarDistance(start.position, start.camera)).toBeGreaterThan(1)

  await page.keyboard.down('w')
  try {
    await expect(canvas).toHaveAttribute('data-gait', 'walk', interactionTimeout)
    await expect.poll(async () => {
      const { position } = await readAvatar(canvas)
      return planarDistance(position, start.position)
    }, interactionTimeout).toBeGreaterThan(0.05)
    await expect.poll(async () => (await readAvatar(canvas)).speed, interactionTimeout).toBeGreaterThan(0.5)
    const walkingSpeed = (await readAvatar(canvas)).speed

    await page.keyboard.down('Shift')
    try {
      await expect(canvas).toHaveAttribute('data-gait', 'run', interactionTimeout)
      await expect.poll(async () => (await readAvatar(canvas)).speed, interactionTimeout)
        .toBeGreaterThan(walkingSpeed + 0.5)
    } finally {
      await page.keyboard.up('Shift')
    }
  } finally {
    await page.keyboard.up('w')
  }
  await expect(canvas).toHaveAttribute('data-gait', 'idle', interactionTimeout)

  await page.keyboard.press('c')
  await expect(mode).toHaveText('1인칭 시점')
  await expect.poll(async () => {
    const { position, camera } = await readAvatar(canvas)
    return planarDistance(position, camera)
  }, interactionTimeout).toBeLessThan(0.4)

  await page.keyboard.press('c')
  await expect(mode).toHaveText('자유 시점')
  const startChunkZ = Math.floor((await readAvatar(canvas)).position[2] / 128)
  await page.keyboard.down('Shift')
  await page.keyboard.down('Space')
  try {
    await expect.poll(async () => (await readAvatar(canvas)).position[1], interactionTimeout)
      .toBeGreaterThan(24)
  } finally {
    await page.keyboard.up('Space')
  }
  await page.keyboard.down('w')
  try {
    await expect.poll(async () => Math.floor((await readAvatar(canvas)).position[2] / 128), { timeout: 45_000 })
      .toBeGreaterThan(startChunkZ)
    await expect(canvas).toHaveAttribute('data-chunks', /^[1-9]\d*$/)
    await expect(canvas).toHaveAttribute('data-asset-failures', '0')
  } finally {
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
  }

  await page.keyboard.press('c')
  await expect(mode).toHaveText('3인칭 시점')
  await expect.poll(async () => {
    const { position, camera } = await readAvatar(canvas)
    return planarDistance(position, camera)
  }, interactionTimeout).toBeGreaterThan(1)

  await page.screenshot({ path: testInfo.outputPath('gangnam-third-person.png') })
  await page.keyboard.press('Escape')
  await expect(enter).toBeVisible()
  expect(runtimeErrors).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('seoul-gangnam.png') })
})

test.describe('touch exploration', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 430, height: 800 } })

  test('holds run and forward on separate fingers, then releases to idle', async ({ page }) => {
    const { canvas, mode, runtimeErrors } = await enterDistrict(page, true)
    const controls = page.locator('#touch')
    await expect(controls).toBeVisible()
    await expect(mode).toHaveText('3인칭 시점')
    await expect(canvas).toHaveAttribute('data-gait', 'idle')
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull()

    const start = (await readAvatar(canvas)).position
    const points = await Promise.all([
      touchPoint(controls.locator('[data-key="KeyW"]'), 1),
      touchPoint(controls.locator('[data-key="ShiftLeft"]'), 2),
    ])
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    try {
      await expect(canvas).toHaveAttribute('data-gait', 'run', interactionTimeout)
      await expect.poll(async () => {
        const { position } = await readAvatar(canvas)
        return planarDistance(position, start)
      }, interactionTimeout).toBeGreaterThan(0.05)
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await expect(canvas).toHaveAttribute('data-gait', 'idle', interactionTimeout)
    const oldHeading = await page.locator('#compass').textContent()
    const forward = await touchPoint(controls.locator('[data-key="KeyW"]'), 1)
    const look = { id: 2, x: 155, y: 380 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [forward, look] })
    try {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [forward, { ...look, x: 249 }],
      })
      await expect(page.locator('#compass')).not.toHaveText(oldHeading ?? '', interactionTimeout)
      await expect(canvas).toHaveAttribute('data-gait', 'walk', interactionTimeout)
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await cdp.detach()
    }
    expect(runtimeErrors).toEqual([])
  })
})

test('switches to High from the menu and loads the WebGL scene', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && message.text().startsWith('BJS -')) errors.push(message.text())
  })
  await page.goto('./')
  await page.locator('#open-settings').click({timeout:95000})
  await expect(page.locator('#graphics-quality')).toHaveValue('balanced')
  await page.locator('#graphics-quality').selectOption('high')
  await expect(page).toHaveURL(/quality=high/)
  const canvas = page.locator('#viewport')
  await expect(canvas).toHaveAttribute('data-quality', 'high')
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 95_000 })
  await expect(canvas).toHaveAttribute('data-skyline', 'ready')
  await expect(canvas).toHaveAttribute('data-asset-failures', '0')
  expect(errors).toEqual([])
})

test('jumps on foot, lands and resumes walking', async ({ page }, info) => {
  const { canvas } = await enterDistrict(page)
  await page.keyboard.press('Space')
  await expect(canvas).toHaveAttribute('data-grounded', 'false', interactionTimeout)
  await page.screenshot({ path: info.outputPath('gangnam-jump.png') })
  await expect(canvas).toHaveAttribute('data-grounded', 'true', interactionTimeout)
  await page.keyboard.down('w')
  await expect(canvas).toHaveAttribute('data-gait', 'walk', interactionTimeout)
  await page.keyboard.up('w')
})
