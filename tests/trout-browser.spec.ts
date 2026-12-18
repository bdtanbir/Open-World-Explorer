import { test,expect } from '@playwright/test'

test('river trout swims upstream, rises and breaches in gameplay',async({browser})=>{
  test.setTimeout(180000)
  const size={width:960,height:540},capture=process.env.TROUT_CAPTURE
  const context=await browser.newContext({viewport:size,recordVideo:capture?{dir:'tmp',size}:undefined})
  const page=await context.newPage()
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const shot=async(name:string)=>{
    if(capture)await page.screenshot({path:'screenshots/stage-11.16/'+name+'.png'})
  }
  try{
    await page.goto('/?site=trout&trout&hour=13')
    const canvas=page.locator('canvas[data-trout]')
    const read=async()=>JSON.parse((await canvas.getAttribute('data-trout'))!)
    await expect(canvas).toHaveAttribute('data-trout',/school/,{timeout:30000})
    const start=await read()
    await expect.poll(async()=>(await read()).z,{timeout:30000}).toBeLessThan(start.z-.65)
    await shot('upstream')
    const wait=async(predicate:(v:Awaited<ReturnType<typeof read>>)=>boolean)=>{
      await expect.poll(async()=>predicate(await read()),{timeout:80000,intervals:[40]}).toBe(true)
      console.log(await read())
    }
    await wait(v=>v.activity==='rise'&&v.surface-v.y<.08)
    await shot('rise')
    await wait(v=>v.activity==='jump'&&v.y>.09)
    await shot('jump')
    await wait(v=>v.splashes>0)
    await shot('splash')
    await page.keyboard.press('9')
    await wait(v=>v.id==='trout:9'&&v.depth<.45&&v.y>v.bed+.16&&v.y<v.surface-.06)
    await shot('shallows')
    await page.keyboard.press('0')
    await page.keyboard.down('d')
    try{
      await expect.poll(async()=>(await read()).activity,{timeout:6500,intervals:[50]}).toBe('escape')
    }finally{
      await page.keyboard.up('d')
    }
    await shot('approach')
    expect(errors).toEqual([])
  }finally{
    console.log(errors)
    await context.close()
    if(capture)await page.video()!.saveAs('recordings/trout.webm')
  }
})
