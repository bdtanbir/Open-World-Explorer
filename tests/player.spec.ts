import { test, expect, type Page } from '@playwright/test'

type State = {
  x: number, y: number, z: number, speed: number, grounded: boolean,
  yaw: number, pitch: number, distance: number, cameraX: number, cameraZ: number, visible: boolean
}

async function state(page: Page): Promise<State> {
  return JSON.parse(await page.locator('canvas').getAttribute('data-motion') ?? '{}')
}

async function until(page: Page, check: (s: State) => boolean) {
  await expect.poll(async () => check(await state(page)), {
    intervals: [40, 60, 80], timeout: 10000,
  }).toBe(true)
}

const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('/?course')
  await until(page, s => s.grounded && s.y > 0.89 && s.y < 0.94)
})
test.afterEach(() => expect(errors).toEqual([]))

test('walk, stop, run, diagonal normalization, jump and focus loss', async ({ page }, info) => {
  await page.screenshot({ path: info.outputPath('course.png') })
  for (const [key, axis, sign] of [
    ['w','z',-1], ['s','z',1], ['a','x',-1], ['d','x',1],
    ['ArrowUp','z',-1], ['ArrowDown','z',1], ['ArrowLeft','x',-1], ['ArrowRight','x',1],
  ] as const) {
    const before = await state(page)
    await page.keyboard.down(key)
    await until(page, s => (s[axis] - before[axis]) * sign > 0.4 && s.speed > 2.7 && s.speed < 3.1)
    await page.keyboard.up(key)
    await until(page, s => s.speed < 0.05)
  }
  await page.keyboard.press('Space')
  await until(page, s => !s.grounded && s.y > 1.6)
  await page.keyboard.press('Space')
  await until(page, s => s.grounded && Math.abs(s.y - 0.91) < 0.02)
  await page.keyboard.down('Shift')
  await page.keyboard.down('s')
  await page.keyboard.down('d')
  await until(page, s => s.speed > 5.6 && s.speed < 6.1)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await until(page, s => s.speed < 0.05)
})

test('run up ramp, cross platform, land and stop at perimeter', async ({ page }) => {
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await until(page, s => s.y > 2.45 && s.grounded && s.z < -10)
  await until(page, s => s.z < -17 && s.grounded && s.y > 0.89 && s.y < 0.94)
  await until(page, s => s.z < -39 && s.z > -39.6 && s.speed < 0.1 && s.grounded)
})

test('orbit, zoom, camera-relative movement, wall and camera obstruction', async ({ page }) => {
  await page.mouse.move(500, 260)
  await page.mouse.down()
  await page.mouse.move(238, 300, { steps: 6 })
  await page.mouse.up()
  await until(page, s => s.yaw > 1.54 && s.pitch > 0.44 && s.cameraX > 3.5)
  await page.mouse.wheel(0, -800)
  await until(page, s => s.distance < 2.6)
  await page.mouse.wheel(0, 1000)
  await until(page, s => s.distance > 4.5)
  await page.keyboard.down('s')
  await until(page, s => s.x > 4 && s.x < 4.2 && s.speed < 0.1 && s.cameraX < 4.5 && !s.visible)
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await until(page, s => s.x < -1 && s.distance > 5 && s.visible && Math.abs(s.z) < 0.1)
})

test('marker blocks movement and allows retreat', async ({ page }) => {
  await page.mouse.move(500, 260)
  await page.mouse.down()
  await page.mouse.move(664, 260)
  await page.mouse.up()
  await until(page, s => s.yaw < -0.98)
  await page.keyboard.down('w')
  await until(page, s => s.x > 2.45 && s.x < 2.65 && s.speed < 0.15)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await until(page, s => s.x < 1 && s.grounded)
})
