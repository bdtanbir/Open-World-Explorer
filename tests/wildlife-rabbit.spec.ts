import { test,expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { SkinnedMesh,Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RabbitAsset } from '../src/wildlife/rabbitRendering'
import { disposeRig } from '../src/wildlife/rendering'

async function load(){
  const bytes=readFileSync('public/assets/wildlife/rabbit.glb')
  const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  return new RabbitAsset(gltf.scene)
}

test('rabbit rig, coat ownership, independent ears and level of detail',async()=>{
  const asset=await load()
  const a=asset.create(0),b=asset.create(1)
  const near=a.root.getObjectByName('NearFur') as SkinnedMesh
  const far=a.root.getObjectByName('FarFur') as SkinnedMesh
  expect(near.geometry).toBe((b.root.getObjectByName('NearFur') as SkinnedMesh).geometry)
  expect(near.skeleton.bones.length).toBe(17)
  expect(a.root.getObjectByName('LEar')).not.toBe(b.root.getObjectByName('LEar'))
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count/4)
  for(const mesh of [near,far]){
    const {skinWeight:w,skinIndex:j}=mesh.geometry.attributes
    for(let i=0;i<w.count;i++){
      if(Math.abs(w.getX(i)+w.getY(i)-1)>1e-5 || Math.max(j.getX(i),j.getY(i))>=17)
        throw Error('invalid rabbit skin')
    }
  }
  near.geometry.computeBoundingBox()
  const size=near.geometry.boundingBox!.getSize(new Vector3())
  expect(size.z).toBeGreaterThan(.35)
  expect(size.z).toBeLessThan(.46)
  expect(size.y).toBeCloseTo(.32,2)
  a.detail(16)
  expect(far.visible && !near.visible && !far.castShadow).toBe(true)
  let released=0
  near.geometry.addEventListener('dispose',()=>released++)
  disposeRig(a.root)
  disposeRig(b.root)
  expect(released).toBe(0)
  asset.dispose()
  expect(released).toBe(1)
})

test('planted feet remain grounded through feeding and rest, then lift and land',async()=>{
  const asset=await load()
  const {root,animator}=asset.create(0)
  const p={x:0,y:0,z:0,heading:0,speed:1.4,pitch:0,roll:0,distance:0}
  const paw=new Vector3()
  for(const state of ['idle','rest','forage','alert','freeze','recover'] as const){
    for(let i=0;i<50;i++)animator.update(p,0,state,.02)
    for(const [name,y] of [['LWrist',.02],['RFoot',.02]] as const){
      root.getObjectByName(name)!.getWorldPosition(paw)
      expect(paw.y/root.scale.x).toBeCloseTo(y,3)
    }
  }
  animator.update(p,.5,'explore',.05)
  expect(root.position.y).toBeGreaterThan(.065)
  animator.update(p,1,'explore',.05)
  expect(root.position.y).toBe(0)
  disposeRig(root)
  asset.dispose()
})

test('gate rabbits scatter and recover after a player sprints into the clearing',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:1120,height:630})
  await page.goto('/?site=gate&hour=14&still')
  const canvas=page.locator('canvas[data-rabbits]')
  await expect(canvas).toHaveAttribute('data-rabbits',/rabbit:11/,{timeout:25000})
  const read=async()=>JSON.parse(await canvas.getAttribute('data-rabbits')??'[]') as
    {id:string,state:string,distance:number}[]
  const before=await read()
  await page.mouse.move(480,315)
  await page.mouse.down()
  await page.mouse.move(879,292,{steps:12})
  await page.mouse.up()
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(async()=> (await read()).filter(a=>a.state==='flee').length,
    {timeout:7000,intervals:[100]}).toBeGreaterThanOrEqual(2)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await expect.poll(async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}').z).toBeLessThan(139)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=> (await read()).filter(a=>a.state==='recover').length,
    {timeout:9000,intervals:[100]}).toBeGreaterThan(0)
  const after=await read()
  expect(after.filter(a=>a.distance>(before.find(b=>b.id===a.id)?.distance??Infinity)+1).length).toBeGreaterThanOrEqual(2)
  expect(errors).toEqual([])
})
