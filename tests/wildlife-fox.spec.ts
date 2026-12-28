import { test,expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { SkinnedMesh,Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FoxAsset } from '../src/wildlife/foxRendering'
import { disposeRig } from '../src/wildlife/rendering'

async function load(){
  const bytes=readFileSync('public/assets/wildlife/fox.glb')
  return new FoxAsset((await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')).scene)
}

test('fox skin, skeleton independence, LOD hysteresis and shared resource disposal',async()=>{
  const asset=await load()
  const a=asset.create(0),b=asset.create(1)
  const near=a.root.getObjectByName('NearFur') as SkinnedMesh
  const far=a.root.getObjectByName('FarFur') as SkinnedMesh
  expect(near.geometry).toBe((b.root.getObjectByName('NearFur') as SkinnedMesh).geometry)
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count/3)
  for(const bone of ['LEar','REar','Head','Brush','Middle','Tip','LFFoot','RHFoot']){
    expect(a.root.getObjectByName(bone)).not.toBe(b.root.getObjectByName(bone))
  }
  a.root.traverse(mesh=>{
    if(!(mesh instanceof SkinnedMesh))return
    const {skinWeight:w,skinIndex:j}=mesh.geometry.attributes
    for(let i=0;i<w.count;i++){
      if(Math.abs(w.getX(i)+w.getY(i)-1)>1e-5 || Math.max(j.getX(i),j.getY(i))>=mesh.skeleton.bones.length)
        throw Error('invalid fox skin')
    }
  })
  near.geometry.computeBoundingBox()
  const size=near.geometry.boundingBox!.getSize(new Vector3())
  expect(size.z).toBeCloseTo(1.04,1)
  expect(size.y).toBeCloseTo(.57,2)
  for(const [d,high] of [[16,true],[18,false],[16,false],[14,true]] as const){
    a.detail(d)
    expect(near.visible).toBe(high)
    expect(far.visible).toBe(!high)
  }
  let disposed=0
  near.geometry.addEventListener('dispose',()=>disposed++)
  disposeRig(a.root)
  disposeRig(b.root)
  expect(disposed).toBe(0)
  asset.dispose()
  expect(disposed).toBe(1)
})

test('all four fox gaits lift and plant paws through turns on a slope',async()=>{
  const asset=await load()
  const {root,animator}=asset.create(0)
  const height=(x:number,z:number)=>.1*x+.15*z
  const p={x:0,y:0,z:0,heading:0,speed:0,pitch:0,roll:0,distance:0}
  for(const speed of [.49,1.08,2.15,5.6]){
    p.speed=speed
    const counts=animator.legs.map(()=>({lift:0,planted:0}))
    const previous=animator.legs.map(()=>new Vector3())
    const stance=[false,false,false,false]
    const paw=new Vector3()
    let drift=0,error=0
    for(let i=0;i<180;i++){
      p.distance+=speed/60
      p.heading+=.006
      const s=Math.sin(p.heading),c=Math.cos(p.heading)
      p.x+=s*speed/60
      p.z+=c*speed/60
      p.y=height(p.x,p.z)
      p.pitch=Math.atan(.1*s+.15*c)
      p.roll=Math.atan(.1*c-.15*s)
      animator.update(p,height,1/60,speed<1?'stalk':speed>3?'flee':'patrol')
      animator.legs.forEach((leg,k)=>{
        leg.hoof.localToWorld(paw.set(0,-.02,0))
        if(leg.lift>.01)counts[k].lift++
        if(leg.lift<1e-6){
          error=Math.max(error,Math.abs(paw.y-height(paw.x,paw.z)))
          if(stance[k]){
            drift=Math.max(drift,previous[k].distanceTo(paw))
            counts[k].planted++
          }
        }
        stance[k]=leg.lift<1e-6
        previous[k].copy(paw)
      })
    }
    expect(error).toBeLessThan(.006)
    expect(drift).toBeLessThan(.005)
    for(const count of counts){
      expect(count.lift).toBeGreaterThan(5)
      expect(count.planted).toBeGreaterThan(5)
    }
  }
  disposeRig(root)
  asset.dispose()
})

test('coastal fox evades a sprint and recovers after player withdrawal',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:1120,height:630})
  await page.goto('/?site=coast&hour=6&still')
  const canvas=page.locator('canvas[data-foxes]')
  await expect(canvas).toHaveAttribute('data-foxes',/fox:0/,{timeout:25000})
  const read=async()=>JSON.parse(await canvas.getAttribute('data-foxes')??'[]')[0]
  await expect.poll(async()=>(await read()).state,{timeout:9000}).toBe('investigate')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await expect.poll(async()=>(await read()).gait,{timeout:8000,intervals:[100]}).toBe('sprint')
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await expect.poll(async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}').z).toBeGreaterThan(176)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=>(await read()).state,{timeout:12000,intervals:[150]}).toBe('recover')
  expect((await read()).distance).toBeGreaterThan(5)
  expect(errors).toEqual([])
})

test('pounce lifts the fox and lands at ground height before feeding',async()=>{
  const asset=await load()
  const {root,animator}=asset.create(0)
  const p={x:0,y:4,z:0,heading:0,speed:0,pitch:0,roll:0,distance:0}
  for(const phase of [0,.5,1]){
    animator.update(p,()=>4,.05,'pounce',0,phase)
    expect(root.position.y).toBeCloseTo(phase===.5?4.24:4)
    for(const leg of animator.legs)expect(leg.contact.y-leg.lift*root.scale.x).toBeCloseTo(phase===.5?4.27:4)
  }
  animator.update(p,()=>4,.05,'feed')
  expect(root.position.y).toBe(4)
  expect(root.getObjectByName('Jaw')!.rotation.x).toBeGreaterThan(0)
  disposeRig(root)
  asset.dispose()
})
