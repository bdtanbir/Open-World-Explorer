import { test, expect } from '@playwright/test'

test('island viewpoints', async ({page}) => {
  test.setTimeout(180000)
  const errors: string[] = []
  const maps = new Set<string>()
  page.on('response', response => {
    if (response.url().includes('/terrain/') && response.ok()) maps.add(response.url())
  })
  page.on('pageerror', e => { console.log(e.message); errors.push(e.message) })
  page.on('console', m => { if(m.type()==='error') { console.log(m.text()); errors.push(m.text()) } })
  await page.setViewportSize({width:1080,height:640})
  for (const [site, drag, tilt] of [['aerial',0,0],['grove',0,0],['river',0,-22],['lake',0,-28],['alpine',360,77],['summit',510,49],['coast',420,-18],['forest',0,-25]] as const) {
    await page.goto('/?site='+site)
    const canvas = page.locator('canvas')
    await expect(canvas).toHaveAttribute('data-motion', /"grounded":true/, {timeout:20000})
    await page.mouse.move(540,300)
    await page.mouse.down()
    await page.mouse.move(540+drag,300+tilt)
    await page.mouse.up()
    await page.mouse.wheel(0,500)
    await page.waitForTimeout(1100)
    // Sample actual browser frame intervals after the camera settles.
    const timing = await page.evaluate(async () => {
      const intervals: number[] = []
      let previous = await new Promise<number>(resolve => requestAnimationFrame(resolve))
      for (let i = 0; i < 90; i++) {
        const now = await new Promise<number>(resolve => requestAnimationFrame(resolve))
        intervals.push(now - previous)
        previous = now
      }
      return {
        fps: Math.round(90000 / intervals.reduce((a,b) => a+b,0)),
        p95ms: Math.round(intervals.sort((a,b) => a-b)[85]),
      }
    })
    console.log(site, timing)
    expect(maps.size).toBe(12)
    console.log(site,await canvas.getAttribute('data-motion'),await page.locator('aside b').textContent())
    await page.screenshot({path:'screenshots/'+site+'.png'})
  }
  expect(errors).toEqual([])
})
