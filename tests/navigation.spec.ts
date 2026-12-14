import {test,expect} from '@playwright/test'
import {extent} from '../src/island/terrain'

test('world heading, orbit and live waypoint guidance',async({page})=>{
  test.setTimeout(110000)
  await page.goto('/')
  const game=page.locator('canvas[data-motion]')
  const motion=async()=>JSON.parse((await game.getAttribute('data-motion'))!)
  const compass=page.locator('.heading')
  const goal=page.locator('.navigation-goal')
  const key=page.keyboard
  await expect(game).toHaveAttribute('data-motion',/"grounded":true/,{timeout:30000})
  await expect(goal).toBeHidden()
  async function facing(label:string){
    await expect(compass).toHaveAttribute('aria-label','Facing '+label)
    const center=await compass.evaluate(el=>{
      const box=el.getBoundingClientRect()
      return [...el.querySelectorAll('span')].find(s=>Math.abs(s.getBoundingClientRect().left+28-box.x-box.width/2)<1)?.textContent
    })
    expect(center).toBe(label[0])
  }
  await facing('N 0°')
  await page.waitForTimeout(600)
  await page.screenshot({path:'screenshots/106-compass.png'})
  for(const [code,label] of [['d','E 90°'],['s','S 180°'],['a','W 270°'],['w','N 0°']]){
    await key.down(code)
    if(code==='d'){
      const samples=await page.evaluate(async()=>{
        const frames=[]
        const track=document.querySelector<HTMLElement>('.heading-track')!
        const game=document.querySelector<HTMLCanvasElement>('canvas[data-actor]')!
        for(let i=0;i<20;i++){
          await new Promise(requestAnimationFrame)
          const heading=JSON.parse(game.dataset.actor!).heading
          const angle=new DOMMatrix(track.style.transform).e/56*Math.PI/4
          frames.push({heading,error:1-Math.cos(heading-angle)})
        }
        return frames
      })
      expect(samples.some(s=>s.heading<-.05 && s.heading>-1.55)).toBe(true)
      expect(Math.max(...samples.map(s=>s.error))).toBeLessThan(.0001)
    }
    await facing(label)
    await key.up(code)
  }
  await page.waitForTimeout(500)
  await key.press('m')
  const sheet=page.locator('.chart canvas')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(450)
  const box=(await sheet.boundingBox())!
  const pixels=()=>sheet.evaluate((el:HTMLCanvasElement)=>el.toDataURL())
  const before=await pixels()
  await page.mouse.click(box.x+box.width*(.5+56/(2*extent)),box.y+box.height*(.5+62/(2*extent)))
  const target=page.locator('.chart-target strong')
  await expect(target).toBeVisible()
  expect(await pixels()===before).toBe(true)
  const initial=await target.innerText()
  await page.waitForTimeout(700)
  await key.press('m')
  await expect(goal).toHaveText(initial)
  async function verify(){
    const {x,z,heading,angle,distance}=await goal.evaluate(el=>{
      const canvas=document.querySelector<HTMLCanvasElement>('canvas[data-motion]')!
      const {x,z}=JSON.parse(canvas.dataset.motion!)
      const {heading}=JSON.parse(canvas.dataset.actor!)
      const m=new DOMMatrix(getComputedStyle(el.querySelector('svg')!).transform)
      return {x,z,heading,angle:Math.atan2(m.b,m.a),distance:parseInt(el.textContent!)}
    })
    expect(Math.cos(angle-heading-Math.atan2(56-x,z-62))).toBeGreaterThan(.999)
    expect(Math.abs(distance-Math.hypot(56-x,z-62))).toBeLessThan(1.5)
  }
  await verify()
  await key.down('w')
  await expect(game).toHaveAttribute('data-actor',/"state":"Walk"/)
  await expect(goal).not.toHaveText(initial)
  await page.waitForTimeout(800)
  await verify()
  const walking=await goal.innerText()
  await key.down('Shift')
  await expect(game).toHaveAttribute('data-actor',/"state":"Run"/)
  await page.waitForTimeout(1600)
  await verify()
  expect(await goal.innerText()).not.toBe(walking)
  await page.screenshot({path:'screenshots/106-running.png'})
  await key.up('w')
  await key.up('Shift')
  await page.waitForTimeout(650)
  await page.mouse.move(340,370)
  await page.mouse.down()
  await page.mouse.move(510,370,{steps:12})
  await page.mouse.up()
  await page.waitForTimeout(550)
  expect(Math.abs((await motion()).yaw)).toBeGreaterThan(.5)
  await facing('N 0°')
  await verify()
  await page.screenshot({path:'screenshots/106-orbit.png'})
  await key.down('d')
  await page.waitForTimeout(900)
  await key.up('d')
  await page.waitForTimeout(600)
  await verify()
  const latest=await goal.innerText()
  await key.press('m')
  await expect(target).toHaveText(latest)
  await expect(page.locator('.chart-player')).toBeVisible()
  await page.getByRole('button',{name:'Undiscovered landmark'}).first().click()
  await expect(page.locator('.chart-card')).toBeVisible()
  await key.press('Escape')
  await key.press('Escape')
  await expect(sheet).toHaveCount(0)
  for(const [width,height] of [[1280,720],[941,480],[881,420],[844,390],[780,390],[779,390],[667,375],[568,320],[545,360],[544,740],[390,844],[320,640]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(350)
    if(width===390 || width===844 || width===568)await page.screenshot({path:'screenshots/106-'+width+'.png'})
    const clashes=await page.evaluate(()=>{
      const hud=document.querySelector('.navigation')!.getBoundingClientRect()
      return [...document.querySelectorAll('header,aside,.links,.field-open,nav')].filter(el=>{
        const r=el.getBoundingClientRect()
        return r.left<hud.right && r.right>hud.left && r.top<hud.bottom && r.bottom>hud.top
      }).map(el=>el.tagName+' '+el.className)
    })
    expect.soft(clashes,'width '+width).toEqual([])
  }
  await page.setViewportSize({width:1280,height:720})
  await key.press('m')
  await page.getByRole('button',{name:'Clear waypoint'}).click()
  await key.press('Escape')
  await expect(goal).toBeHidden()
  await expect(compass).toBeVisible()
  await key.press('Space')
  await expect(game).toHaveAttribute('data-motion',/"grounded":false/)
})
