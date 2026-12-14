import { test,expect } from '@playwright/test'
import { discoveries } from '../src/island/finds'

for(const item of discoveries)test('collect '+item.name,async({page})=>{
  await page.setViewportSize({width:1080,height:680})
  await page.addInitScript(()=>{
    const original=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration===1.4 && this.buffer.getChannelData(0).some(v=>v>.01))
        document.body.dataset.chimes=(document.body.dataset.chimes??'')+'!'
      original.apply(this,args)
    }
  })
  await page.goto('/?site='+item.id)
  const canvas=page.locator('canvas')
  const prompt=page.locator('.interaction[data-active=true]')
  await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
  await page.keyboard.press('h')
  await page.waitForTimeout(500)
  await expect(prompt.filter({hasText:item.name})).toHaveCount(0)
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(text=>document.querySelector('.interaction[data-active=true]')?.textContent?.includes(text),item.name,{timeout:4500})
  }finally{
    await page.keyboard.up('w')
  }
  await expect(prompt).toContainText('Collect')
  await page.waitForTimeout(750)
  await page.screenshot({path:'screenshots/93-'+item.id+'-prompt.png'})
  await page.keyboard.press('e')
  await expect(page.locator('.discovery')).toContainText(item.note)
  await page.waitForTimeout(380)
  await page.screenshot({path:'screenshots/93-'+item.id+'-found.png'})
  await page.waitForTimeout(650)
  await page.keyboard.press('e')
  await expect(prompt.filter({hasText:item.name})).toHaveCount(0)
  await expect(page.locator('body')).toHaveAttribute('data-chimes','!')
  await expect(page.locator('.discovery')).toHaveCount(0)
  if(item.id==='sun'){
    await page.reload()
    await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
    await page.keyboard.down('w')
    await page.waitForTimeout(820)
    await page.keyboard.up('w')
    await expect(prompt.filter({hasText:item.name})).toHaveCount(0)
  }
})

test('cave approach',async({page})=>{
  await page.goto('/?site=grotto')
  await expect(page.locator('canvas')).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
  await page.keyboard.down('w')
  const prompt=page.locator('.interaction[data-active=true]')
  await expect(prompt).toContainText('Study the crystals',{timeout:8000})
  await page.keyboard.up('w')
  await page.keyboard.press('e')
  await expect(prompt).toContainText('blue crystal')
})
