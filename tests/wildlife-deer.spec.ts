import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Bone, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DeerAsset,disposeRig } from '../src/wildlife/rendering'
import type { GroundPose, Posture } from '../src/wildlife/animation'

async function load(){
  const bytes=readFileSync('public/assets/wildlife/roe.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  return new DeerAsset(scene)
}

function pose():GroundPose {
  return {x:0,y:0,z:0,heading:0,pitch:0,roll:0,speed:0,distance:0}
}
const flat=()=>0

test('weighted skin, scale, shared LOD geometry, independent joints and resource ownership',async()=>{
  const asset=await load()
  const buck=asset.create(0), doe=asset.create(1)
  const near=buck.root.getObjectByName('NearFur') as SkinnedMesh
  const far=buck.root.getObjectByName('FarFur') as SkinnedMesh
  const second=doe.root.getObjectByName('NearFur') as SkinnedMesh
  expect(near.skeleton.bones.length).toBe(24)
  expect(near.skeleton.bones.every(b=>b instanceof Bone)).toBe(true)
  expect(second.geometry).toBe(near.geometry)
  expect(second.skeleton.bones[0]).not.toBe(near.skeleton.bones[0])
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count/5)
  expect(near.visible && near.castShadow && !far.visible).toBe(true)
  buck.detail(30)
  expect(far.visible && !far.castShadow && !near.visible).toBe(true)
  const v=new Vector3()
  for(const mesh of [near,far]){
    const {skinIndex,skinWeight,position}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)
      if(Math.abs(sum-1)>1e-5 || Math.max(skinIndex.getX(i),skinIndex.getY(i))>=24) throw Error('invalid weight')
      mesh.getVertexPosition(i,v)
      if(!Number.isFinite(v.lengthSq())) throw Error('invalid vertex')
    }
  }
  near.geometry.computeBoundingBox()
  const box=near.geometry.boundingBox!
  expect(box.max.y).toBeCloseTo(1.22,1)
  expect(box.min.y).toBeCloseTo(0,3)
  expect(box.max.z-box.min.z).toBeCloseTo(1.14,1)
  expect(buck.animator.phase).not.toEqual(doe.animator.phase)
  let released=0
  near.geometry.addEventListener('dispose',()=>released++)
  disposeRig(buck.root)
  expect(released).toBe(0)
  disposeRig(doe.root)
  asset.dispose()
  expect(released).toBe(1)
})

test('stance anchors, turns and gait transitions on uneven ground',async()=>{
  const asset=await load()
  const {root,animator}=asset.create(0)
  const p=pose()
  const height=(x:number,z:number)=>.14*x+.1*z+.035*Math.sin(z*3)
  const hoof=new Vector3(),previous=animator.legs.map(()=>new Vector3())
  const stance=[false,false,false,false]
  let error=0, slide=0, maxFrame=0, planted=0, lifted=0
  for(let i=0;i<720;i++){
    const dt=1/60
    p.speed=Math.max(0,Math.min(3.7,(i-60)*dt,(620-i)*dt))
    p.heading+=dt*(i>300 && i<390?.72:0)
    p.distance+=p.speed*dt
    p.x+=Math.sin(p.heading)*p.speed*dt
    p.z+=Math.cos(p.heading)*p.speed*dt
    p.y=height(p.x,p.z)
    p.pitch=Math.atan(.14*Math.sin(p.heading)+(.1+.105*Math.cos(3*p.z))*Math.cos(p.heading))
    p.roll=Math.atan(.14*Math.cos(p.heading)-(.1+.105*Math.cos(3*p.z))*Math.sin(p.heading))
    animator.update(p,height,dt)
    for(const [j,leg] of animator.legs.entries()){
      hoof.set(0,-.055,0)
      leg.hoof.localToWorld(hoof)
      if(i)maxFrame=Math.max(maxFrame,previous[j].distanceTo(hoof))
      if(leg.lift<.00001){
        error=Math.max(error,Math.abs(hoof.y-height(hoof.x,hoof.z)))
        if(stance[j]) slide=Math.max(slide,hoof.distanceTo(previous[j]))
        planted++
      }else lifted++
      stance[j]=leg.lift<.00001
      previous[j].copy(hoof)
    }
  }
  console.log({error,slide,maxFrame,planted,lifted})
  expect(error).toBeLessThan(.012)
  expect(slide).toBeLessThan(.008)
  expect(maxFrame).toBeLessThan(.19)
  expect(planted).toBeGreaterThan(500)
  expect(lifted).toBeGreaterThan(500)
  disposeRig(root)
  asset.dispose()
})

test('idle breathing and controlled posture changes remain continuous',async()=>{
  const asset=await load()
  const {root,animator}=asset.create(1)
  const head=root.getObjectByName('Poll')!
  const chest=root.getObjectByName('Chest')!
  const ear=root.getObjectByName('REar')!
  const p=pose(),last=new Vector3(),next=new Vector3()
  const poses:Posture[]=['stand','alert','graze','drink','stand','rest','sleep','stand']
  const lengths=new Set<number>(), angles=new Set<number>()
  for(const state of poses) {
    for(let i=0;i<140;i++){
      animator.update(p,flat,1/60,state)
      head.getWorldPosition(next)
      if (last.length() && next.distanceTo(last)>.07) throw Error('abrupt posture change')
      if(!Number.isFinite(next.lengthSq())) throw Error('invalid transform')
      last.copy(next)
      lengths.add(chest.scale.x)
      angles.add(ear.rotation.x)
    }
    const muzzle=head.localToWorld(new Vector3(0,-.07,.21)).y
    if(state==='drink') expect(head.localToWorld(new Vector3(0,-.07,.21)).z).toBeGreaterThan(.7)
    if(state==='sleep') expect(muzzle).toBeLessThan(.3)
    if(state==='graze'||state==='drink') expect(Math.abs(muzzle)).toBeLessThan(.055)
    if(state==='stand') expect(muzzle).toBeGreaterThan(.75)
    if(state==='rest') expect(muzzle).toBeLessThan(.58)
  }
  expect(lengths.size).toBeGreaterThan(100)
  expect(angles.size).toBeGreaterThan(100)
  disposeRig(root)
  asset.dispose()
})

test('the island renders independent deer and follows movement through a camp approach',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  await page.setViewportSize({width:1100,height:640})
  await page.goto('/?site=camp&hour=14')
  const canvas=page.locator('canvas[data-deer]')
  await expect(canvas).toHaveAttribute('data-deer',/deer:4/,{timeout:25000})
  const read=async()=>JSON.parse(await canvas.getAttribute('data-deer')??'[]') as
    {id:string,distance:number,phase:number,speed:number,y:number,heading:number,hooves:number[]}[]
  const first=await read()
  const buck=first.find(a=>a.id==='deer:4')!
  const doe=first.find(a=>a.id==='deer:5')!
  expect(buck.phase).not.toBe(doe.phase)
  await page.mouse.move(500,315)
  await page.mouse.down()
  await page.mouse.move(986,303,{steps:12})
  await page.mouse.up()
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}').z,{timeout:9000}).toBeGreaterThan(123)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await expect.poll(async()=> (await read()).find(a=>a.id===buck.id)?.distance,{timeout:8000}).toBeGreaterThan(buck.distance+.6)
  const current=await read()
  await expect.poll(async()=> (await read()).some(a=>a.hooves.some(h=>h>.001))).toBe(true)
  expect(current.every(a=>Number.isFinite(a.y+a.heading+a.speed+a.phase))).toBe(true)
  expect(new Set(current.map(a=>a.id)).size).toBe(current.length)
  expect(errors).toEqual([])
})
