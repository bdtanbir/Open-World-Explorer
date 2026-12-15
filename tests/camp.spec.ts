import {expect,test} from '@playwright/test'

for(const gait of ['walk','run'])test('Foxglove fire ring stops a '+gait+' and allows retreat',async({page})=>{
  await page.goto('/?site=camp')
  const game=page.locator('canvas[data-motion]')
  await expect(game).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
  const read=async()=>JSON.parse((await game.getAttribute('data-motion'))!)
  if(gait==='run')await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(async()=> (await read()).z).toBeLessThan(104.1)
  // Sample sustained pressure across many diagnostics, including the lateral
  // kicks that a single speed reading at the end of the approach can miss.
  await page.waitForTimeout(800)
  const samples=await game.evaluate(async canvas=>{
    const path:{x:number,z:number,speed:number}[]=[]
    for(let i=0;i<24;i++){
      await new Promise(resolve=>setTimeout(resolve,110))
      path.push(JSON.parse(canvas.dataset.motion!))
    }
    return path
  })
  await page.keyboard.up('w')
  if(gait==='run')await page.keyboard.up('Shift')
  expect(Math.max(...samples.map(p=>p.speed))).toBeLessThan(.4)
  for(const {x,z} of samples){
    expect(Math.abs(x-43.25)).toBeLessThan(.1)
    expect(z).toBeGreaterThan(103.8)
    expect(z).toBeLessThan(104.1)
  }
  await page.keyboard.down('s')
  await expect.poll(async()=> (await read()).z).toBeGreaterThan(107)
  await page.keyboard.up('s')
})
