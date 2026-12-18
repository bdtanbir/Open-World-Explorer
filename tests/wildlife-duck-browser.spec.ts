import {test,expect} from '@playwright/test'

test('eastern lake flock walks ashore, returns, flushes and splashes down in gameplay',async({browser})=>{
  test.setTimeout(160000)
  const size={width:1280,height:720}
  const capture=process.env.DUCK_CAPTURE
  const context=await browser.newContext({viewport:size,recordVideo:capture?{dir:'tmp',size}:undefined})
  const page=await context.newPage()
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const shot=async(name:string)=>{
    if(capture)await page.screenshot({path:'screenshots/stage-11.15/'+name+'.png'})
  }
  try{
    await page.goto('/?site=ducks&hour=14')
    const canvas=page.locator('canvas[data-ducks]')
    await expect(canvas).toHaveAttribute('data-ducks',/duck:2/,{timeout:25000})
    type Duck={id:string,flight:string,medium:string,state:string,threatened:boolean,spread:number,splashes:number}
    const read=async():Promise<Duck[]>=>JSON.parse((await canvas.getAttribute('data-ducks'))!)
    const see=async(predicate:(b:Duck)=>boolean,timeout=30000)=>{
      let match:Duck|undefined
      await expect.poll(async()=>{
        match=(await read()).find(predicate)
        return !!match
      },{timeout,intervals:[100]}).toBe(true)
      return match!
    }
    await page.mouse.move(610,350)
    await page.mouse.wheel(0,-500)
    await see(b=>b.medium==='surface')
    await shot('flock')
    const visitor=await see(b=>b.medium==='wade')
    await shot('shore')
    await see(b=>b.id===visitor.id&&b.medium==='land'&&b.state==='feed')
    await shot('feeding')
    await see(b=>b.id===visitor.id&&b.medium==='surface'&&b.state==='return')
    await shot('swim')
    await page.keyboard.down('Shift')
    await page.keyboard.down('w')
    const fleeing=await see(b=>b.threatened&&b.flight==='prepare',12000)
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
    await see(b=>b.id===fleeing.id&&b.spread>.25)
    await shot('launch')
    await page.mouse.down()
    await page.mouse.move(610,286,{steps:5})
    await page.mouse.up()
    await page.mouse.wheel(0,950)
    await see(b=>b.id===fleeing.id&&b.spread>.9&&['climb','glide','powered'].includes(b.flight))
    await shot('flight')
    await page.keyboard.down('s')
    await page.waitForTimeout(1800)
    await page.keyboard.up('s')
    await page.mouse.down()
    await page.mouse.move(610,332,{steps:5})
    await page.mouse.up()
    await see(b=>b.id===fleeing.id&&b.flight==='flare',60000)
    await shot('landing')
    await see(b=>b.id===fleeing.id&&b.splashes>0&&b.medium==='surface')
    await shot('splash')
    await see(b=>b.id===fleeing.id&&b.state==='float'&&b.spread<.01)
    expect(errors).toEqual([])
  }catch(error){
    console.log(errors,await page.locator('canvas').first().getAttribute('data-ducks'))
    throw error
  }finally{
    await context.close()
    if(capture)await page.video()!.saveAs('tmp/duck.webm')
  }
})
