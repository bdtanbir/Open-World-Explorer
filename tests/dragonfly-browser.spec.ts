import { test,expect } from '@playwright/test'

test('river patrol, hunt, landing and walking player avoidance',async({browser})=>{
  test.setTimeout(110000)
  const size={width:1280,height:720},capture=process.env.DRAGONFLY_CAPTURE
  const context=await browser.newContext({viewport:size,recordVideo:capture?{dir:'tmp',size}:undefined})
  const page=await context.newPage()
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  try{
    await page.goto('/?site=dragonfly&dragonfly&hour=13')
    const canvas=page.locator('canvas[data-dragonfly]')
    await expect(canvas).toHaveAttribute('data-dragonfly',/perch/,{timeout:30000})
    const read=async()=>JSON.parse((await canvas.getAttribute('data-dragonfly'))!)
    const see=async(activity:string,name=activity)=>{
      await expect.poll(async()=>(await read()).activity,{intervals:[35],timeout:18000}).toBe(activity)
      if(capture)await page.screenshot({path:'screenshots/stage-11.18/'+name+'.png'})
    }
    await see('perch')
    await see('patrol')
    await see('hover')
    await see('hunt')
    await see('approach')
    await see('perch','landing')
    await page.keyboard.down('w')
    try{await see('escape')}finally{await page.keyboard.up('w')}
    await page.waitForTimeout(1100)
    await page.keyboard.press('0')
    await expect.poll(async()=>(await read()).tracking).toBe(false)
    await page.waitForTimeout(1200)
    if(capture)await page.screenshot({path:'screenshots/stage-11.18/player.png'})
    expect(errors).toEqual([])
  }finally{
    await context.close()
    if(capture)await page.video()!.saveAs('recordings/dragonfly-11.18.webm')
  }
})

test('night roost follows wind without active wingbeats',async({page})=>{
  await page.goto('/?site=dragonfly&dragonfly&hour=23')
  const canvas=page.locator('canvas[data-dragonfly]')
  await expect(canvas).toHaveAttribute('data-dragonfly',/roost/,{timeout:30000})
  const read=async()=>JSON.parse((await canvas.getAttribute('data-dragonfly'))!)
  const first=await read()
  await expect.poll(async()=>Math.abs((await read()).pose.x-first.pose.x)).toBeGreaterThan(.005)
  const after=await read()
  expect(after.activity).toBe('roost')
  expect(after.fore).toBeCloseTo(.09)
  expect(after.hind).toBeCloseTo(-.06)
  if(process.env.DRAGONFLY_CAPTURE)await page.screenshot({path:'screenshots/stage-11.18/roost.png'})
})
