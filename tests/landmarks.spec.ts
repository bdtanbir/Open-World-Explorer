import { expect,test } from '@playwright/test'
import { MeshStandardMaterial, DoubleSide, Mesh, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, Raycaster, Vector3 } from 'three'
import { Workshop } from '../src/landmarks/workshop'
import { spire } from '../src/landmarks/trail'
import { sites } from '../src/landmarks/sites'

for(const site of sites){
  test(site.name+' can be approached, inspected and left',async({page})=>{
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.setViewportSize({width:960,height:600})
    await page.goto('/?site='+site.id)
    const canvas=page.locator('canvas')
    const read=async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}')
    await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:20000})
    await expect(page.locator('.location-name')).toHaveText(site.name)
    const prompt=page.locator('.interaction[data-active="true"]')
    await expect(prompt).toHaveCount(0)
    await page.screenshot({path:'screenshots/92-'+site.id+'-arrival.png'})
    await page.keyboard.down('w')
    await expect(prompt).toContainText(site.name,{timeout:9500})
    await page.keyboard.up('w')
    await expect(prompt).toContainText(site.verb)
    await page.keyboard.press('e')
    await expect(prompt).toContainText(site.text)
    await page.waitForTimeout(230)
    await page.screenshot({path:'screenshots/92-'+site.id+'-response.png'})
    await page.keyboard.press('Escape')
    await expect(prompt).toContainText(site.verb)
    await page.keyboard.down('w')
    if(site.id==='spire'){
      // Rapier slides along the round plinth. Check radial clearance throughout,
      // including the closest point, instead of assuming zero tangential speed.
      let closest=Infinity
      for(let i=0;i<18;i++){
        await page.waitForTimeout(75)
        const {x,z}=await read()
        closest=Math.min(closest,Math.hypot(x-site.x,z-site.z))
      }
      expect(closest).toBeGreaterThan(.98)
      expect(closest).toBeLessThan(1.25)
    }else{
      await page.waitForTimeout(1450)
      const {speed,z}=await read()
      expect(z).toBeGreaterThan(site.z+(site.id==='grotto'?-2.3:0))
      expect(speed).toBeLessThan(.4)
    }
    const at=await read()
    await page.keyboard.up('w')
    await page.keyboard.down('s')
    await expect.poll(async()=> (await read()).z,{timeout:6500}).toBeGreaterThan(at.z+3.2)
    await page.keyboard.up('s')
    await expect(prompt).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('the lookout camera sweep encounters the outer brass ring before the pivot',()=>{
  const site=sites.find(site=>site.id==='spire')!
  const finish=new MeshStandardMaterial()
  const b=new Workshop(site,()=>0,{stone:finish,wood:finish,metal:finish,cloth:finish,leaf:finish})
  spire(b)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(b.structure,3))
  const material=new MeshBasicMaterial({side:DoubleSide})
  const ray=new Raycaster(new Vector3(.4,2.12,2),new Vector3(0,0,-1))
  const [hit]=ray.intersectObject(new Mesh(geometry,material))
  expect(hit?.point.z).toBeGreaterThan(.8)
  finish.dispose()
  geometry.dispose()
  material.dispose()
})
