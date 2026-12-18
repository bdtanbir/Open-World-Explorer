import { test,expect } from '@playwright/test'

test('northern colony forages, escapes a running player and returns to shore',async({browser})=>{
  test.setTimeout(150000)
  const size={width:1280,height:720}
  const capture=process.env.GULL_CAPTURE
  const context=await browser.newContext({viewport:size,recordVideo:capture?{dir:'tmp',size}:undefined})
  const page=await context.newPage()
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const shot=async(name:string)=>{
    if(capture)await page.screenshot({path:'screenshots/stage-11.13/'+name+'.png'})
  }
  try{
    await page.goto('/?site=gulls&hour=15&still')
    const canvas=page.locator('canvas[data-gulls]')
    await expect(canvas).toHaveAttribute('data-gulls',/gull:7/,{timeout:30000})
    type Bird={id:string,flight:string,state:string,threatened:boolean,spread:number,bank:number}
    const read=async():Promise<Bird[]>=>JSON.parse(await canvas.getAttribute('data-gulls')??'[]')
    const see=async(predicate:(bird:Bird)=>boolean,timeout=18000)=>
      expect.poll(async()=>(await read()).some(predicate),{timeout,intervals:[120]}).toBeTruthy()
    await page.mouse.move(650,350)
    await page.mouse.wheel(0,-550)
    await see(b=>b.state==='forage')
    await shot('shore')
    await page.keyboard.down('Shift')
    await page.keyboard.down('w')
    await see(b=>b.threatened)
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
    await see(b=>b.threatened&&b.spread>.35)
    await shot('launch')
    await page.mouse.down()
    await page.mouse.move(650,278,{steps:5})
    await page.mouse.up()
    await page.mouse.wheel(0,1200)
    await see(b=>b.flight==='glide')
    await shot('glide')
    await page.keyboard.down('s')
    await page.waitForTimeout(1700)
    await page.keyboard.up('s')
    await page.mouse.down()
    await page.mouse.move(655,334,{steps:5})
    await page.mouse.up()
    const approaching=new Set<string>()
    const approached=(b:Bird)=>{
      if(b.flight==='approach')approaching.add(b.id)
      return approaching.size>0
    }
    await see(approached,60000)
    await shot('approach')
    await see(b=>{
      approached(b)
      return approaching.has(b.id) && ['grounded','perched'].includes(b.flight) && b.spread<.1
    },40000)
    await shot('return')
    expect(errors).toEqual([])
  }finally{
    await context.close()
    if(capture)await page.video()!.saveAs('recordings/gulls-11.13.webm')
  }
})
