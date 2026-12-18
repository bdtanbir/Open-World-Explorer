import { test,expect } from '@playwright/test'

for(const [mode,states] of [
  ['branch',['takeoff','approach','flare','perched','prepare','takeoff','approach','grounded']],
  ['coast',['takeoff','climb','glide','powered','approach','flare','grounded']],
  ['abort',['approach','goAround','grounded']],
] as const){
  test('flight studio '+mode+' completes a continuous sortie in Chrome',async({page})=>{
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setViewportSize({width:1120,height:630})
    await page.goto('/?flight='+mode+'&site='+(mode==='coast'?'coast':'river')+'&hour=15&still')
    const canvas=page.locator('canvas[data-flight]')
    await expect(canvas).toHaveAttribute('data-flight',/state/,{timeout:30000})
    const read=async()=>JSON.parse(await canvas.getAttribute('data-flight')??'{}')
    for(const state of states){
      await expect.poll(async()=>(await read()).state,{timeout:12000,intervals:[60]}).toBe(state)
      if(state==='perched'||state==='grounded')expect((await read()).claims).toBe(1)
      if(state==='goAround')expect((await read()).claims).toBe(0)
    }
    if(mode==='coast'){
      const [x,,z]=(await read()).position
      expect(Math.hypot(x,z-180)).toBeGreaterThan(3)
    }
    expect((await read()).count).toBe(1)
    expect(errors).toEqual([])
  })
}

test('ordinary island loads Robins and Gulls without diagnostic fixtures or guides',async({page})=>{
  await page.goto('/?site=river&still')
  const canvas=page.locator('canvas[data-squirrels][data-wildlife]')
  await expect(canvas).toBeVisible({timeout:30000})
  await expect(canvas).toHaveAttribute('data-robins',/robin:/)
  await expect(canvas).toHaveAttribute('data-gulls',/\[/)
  expect(await canvas.getAttribute('data-flight')).toBeNull()
  expect(JSON.parse(await canvas.getAttribute('data-wildlife')??'{}').total).toBe(91)
  await expect(page.getByText(/Flight Studio/i)).toHaveCount(0)
  expect(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>
    /FlightStudio|flightFixtures/.test(e.name)))).toBe(false)
})

test('traffic studio activates 26 synthetic rigs without changing resident counts',async({page})=>{
  await page.goto('/?flight=traffic&site=coast&hour=15&still')
  const canvas=page.locator('canvas[data-flight]')
  await expect(canvas).toHaveAttribute('data-flight',/"count":26/,{timeout:30000})
  await expect.poll(async()=>JSON.parse(await canvas.getAttribute('data-flight')??'{}').claims,
    {timeout:12000}).toBe(0)
  expect(JSON.parse(await canvas.getAttribute('data-wildlife')??'{}').total).toBe(91)
})
