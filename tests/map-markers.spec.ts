import {test,expect,type Page} from '@playwright/test'
import {sites} from '../src/landmarks/sites'
import {discoveries} from '../src/island/finds'
import {extent} from '../src/island/terrain'

const entries=[...sites,...discoveries]
async function ready(page:Page,site='river'){
  await page.goto('/?site='+site)
  await expect(page.locator('canvas[data-motion]')).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
}
async function open(page:Page){
  await page.keyboard.press('m')
  await expect(page.locator('.chart-level')).toHaveText('100%')
  await page.waitForTimeout(350)
}
async function verify(page:Page){
  const sheet=(await page.locator('.chart canvas').boundingBox())!
  const pins=page.locator('.chart-anchor')
  await expect(pins).toHaveCount(entries.length)
  const positions=await pins.evaluateAll(nodes=>nodes.map(n=>{
    const a=n.getBoundingClientRect(),b=n.querySelector('button')!.getBoundingClientRect()
    return {x:a.x,y:a.y,cx:b.x+b.width/2,cy:b.y+b.height/2}
  }))
  for(const [index,{x,z}] of entries.entries()){
    const p=positions[index]
    expect(p.x).toBeCloseTo(sheet.x+sheet.width*(.5+x/(2*extent)),1)
    expect(p.y).toBeCloseTo(sheet.y+sheet.height*(.5+z/(2*extent)),1)
    for(const other of positions.slice(index+1))
      expect(Math.hypot(other.cx-p.cx,other.cy-p.cy)).toBeGreaterThan(36)
  }
}
test('unidentified landmarks and optional hints preserve discovery state',async({page})=>{
  await ready(page)
  await open(page)
  const pins=page.locator('.chart-anchor button:visible')
  await expect(pins).toHaveCount(sites.length)
  await expect(page.locator('.chart')).not.toContainText(sites[0].name)
  await page.getByText('Show uncollected').click()
  await expect(pins).toHaveCount(entries.length)
  const unknown=page.getByRole('button',{name:'Uncollected note'})
  await unknown.hover()
  await expect(unknown.getByRole('tooltip')).toBeVisible()
  await page.screenshot({path:'screenshots/103-hints.png'})
  await unknown.click()
  await expect(page.locator('.chart-card')).toContainText('northeast')
  await page.keyboard.press('Escape')
  await expect(page.locator('.chart-card')).toHaveCount(0)
  await expect(page.locator('.chart')).toBeVisible()
  await page.getByText('Show uncollected').click()
  await expect(pins).toHaveCount(sites.length)
  expect(await page.evaluate(()=>localStorage.getItem('island.progress.v1'))).toBeNull()
})
test('all known markers align, separate and show their journal descriptions',async({page})=>{
  await page.addInitScript(ids=>localStorage.setItem('island.progress.v1',JSON.stringify(ids)),entries.map(e=>e.id))
  await ready(page)
  await open(page)
  await verify(page)
  for(const entry of entries){
    const button=page.getByRole('button',{name:entry.name,exact:true})
    await button.click({timeout:2500})
    await expect(page.locator('.chart-card')).toContainText('text' in entry?entry.text:entry.note)
    await expect(page.locator('.chart-card small')).toContainText('text' in entry?'Landmark':entry.id==='book'?'Note':'Collectible')
    await page.getByRole('button',{name:'Close details'}).click()
  }
  await page.getByRole('button',{name:sites[0].name}).click()
  await page.mouse.move(480,450)
  await page.screenshot({path:'screenshots/103-island.png'})
  await page.mouse.move(640,510)
  await page.mouse.wheel(0,-530)
  await page.waitForTimeout(600)
  await page.mouse.down()
  await page.mouse.move(740,420,{steps:14})
  await page.mouse.up()
  await page.waitForTimeout(160)
  await verify(page)
  await page.getByRole('button',{name:discoveries[0].name}).click()
  await page.screenshot({path:'screenshots/103-detail.png'})
  await page.keyboard.press('Home')
  await page.getByLabel('Close details').click()
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(650)
  await verify(page)
  await page.getByRole('button',{name:discoveries[2].name}).click()
  await page.screenshot({path:'screenshots/103-portrait.png'})
})
test('real pickup and landmark appear alongside the live player',async({page})=>{
  await ready(page,'sun')
  await open(page)
  await expect(page.getByRole('button',{name:sites[0].name})).toBeVisible()
  await expect(page.getByRole('button',{name:discoveries[0].name})).toHaveCount(0)
  await page.keyboard.press('m')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>document.querySelector('.interaction[data-active=true]')?.textContent?.includes('Sunkeeper'))
  await page.keyboard.up('w')
  await page.keyboard.press('e')
  await open(page)
  const item=page.getByRole('button',{name:discoveries[0].name})
  await expect(item).toBeVisible()
  await expect(page.locator('canvas[data-actor]')).toHaveAttribute('data-actor',/"gesture":""/)
  const player=page.locator('.chart-player')
  const pos=(await player.boundingBox())!
  for(const marker of [item,page.getByRole('button',{name:sites[0].name})]){
    const box=(await marker.boundingBox())!
    expect(Math.hypot(box.x+box.width/2-pos.x-pos.width/2,box.y+box.height/2-pos.y-pos.height/2)).toBeGreaterThan(34)
  }
  await item.click()
  await page.mouse.move(520,370)
  await page.screenshot({path:'screenshots/103-pickup.png'})
  await page.keyboard.down('s')
  await expect.poll(async()=> (await player.boundingBox())!.y).toBeGreaterThan(pos.y+3)
  await page.keyboard.up('s')
})

test('short landscape keyboard selection and dismissal',async({page})=>{
  await page.setViewportSize({width:740,height:350})
  await ready(page,'gate')
  await open(page)
  const gate=page.getByRole('button',{name:sites[0].name})
  await gate.focus()
  await expect(gate.getByRole('tooltip')).toBeVisible()
  await page.keyboard.press('Enter')
  const details=page.locator('.chart-card')
  await expect(details).toContainText(sites[0].text)
  await expect(page.getByLabel('Close details')).toBeInViewport({ratio:1})
  await page.screenshot({path:'screenshots/103-landscape.png'})
  await page.getByLabel('Close details').click()
  await expect(gate).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.chart')).toBeHidden()
})
