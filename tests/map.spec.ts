import {exploredIsland} from './explored'
import {test,expect,type Page} from '@playwright/test'
import {extent,generateTerrain} from '../src/island/terrain'
import {project,unproject} from '../src/map/coordinates'

async function start(page:Page){
  await page.goto('/')
  await expect(page.locator('main canvas')).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
  await page.keyboard.press('m')
  const panel=page.getByRole('dialog',{name:'Juniper Isle'})
  await expect(panel.locator('.chart-level')).toHaveText('100%')
  return page.locator('dialog.chart')
}

test('island geography and cached map',async({page})=>{
  await exploredIsland(page)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const panel=await start(page)
  await page.waitForTimeout(450)
  await page.screenshot({path:'screenshots/101-island.png'})
  const terrain=generateTerrain()
  const samples=await panel.locator('canvas').evaluate((canvas:HTMLCanvasElement)=>{
    const size=canvas.width
    const pixels=canvas.getContext('2d')!.getImageData(0,0,size,size).data
    const points=[]
    for(let y=5;y<size;y+=13)for(let x=5;x<size;x+=13){
      const i=4*(y*size+x)
      points.push([(x+.5)/size,(y+.5)/size,pixels[i],pixels[i+1],pixels[i+2]])
    }
    return points
  })
  let wet=0,dry=0,missed=0
  for(const [u,v,r,g,b] of samples){
    const {x,z}=unproject(u,v,extent)
    const h=terrain.height(x,z)
    if(h<0)wet++
    else dry++
    if((b>r && b>g*.9)!==(h<0))missed++
  }
  console.log({wet,dry,missed})
  expect(Math.min(wet,dry)).toBeGreaterThan(3000)
  expect(missed/samples.length).toBeLessThan(.025)
  terrain.geometry.dispose()
  await page.mouse.move(640,280)
  await page.mouse.wheel(0,-650)
  await page.waitForTimeout(600)
  await page.screenshot({path:'screenshots/101-detail.png'})
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await page.keyboard.press('m')
  await expect(panel.locator('.chart-level')).toHaveText('100%')
  expect(errors).toEqual([])
})

test('map coordinates round-trip and north is up',()=>{
  expect(project(-extent,-extent,extent)).toEqual({u:0,v:0})
  expect(project(extent,extent,extent)).toEqual({u:1,v:1})
  for(let x=-extent;x<extent;x+=13.7){
    const {u,v}=project(x,-x,extent)
    const point=unproject(u,v,extent)
    expect(point.x).toBeCloseTo(x,8)
    expect(point.z).toBeCloseTo(-x,8)
  }
})

test('zoom, pan, reset, close and resume gameplay',async({page})=>{
  const panel=await start(page)
  const sheet=panel.locator('canvas')
  const game=page.locator('canvas[data-motion]')
  const read=async()=>JSON.parse((await game.getAttribute('data-motion'))!)
  const initial=await read()
  const box=async()=> (await sheet.boundingBox())!
  const fit=await box()
  await panel.getByLabel('Zoom in').click()
  await expect.poll(async()=> (await box()).width).toBeGreaterThan(fit.width*1.3)
  await page.keyboard.press('+')
  await expect(panel.locator('.chart-level')).toHaveText('182%')
  await page.waitForTimeout(250)
  const before=await box()
  await page.mouse.move(640,360)
  await page.mouse.down()
  await page.mouse.move(760,420,{steps:10})
  await page.mouse.up()
  await expect.poll(async()=> (await box()).x-before.x).toBeCloseTo(120,0)
  await page.keyboard.press('ArrowRight')
  await expect.poll(async()=> (await box()).x-before.x).toBeCloseTo(50,0)
  await page.keyboard.press('w')
  await page.keyboard.press('Space')
  await page.keyboard.press('j')
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await panel.getByLabel('Reset view').click()
  await expect.poll(async()=> (await box()).width).toBeCloseTo(fit.width,0)
  await page.mouse.move(540,290)
  await page.mouse.wheel(0,-360)
  await expect(panel.locator('.chart-level')).toHaveText('178%')
  await page.keyboard.press('Home')
  await expect(panel.locator('.chart-level')).toHaveText('100%')
  await page.keyboard.press('m')
  await expect(panel).not.toBeVisible()
  expect(await read()).toMatchObject({yaw:initial.yaw,distance:initial.distance,grounded:true})
  await page.keyboard.down('w')
  await expect(game).toHaveAttribute('data-actor',/"state":"Walk"/)
  await page.mouse.move(500,320)
  await page.mouse.down()
  await page.keyboard.press('m')
  await expect(panel).toBeVisible()
  await page.waitForTimeout(600)
  const stopped=await read()
  await page.mouse.move(780,420)
  await page.mouse.up()
  await page.keyboard.up('w')
  await page.waitForTimeout(350)
  expect((await read()).z).toBeCloseTo(stopped.z,1)
  await panel.getByLabel('Close map').click()
  await page.mouse.move(600,320)
  await page.mouse.down()
  await page.mouse.move(720,320)
  await page.mouse.up()
  await page.mouse.wheel(0,-300)
  await expect.poll(async()=> (await read()).yaw).toBeLessThan(-.5)
  await expect.poll(async()=> (await read()).distance).toBeLessThan(initial.distance)
  await page.keyboard.press('Space')
  await expect(game).toHaveAttribute('data-motion',/"grounded":false/)
})

test('responsive controls and keyboard focus',async({page})=>{
  const panel=await start(page)
  for(const [width,height] of [[360,740],[740,350],[320,568],[768,1024],[1440,900]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(250)
    const close=panel.getByLabel('Close map')
    await expect(close).toBeInViewport({ratio:1})
    await expect(panel.getByLabel('Reset view')).toBeInViewport({ratio:1})
    await page.screenshot({path:'screenshots/101-'+width+'.png'})
    await panel.locator('h1').evaluate(el=>el.textContent='A long island name '.repeat(3)+'X'.repeat(60))
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await panel.locator('h1').evaluate(el=>el.textContent='Juniper Isle')
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await page.getByRole('button',{name:'Open map'}).click()
    await expect(close).toBeFocused()
  }
})

test('reuse the chart bitmap and measure panning frame intervals',async({page})=>{
  await page.addInitScript(()=>{
    const start=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(data,options?:StructuredSerializeOptions|Transferable[]){
      if(data?.positions && data?.biome){
        performance.mark('chart-start')
        this.addEventListener('message',()=>performance.mark('chart-ready'),{once:true})
      }
      Reflect.apply(start,this,[data,options])
    }
  })
  const panel=await start(page)
  const sheet=await panel.locator('canvas').elementHandle()
  await page.keyboard.press('Escape')
  await expect(page.locator('canvas')).toHaveCount(1)
  const from=await page.evaluate(()=>performance.now())
  await page.keyboard.press('m')
  await expect(panel.locator('canvas')).toHaveCount(1)
  expect(await sheet!.evaluate(el=>el.isConnected)).toBe(true)
  const elapsed=await page.evaluate(()=>performance.now())-from
  await page.mouse.move(580,350)
  await page.mouse.wheel(0,-550)
  await page.mouse.down()
  const sample=page.evaluate(async()=>{
    const frames:number[]=[]
    let last=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
    while(frames.length<90){
      const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
      frames.push(now-last)
      last=now
    }
    return {fps:90000/frames.reduce((a,b)=>a+b),p95:frames.sort((a,b)=>a-b)[85],
      renders:performance.getEntriesByName('chart-ready').length,
      workerMs:performance.measure('render','chart-start','chart-ready').duration}
  })
  await page.mouse.move(890,470,{steps:90})
  await page.mouse.up()
  const metrics=await sample
  console.log({...metrics,reopenMs:elapsed})
  expect(metrics.renders).toBe(1)
})

test('touch pinch and drag stay inside the map',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  const panel=await start(page)
  const client=await page.context().newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
  const touch=(type:'touchStart'|'touchMove'|'touchEnd',xs:number[])=>
    client.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((x,id)=>({x,y:410,id}))})
  await touch('touchStart',[145,245])
  await touch('touchMove',[80,310])
  await touch('touchEnd',[])
  await expect(panel.locator('.chart-level')).toHaveText('230%')
  await expect(panel.locator('.chart-card')).toBeHidden()
  await expect(panel.locator('.chart-flag')).toBeHidden()
  const sheet=panel.locator('canvas')
  const before=(await sheet.boundingBox())!.x
  await touch('touchStart',[110])
  await touch('touchMove',[220])
  await touch('touchEnd',[])
  await expect.poll(async()=> (await sheet.boundingBox())!.x-before).toBeCloseTo(110,0)
  await panel.getByLabel('Reset view').click()
  await expect(panel.locator('.chart-level')).toHaveText('100%')
  await page.waitForTimeout(400)
  const pin=panel.locator('.chart-anchor button:visible').first()
  const box=(await pin.boundingBox())!
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]})
  await touch('touchEnd',[])
  await expect(panel.locator('.chart-card')).toBeVisible()
  await expect(panel.locator('.chart-flag')).toBeHidden()
})
