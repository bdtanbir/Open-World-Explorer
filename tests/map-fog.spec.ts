import {test,expect} from '@playwright/test'
import {Exploration,resolution} from '../src/map/fog'
import {extent} from '../src/island/terrain'

test('local visits preserve coverage without bridging distant positions',()=>{
  const grid=new Exploration(extent)
  const at=(x:number,z:number)=>grid.coverage[Math.floor((z+extent)*resolution/(2*extent))*resolution+Math.floor((x+extent)*resolution/(2*extent))]
  expect(grid.coverage.some(Boolean)).toBe(false)
  grid.visit(0,0)
  expect(at(0,0)).toBe(255)
  expect(at(24,0)).toBeGreaterThan(0)
  expect(at(24,0)).toBeLessThan(255)
  const initial=grid.coverage.slice()
  for(let i=0;i<1000;i++)grid.visit(.1,0)
  expect(grid.coverage.every((v,i)=>v===initial[i])).toBe(true)
  grid.visit(100,-100)
  expect(at(50,-50)).toBe(0)
  expect(at(100,-100)).toBe(255)
  expect(grid.coverage.every((v,i)=>v>=initial[i])).toBe(true)
})

test('walk and run across the cached chart',async({page})=>{
  test.setTimeout(90000)
  await page.goto('/')
  const game=page.locator('canvas[data-motion]')
  await expect(game).toHaveAttribute('data-motion',/"grounded":true/,{timeout:30000})
  const motion=async()=>JSON.parse((await game.getAttribute('data-motion'))!)
  const start=await motion()
  const key=page.keyboard
  const sheet=page.locator('.chart canvas')
  const pixel=async(x:number,z:number)=>sheet.evaluate((c:HTMLCanvasElement,{x,z,extent})=>{
    const scale=c.width/(2*extent)
    return Array.from(c.getContext('2d')!.getImageData((x+extent)*scale,(z+extent)*scale,1,1).data)
  },{x,z,extent})
  await key.press('m')
  await expect(page.locator('.chart-level')).toHaveText('100%')
  await page.waitForTimeout(600)
  const origin=await pixel(start.x,start.z)
  const ahead=await pixel(start.x,start.z+30)
  const far=await pixel(start.x-60,start.z)
  await page.screenshot({path:'screenshots/104-initial.png'})
  const arrow=page.locator('.chart-player')
  const box=(await arrow.boundingBox())!
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.wheel(0,-1100)
  await expect(page.locator('.chart-level')).toHaveText('500%')
  const patches=await page.evaluateHandle(()=>{
    const sizes:number[]=[]
    const proto=CanvasRenderingContext2D.prototype
    const put=proto.putImageData
    proto.putImageData=function(this:CanvasRenderingContext2D,...args:Parameters<typeof put>){
      sizes.push(args[5]*args[6])
      return put.apply(this,args)
    } as typeof put
    return sizes
  })
  await key.down('s')
  await expect.poll(async()=> (await motion()).z-start.z,{timeout:15000}).toBeGreaterThan(6)
  await key.up('s')
  expect(await pixel(start.x,start.z+30)).not.toEqual(ahead)
  await key.press('Escape')
  await expect(sheet).toHaveCount(0)
  await key.down('Shift')
  await key.down('s')
  await expect.poll(async()=> (await motion()).z-start.z,{timeout:35000}).toBeGreaterThan(35)
  await key.up('s')
  await key.up('Shift')
  await key.press('m')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(500)
  const current=(await arrow.boundingBox())!
  await page.mouse.move(current.x+current.width/2,current.y+current.height/2)
  await page.mouse.wheel(0,-850)
  await expect(page.locator('.chart-level')).toHaveText('390%')
  await page.mouse.move(650,400)
  await page.mouse.down()
  await page.mouse.move(650,280,{steps:10})
  await page.mouse.up()
  expect(await pixel(start.x,start.z+30)).not.toEqual(ahead)
  await key.down('a')
  await key.down('Shift')
  await page.waitForTimeout(1400)
  await page.screenshot({path:'screenshots/104-exploring.png'})
  await key.up('Shift')
  await key.up('a')
  await page.mouse.move(650,400)
  await page.mouse.down()
  await page.mouse.move(755,367,{steps:12})
  await page.mouse.up()
  await page.waitForTimeout(600)
  const end=await motion()
  const map=(await sheet.boundingBox())!,player=(await arrow.boundingBox())!
  expect(player.x+player.width/2).toBeCloseTo(map.x+map.width*(.5+end.x/(2*extent)),0)
  expect(player.y+player.height/2).toBeCloseTo(map.y+map.height*(.5+end.z/(2*extent)),0)
  expect(await pixel(start.x,start.z)).toEqual(origin)
  expect(await pixel(start.x-60,start.z)).toEqual(far)
  await page.screenshot({path:'screenshots/104-trail.png'})
  const areas=await patches.jsonValue()
  console.log('Fog patches',areas.length,'largest area',Math.max(...areas))
  expect(areas.length).toBeGreaterThan(1)
  expect(Math.max(...areas)).toBeLessThan(resolution**2*.02)
  await key.press('Home')
  await expect(page.locator('.chart-level')).toHaveText('100%')
  await page.getByText('Show uncollected').click()
  await expect(page.locator('.chart-anchor[data-kind=Note] button').first()).toBeVisible()
  await page.getByRole('button',{name:'Undiscovered landmark'}).first().click()
  await expect(page.getByRole('region',{name:'Location details'})).toBeVisible()
  await key.press('Escape')
  await key.press('Escape')
  await expect(sheet).toHaveCount(0)
})

test('a fresh trail repaints only changed fog and reuses the terrain bitmap',async({page})=>{
  await page.goto('/')
  await expect(page.locator('canvas[data-motion]')).toHaveAttribute('data-motion',/"grounded":true/,{timeout:30000})
  await page.keyboard.press('m')
  await expect(page.locator('.chart-level')).toHaveText('100%')
  const stats=await page.evaluateHandle(()=>{
    const stats={patches:0,max:0,terrain:new Set<CanvasImageSource>()}
    const ctx=document.querySelector<HTMLCanvasElement>('.chart canvas')!.getContext('2d')!
    const rect=ctx.rect.bind(ctx)
    ctx.rect=(x,y,w,h)=>{
      stats.patches++
      stats.max=Math.max(stats.max,w*h/(ctx.canvas.width*ctx.canvas.height))
      rect(x,y,w,h)
    }
    ctx.drawImage=new Proxy(ctx.drawImage,{apply(draw,self,args){
      if(args[0] instanceof ImageBitmap)stats.terrain.add(args[0])
      return Reflect.apply(draw,self,args)
    }})
    return stats
  })
  await page.keyboard.down('w')
  await expect.poll(()=>stats.evaluate(s=>s.patches)).toBeGreaterThan(4)
  await page.keyboard.up('w')
  expect(await stats.evaluate(s=>s.terrain.size)).toBe(1)
  expect(await stats.evaluate(s=>s.max)).toBeLessThan(.012)
})
