import {test,expect} from '@playwright/test'

for(const [site,name,phase] of [
  ['book','Journal','Read'],['sun','Seal','Inspect'],['gate','Trace the carving','Examine'],
  ['crystal','Prism','Inspect'],['star','Pendant','Inspect'],['chest','Strongbox','Inspect'],
]){
  test(site+' gesture and return to movement',async({page})=>{
    await page.setViewportSize({width:1080,height:680})
    await page.addInitScript(()=>{
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration===1.4){
          document.body.dataset.pickups=(document.body.dataset.pickups??'')+'!'
        }
        start.apply(this,args)
      }
    })
    await page.goto('/?site='+site)
    const canvas=page.locator('canvas')
    await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
    await page.keyboard.press('h')
    await page.keyboard.down('w')
    await expect(page.locator('.interaction[data-active=true]')).toContainText(name,{timeout:9500})
    await page.keyboard.up('w')
    await page.waitForTimeout(300)
    await page.mouse.wheel(0,-500)
    await page.keyboard.press('e')
    await page.waitForTimeout(90)
    await page.mouse.move(720,350)
    await page.mouse.down()
    const orbit=site==='crystal' ? 622 : site==='book' ? 548 : 430
    await page.mouse.move(orbit,site==='crystal' ? 487 : 350,{steps:6})
    await page.mouse.up()
    const pose=(value:string)=>expect(canvas).toHaveAttribute('data-actor',new RegExp('"gesture":"'+value+'"'))
    if(site!=='gate'){
      await pose('Reach')
      await expect(page.locator('.discovery')).toHaveCount(0)
      await page.keyboard.press('Space')
      await page.keyboard.press('e')
      await expect(page.locator('.discovery')).toContainText(name)
      await page.screenshot({path:'screenshots/94-'+site+'-grip.png'})
    }
    await pose(phase)
    await page.waitForTimeout(220)
    await page.screenshot({path:'screenshots/94-'+site+'.png'})
    if(site!=='gate'){
      const actor=JSON.parse((await canvas.getAttribute('data-actor'))!)
      await expect(page.locator('body')).toHaveAttribute('data-pickups','!')
      expect(actor.gesture).toBe(phase)
      expect(actor.gripError).toBeLessThan(.04)
      await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/)
    }
    await pose('')
    await page.keyboard.down('s')
    await expect(canvas).toHaveAttribute('data-actor',/"state":"Walk"/)
    await page.keyboard.up('s')
  })
}
