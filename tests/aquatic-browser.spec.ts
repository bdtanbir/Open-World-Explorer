import {test,expect} from '@playwright/test'

test('live lake probes cross the bank, dive, surface and leave fading wakes beside the player',async({browser})=>{
  test.setTimeout(120000)
  const size={width:1280,height:720}
  const capture=process.env.AQUATIC_CAPTURE
  const context=await browser.newContext({viewport:size,recordVideo:capture?{dir:'tmp',size}:undefined})
  const page=await context.newPage()
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const shot=async(name:string)=>{
    if(capture)await page.screenshot({path:'screenshots/stage-11.14/'+name+'.png'})
  }
  try{
    await page.goto('/?site=lake&hour=13&aquatic')
    const canvas=page.locator('canvas[data-aquatic]')
    await expect(canvas).toBeVisible({timeout:25000})
    const read=async()=>JSON.parse((await canvas.getAttribute('data-aquatic'))!)
    const state=async(name:string)=>expect.poll(async()=>(await read()).a.state,
      {intervals:[100],timeout:35000}).toBe(name)
    await state('land')
    await shot('bank')
    await page.keyboard.down('w')
    await state('wade')
    await page.keyboard.up('w')
    await shot('entry')
    await state('surface')
    await expect.poll(async()=>(await read()).b.depth,{timeout:15000}).toBeGreaterThan(.36)
    await expect.poll(async()=>(await read()).rings).toBeGreaterThan(1)
    await shot('swimming')
    await page.mouse.move(600,380)
    await page.mouse.wheel(0,-470)
    await expect.poll(async()=>(await read()).a.index,{timeout:25000}).toBe(2)
    await shot('wake')
    await expect.poll(async()=>(await read()).b.depth,{timeout:20000}).toBeLessThan(.23)
    await page.keyboard.down('s')
    await page.waitForTimeout(1000)
    await page.keyboard.up('s')
    await state('wade')
    await state('land')
    await shot('exit')
    expect(errors).toEqual([])
  }finally{
    await context.close()
    if(capture)await page.video()!.saveAs('tmp/aquatic.webm')
    if(errors.length)console.log(errors)
  }
})
