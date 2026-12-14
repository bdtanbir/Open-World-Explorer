import { expect, test } from '@playwright/test'
import { advanceHour, createAtmosphere } from '../src/island/atmosphere'

test('orbit and lighting remain continuous through sunrise, sunset and midnight', () => {
  const sky = createAtmosphere()
  let previous: number[] = []
  for (let i=0;i<=1440;i++) {
    const state = sky.update(i/60,0)
    const values = [state.intensity,state.fill,state.density,...sky.uniforms.horizon.value.toArray(),
      ...sky.uniforms.zenith.value.toArray(),...sky.uniforms.sunDir.value.toArray(),
      ...state.direct.toArray().map(v=>v*state.intensity)]
    if (i) expect(Math.max(...values.map((v,j)=>Math.abs(v-previous[j])))).toBeLessThan(.16)
    previous = values
  }
  expect(advanceHour(23,30)).toBe(0)
})

test('atmosphere captures',async ({page})=>{
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('console',m=>{ if(m.type()==='error') {errors.push(m.text()); console.log(m.text())} })
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:1280,height:720})
  for (const [name,hour,site,drag,tilt] of [
    ['daytime',14,'river',0,-49],
    ['sunset',17.55,'coast',510,-48],
    ['nighttime',3.65,'coast',570,-75],
    ['sunrise',6.55,'summit',-52,-55],
    ['golden-forest',16.8,'forest',480,-26],
  ] as const) {
    await page.goto('/?site='+site+'&hour='+hour)
    const canvas = page.locator('canvas')
    await expect(canvas).toHaveAttribute('data-sky',/hour/,{timeout:20000})
    await page.mouse.move(600,300)
    await page.mouse.down()
    await page.mouse.move(600+drag,300+tilt)
    await page.mouse.up()
    await page.mouse.wheel(0,500)
    await page.waitForTimeout(1300)
    console.log(name,await canvas.getAttribute('data-sky'),await page.locator('aside b').textContent())
    await page.screenshot({path:'screenshots/'+name+'.png'})
    expect(errors).toEqual([])
  }
})

test('full accelerated day reaches every hour and wraps smoothly in Chrome', async ({page})=>{
  const errors: string[] = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()) })
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/?hour=11&cycle=24&site=forest')
  await expect(page.locator('canvas')).toHaveAttribute('data-sky',/hour/,{timeout:20000})
  await page.waitForTimeout(800)
  const result = await page.evaluate(async ()=>{
    const canvas = document.querySelector('canvas')!
    const read = () => JSON.parse(canvas.dataset.sky!)
    const intervals: number[] = []
    const hours = new Set<number>()
    const start = read()
    let previous = start
    let largestStep = 0
    let wrapped = false
    let frame = performance.now()
    while (previous.drift-start.drift<24) {
      const now = await new Promise<number>(resolve=>requestAnimationFrame(resolve))
      const sky = read()
      hours.add(Math.floor(sky.hour))
      if (sky.hour<previous.hour) wrapped = true
      largestStep = Math.max(largestStep,(sky.hour-previous.hour+24)%24)
      intervals.push(now-frame)
      frame = now
      previous = sky
    }
    return {hours:hours.size,wrapped,largestStep,
      fps: Math.round(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)),
      p95:intervals.sort((a,b)=>a-b)[Math.floor(intervals.length*.95)]}
  })
  console.log('cycle',result)
  expect(result.hours).toBe(24)
  expect(result.wrapped).toBe(true)
  expect(result.largestStep).toBeLessThan(.5)
  expect(errors).toEqual([])
})

test('clouds drift across the daytime sky',async ({page})=>{
  await page.setViewportSize({width:1080,height:640})
  await page.goto('/?site=coast&hour=12')
  await expect(page.locator('canvas')).toHaveAttribute('data-sky',/hour/,{timeout:20000})
  await page.mouse.move(540,270)
  await page.mouse.down()
  await page.mouse.move(1040,160)
  await page.mouse.up()
  await page.waitForTimeout(1300)
  const clip = {x:350,y:75,width:340,height:125}
  const first = await page.screenshot({clip})
  await page.waitForTimeout(1450)
  expect(first.equals(await page.screenshot({clip}))).toBe(false)
})

test('island clock stays clear of the title and links at narrow widths',async ({page})=>{
  await page.goto('/')
  await expect(page.locator('time')).toHaveText(/\d\d:\d\d/)
  for (const width of [360,476,530,544,545,740]) {
    await page.setViewportSize({width,height:360})
    const clear = await page.evaluate(()=>{
      const [header,links,stats] = ['header','.links','aside'].map(selector =>
        document.querySelector(selector)!.getBoundingClientRect())
      return [header,links].every(rect => rect.right<=stats.left ||
        rect.bottom<=stats.top || rect.top>=stats.bottom)
    })
    expect(clear,'width '+width).toBe(true)
  }
})
