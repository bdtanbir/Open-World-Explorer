import { expect, test } from '@playwright/test'

test('water environments render and follow the island clock', async ({page})=>{
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text())}})
  await page.setViewportSize({width:1280,height:720})
  for(const [site,hour,name] of [
    ['lakeside',14,'water-lake'],['stream',11,'water-river'],
    ['shoreline',13,'water-shoreline'],['ocean',14,'water-ocean'],
    ['swell',15,'water-swell'],['shoreline',17.55,'water-sunset'],['lakeside',1,'water-night'],
  ] as const){
    await page.goto('/?site='+site+'&hour='+hour)
    await expect(page.locator('canvas')).toHaveAttribute('data-sky',/hour/,{timeout:20000})
    await page.waitForTimeout(850)
    const fps = await page.evaluate(async()=>{
      const start=performance.now()
      for(let i=0;i<90;i++) await new Promise(resolve=>requestAnimationFrame(resolve))
      return Math.round(90000/(performance.now()-start))
    })
    console.log(name,fps)
    await page.screenshot({path:'screenshots/'+name+'.png'})
    expect(errors).toEqual([])
  }
})

test('wade, swim, turn and leave the lake with camera above the waves',async ({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()) })
  await page.goto('/?site=lake')
  const canvas=page.locator('canvas')
  const read=async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}')
  await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:20000})
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(async()=> (await read()).swimming,{timeout:12000}).toBeGreaterThan(.94)
  const swimming=await read()
  console.log('swimming',swimming)
  expect(swimming.wake).toBeGreaterThan(.65)
  expect(swimming.cameraY).toBeGreaterThan(.24)
  await page.screenshot({path:'screenshots/water-swim.png'})
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await expect.poll(async()=> (await read()).y,{timeout:12000}).toBeGreaterThan(1.3)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=> (await read()).swimming).toBeLessThan(.01)
  await page.keyboard.press('Space')
  await expect.poll(async()=> (await read()).grounded,{intervals:[60]}).toBe(false)
  await expect.poll(async()=> (await read()).grounded).toBe(true)
  expect(errors).toEqual([])
})

test('ocean entry retains camera clearance while moving and treading water',async ({page})=>{
  await page.goto('/?site=coast')
  const canvas = page.locator('canvas')
  const read = async()=>JSON.parse(await canvas.getAttribute('data-motion') ?? '{}')
  await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:20000})
  await page.mouse.move(450,290)
  await page.mouse.down()
  await page.mouse.move(450,150)
  await page.mouse.up()
  await page.mouse.wheel(0,900)
  await page.keyboard.down('Shift')
  await page.keyboard.down('s')
  await expect.poll(async()=> (await read()).swimming,{timeout:16000}).toBeGreaterThan(.95)
  const moving = await read()
  expect(moving.cameraY).toBeGreaterThan(.25)
  expect(moving.wake).toBeGreaterThan(.5)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=> (await read()).wake).toBeLessThan(.04)
  expect((await read()).swimming).toBeGreaterThan(.95)
})

test('water geometry preserves terrain and currents follow the channels',async ()=>{
  const {generateTerrain} = await import('../src/island/terrain')
  const {waterSurface, waterAt, swimWeight} = await import('../src/island/waterSurface')
  const {positions,indices}=generateTerrain()
  const original=positions.slice()
  const geometry=waterSurface(positions,indices)
  expect(geometry.index!.count).toBeLessThan(indices.length)
  expect(geometry.index!.count).toBeGreaterThan(0)
  expect(positions.every((v,i)=>v===original[i])).toBe(true)
  expect(geometry.attributes.profile.array.every(Number.isFinite)).toBe(true)
  expect(waterAt(10,134).flowZ).toBeGreaterThan(.9)
  expect(waterAt(-70,42).flowX).toBeLessThan(-.9)
  expect(waterAt(10,19).lake).toBe(1)
  expect(waterAt(10,19).flowZ).toBe(0)
  expect(waterAt(0,224).sea).toBe(1)
  expect(swimWeight(10,134,.62)).toBe(0)
  expect(swimWeight(10,19,.62)).toBe(1)
  expect(swimWeight(0,224,.62)).toBe(1)
  geometry.dispose()
})

test('river ripples move with time and freeze for a still capture',async ({page})=>{
  await page.setViewportSize({width:1280,height:720})
  for (const still of [true,false]) {
    await page.goto('/?site=stream'+(still?'&still':''))
    await expect(page.locator('canvas')).toHaveAttribute('data-sky',/hour/,{timeout:20000})
    await page.waitForTimeout(1200)
    const clip = {x:545,y:475,width:230,height:115}
    const a=await page.screenshot({clip})
    await page.waitForTimeout(650)
    const b=await page.screenshot({clip})
    expect(a.equals(b)).toBe(still)
  }
})
