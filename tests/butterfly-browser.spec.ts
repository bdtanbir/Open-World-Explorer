import { test,expect } from '@playwright/test'

test('meadow butterfly feeds, flies, settles on grass and flees a walking player',async({browser})=>{
  test.setTimeout(100000)
  const size={width:1280,height:720},capture=process.env.BUTTERFLY_CAPTURE
  const context=await browser.newContext({viewport:size,recordVideo:capture?{dir:'tmp',size}:undefined})
  const page=await context.newPage()
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  try{
    await page.goto('/?site=butterfly&butterfly&hour=13')
    const canvas=page.locator('canvas[data-butterfly]')
    await expect(canvas).toHaveAttribute('data-butterfly',/nectar/,{timeout:30000})
    const read=async()=>JSON.parse((await canvas.getAttribute('data-butterfly'))!)
    const see=async(activity:string,name=activity)=>{
      await expect.poll(async()=>(await read()).activity,{intervals:[40],timeout:15000}).toBe(activity)
      if(capture)await page.screenshot({path:'screenshots/stage-11.17/'+name+'.png'})
    }
    await expect.poll(async()=>(await read()).probe).toBeGreaterThan(.8)
    await see('nectar')
    const first=await read()
    await see('flutter')
    await see('glide')
    await see('approach')
    await see('nectar','landing')
    expect(Math.abs((await read()).pose.z-first.pose.z)).toBeGreaterThan(.5)
    await see('rest')
    await page.keyboard.down('w')
    try{await see('escape')}finally{await page.keyboard.up('w')}
    await page.waitForTimeout(1100)
    await page.keyboard.press('0')
    await expect.poll(async()=>(await read()).tracking).toBe(false)
    if(capture){
      await page.waitForTimeout(1100)
      await page.screenshot({path:'screenshots/stage-11.17/player.png'})
    }
    expect(errors).toEqual([])
  }catch(e){
    console.log(errors,await page.locator('canvas').first().getAttribute('data-motion'))
    throw e
  }finally{
    await context.close()
    if(capture)await page.video()!.saveAs('recordings/butterfly-11.17.webm')
  }
})

test('nighttime visitors find folded wings on vegetation',async({page})=>{
  await page.goto('/?site=butterfly&butterfly&hour=23')
  const canvas=page.locator('canvas[data-butterfly]')
  await expect(canvas).toHaveAttribute('data-butterfly',/roost/,{timeout:30000})
  const read=async()=>JSON.parse((await canvas.getAttribute('data-butterfly'))!)
  const before=await read()
  await expect.poll(async()=>Math.abs((await read()).pose.x-before.pose.x)).toBeGreaterThan(.01)
  const after=await read()
  expect(after.activity).toBe('roost')
  expect(after.wing).toBeCloseTo(1.49)
  expect(after.probe).toBe(0)
  if(process.env.BUTTERFLY_CAPTURE)await page.screenshot({path:'screenshots/stage-11.17/roost.png'})
})
