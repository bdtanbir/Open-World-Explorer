import { test, expect, type Page } from '@playwright/test'

type Motion = { cameraY: number, x: number, y: number, z: number, speed: number, grounded: boolean }

async function read(page: Page): Promise<Motion> {
  return JSON.parse(await page.locator('canvas').getAttribute('data-motion') ?? '{}')
}

async function until(page: Page, check: (s: Motion) => boolean, timeout = 12000) {
  await expect.poll(async () => check(await read(page)), { intervals: [60,90], timeout }).toBe(true)
}

const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if(m.type()==='error') errors.push(m.text()) })
  await page.setViewportSize({width:900,height:540})
})
test.afterEach(() => {
  expect(errors).toEqual([])
})

test('spawn repeats, jump lands, tree and rock stop movement', async ({page}) => {
  await page.goto('/')
  await until(page,s => s.grounded)
  const spawn = await read(page)
  await page.reload()
  await until(page,s => s.grounded)
  expect((await read(page)).y).toBeCloseTo(spawn.y,1)
  await page.keyboard.press('Space')
  await until(page,s => !s.grounded && s.y > spawn.y + 0.7)
  await until(page,s => s.grounded && Math.abs(s.y-spawn.y)<0.1)
  await page.keyboard.down('a')
  await until(page,s => s.x < -5 && s.x > -6 && s.speed < 0.3)
  await page.keyboard.up('a')
  await page.keyboard.down('d')
  await until(page,s => s.x > 3 && s.x < 5 && s.speed < 0.3)
})

test('run through the river valley and keep the camera above water',async ({page}) => {
  await page.goto('/')
  await until(page,s => s.grounded)
  await page.mouse.move(450,290)
  await page.mouse.down()
  await page.mouse.move(450,150)
  await page.mouse.up()
  await page.mouse.wheel(0,900)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await until(page,s => s.y < 0.9 && s.grounded && s.cameraY >= 0.25)
  await until(page,s => s.z < 90 && s.y > 1 && s.grounded,20000)
})

test('climb from lakeside to ridge without teleporting',async ({page}) => {
  await page.goto('/?site=hike')
  await until(page,s => s.grounded)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await until(page,s => s.y>69 && s.grounded && s.z < -64,40000)
})

test('terrain and object layout repeat from the same seed', async () => {
  const { generateTerrain } = await import('../src/island/terrain')
  const { scenery } = await import('../src/island/scenery')
  const a = generateTerrain(), b = generateTerrain()
  expect(a.positions.every((n,i) => n === b.positions[i])).toBe(true)
  const solids = scenery(a.height).solids
  expect(solids.length).toBeGreaterThan(500)
  expect(scenery(b.height).solids).toEqual(solids)
})

test('biome shading follows trees without moving any terrain vertices', async () => {
  const { generateTerrain } = await import('../src/island/terrain')
  const world = generateTerrain()
  const before = world.positions.slice()
  const { biome, color } = world.geometry.attributes
  world.shade(0,134,4.6,true)
  let canopy = 0
  for (let i = 0; i < biome.count; i++) {
    canopy = Math.max(canopy,biome.getW(i))
  }
  expect(canopy).toBe(1)
  expect(biome.array.every(Number.isFinite)).toBe(true)
  expect(color.array.every(v => v > 0 && v <= 1)).toBe(true)
  expect(world.positions.every((v,i) => v === before[i])).toBe(true)
})
