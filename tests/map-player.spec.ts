import {exploredIsland} from './explored'
import {test,expect,type Page} from '@playwright/test'
import {extent} from '../src/island/terrain'

async function openMap(page:Page){
  await page.goto('/')
  await expect(page.locator('canvas[data-motion]')).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
  await page.keyboard.press('m')
  await expect(page.locator('.chart-level')).toHaveText('100%')
  await page.waitForTimeout(350)
}

// Compare the screen-space marker center to the world coordinates independently
// of the viewport's pan and zoom implementation.
async function sample(page:Page){
  return page.evaluate(extent=>{
    const game=document.querySelector<HTMLCanvasElement>('canvas[data-motion]')!
    const motion=JSON.parse(game.dataset.motion!)
    const actor=JSON.parse(game.dataset.actor!)
    const map=document.querySelector('.chart canvas')!.getBoundingClientRect()
    const arrow=document.querySelector('.chart-player')!
    const box=arrow.getBoundingClientRect()
    const matrix=new DOMMatrix(getComputedStyle(arrow).transform)
    const x=box.left+box.width/2,y=box.top+box.height/2
    return {x,y,angle:Math.atan2(matrix.b,matrix.a),scale:Math.hypot(matrix.a,matrix.b),
      error:Math.hypot((x-map.left)/map.width*2*extent-extent-motion.x,
        (y-map.top)/map.height*2*extent-extent-motion.z),
      heading:actor.heading,state:actor.state,speed:motion.speed,yaw:motion.yaw}
  },extent)
}

test('walk, turn and run on the live chart',async({page})=>{
  await openMap(page)
  const start=await sample(page)
  expect(start.error).toBeLessThan(.03)
  expect(start.angle).toBeCloseTo(0)
  await page.screenshot({path:'screenshots/102-position.png'})
  await page.mouse.move(start.x,start.y)
  await page.mouse.wheel(0,-1120)
  await expect(page.locator('.chart-level')).toHaveText('500%')
  const point=await sample(page)
  await page.keyboard.down('w')
  await expect.poll(async()=> (await sample(page)).state).toBe('Walk')
  await expect.poll(async()=> (await sample(page)).y).toBeLessThan(point.y-14)
  expect((await sample(page)).error).toBeLessThan(.5)
  await page.keyboard.up('w')
  await page.keyboard.down('Shift')
  await page.keyboard.down('d')
  await expect.poll(async()=> (await sample(page)).state).toBe('Run')
  await expect.poll(async()=> (await sample(page)).x).toBeGreaterThan(point.x+20)
  const east=await sample(page)
  expect(east.angle).toBeCloseTo(Math.PI/2,2)
  expect(east.error).toBeLessThan(.9) // Motion diagnostics refresh every 100 ms.
  await page.screenshot({path:'screenshots/102-running.png'})
  await page.keyboard.up('d')
  await page.keyboard.down('s')
  const turns=await page.evaluate(async()=>{
    const angles=[]
    for(let i=0;i<25;i++){
      await new Promise(requestAnimationFrame)
      const matrix=new DOMMatrix(getComputedStyle(document.querySelector('.chart-player')!).transform)
      const actor=JSON.parse(document.querySelector<HTMLCanvasElement>('canvas[data-actor]')!.dataset.actor!)
      angles.push({angle:Math.atan2(matrix.b,matrix.a),heading:actor.heading})
    }
    return angles
  })
  expect(turns.some(t=>t.angle>1.6 && t.angle<3.13)).toBe(true)
  for(const t of turns)expect(Math.cos(t.angle+t.heading)).toBeGreaterThan(.999)
  expect(Math.abs(turns.at(-1)!.angle)).toBeCloseTo(Math.PI,2)
  await page.keyboard.press('Escape')
  await expect(page.locator('.chart')).toBeHidden()
  await expect.poll(async()=>JSON.parse((await page.locator('canvas[data-motion]').getAttribute('data-motion'))!).speed).toBeLessThan(.1)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
})

test('zoom, pan, resize, reset and camera orbit preserve the marker',async({page})=>{
  await openMap(page)
  const sheet=await page.locator('.chart canvas').elementHandle()
  const start=await sample(page)
  await page.mouse.move(start.x,start.y)
  await page.mouse.wheel(0,-620)
  await page.waitForTimeout(600)
  await page.mouse.down()
  await page.mouse.move(start.x+148,start.y-120,{steps:20})
  await page.mouse.up()
  await expect.poll(async()=> (await sample(page)).x).toBeCloseTo(start.x+148,0)
  expect((await sample(page)).error).toBeLessThan(.03)
  await page.screenshot({path:'screenshots/102-panned.png'})
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(400)
  expect((await sample(page)).error).toBeLessThan(.03)
  await page.keyboard.press('Home')
  await expect(page.locator('.chart-level')).toHaveText('100%')
  await page.waitForTimeout(200)
  expect((await sample(page)).scale).toBeCloseTo(1)
  await page.screenshot({path:'screenshots/102-portrait.png'})
  await page.keyboard.press('m')
  await page.mouse.move(110,390)
  await page.mouse.down()
  await page.mouse.move(240,390)
  await page.mouse.up()
  await page.waitForTimeout(500)
  await page.keyboard.press('m')
  await page.waitForTimeout(400)
  const orbit=await sample(page)
  expect(orbit.yaw).toBeLessThan(-.5)
  expect(orbit.angle).toBeCloseTo(start.angle)
  expect(orbit.error).toBeLessThan(.03)
  expect(await sheet!.evaluate(el=>el.isConnected)).toBe(true)
  await page.getByLabel('Close map').click()
  await page.keyboard.down('w')
  await expect(page.locator('canvas[data-actor]')).toHaveAttribute('data-actor',/"state":"Walk"/)
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  await expect(page.locator('canvas[data-motion]')).toHaveAttribute('data-motion',/"grounded":false/)
})

test('measure live tracking during movement without repainting terrain',async({page})=>{
  await exploredIsland(page)
  await openMap(page)
  await page.keyboard.down('w')
  const metrics=await page.evaluate(async()=>{
    const canvas=document.querySelector<HTMLCanvasElement>('.chart canvas')!
    const ctx=canvas.getContext('2d')!
    let paints=0
    ctx.drawImage=new Proxy(ctx.drawImage,{apply(draw,self,args){paints++;return Reflect.apply(draw,self,args)}})
    const frames:number[]=[]
    let last=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
    const transforms=new Set<string>()
    const marker=document.querySelector<SVGSVGElement>('.chart-player')!
    while(frames.length<120){
      const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
      frames.push(now-last)
      last=now
      transforms.add(marker.style.transform)
    }
    return {fps:120000/frames.reduce((a,b)=>a+b),p95:frames.sort((a,b)=>a-b)[113],paints,positions:transforms.size}
  })
  await page.keyboard.up('w')
  console.log(metrics)
  expect(metrics.positions).toBeGreaterThan(60)
  expect(metrics.paints).toBe(0)
})
