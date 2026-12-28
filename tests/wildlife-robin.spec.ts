import { test,expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Group,SkinnedMesh,Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { generateTerrain } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { createHabitat } from '../src/wildlife/habitat'
import { Population,distribute } from '../src/wildlife/population'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'
import { robinProfile } from '../src/wildlife/robinBehavior'
import { RobinAsset,robinGroup } from '../src/wildlife/robinRendering'
import { disposeRig } from '../src/wildlife/rendering'
import { distanceSq } from '../src/wildlife/spatial'

const {height}=generateTerrain()
const {solids}=scenery(height)
const sample=createHabitat(height,solids)
const residents=distribute(sample,11107).filter(a=>a.species==='robin')

function setup(index=5,hour=7){
  const src=residents[index]
  const animal={...src,position:{...src.position}}
  const player=createPlayerSnapshot()
  player.position={...animal.position,z:animal.position.z-16}
  const manager=new WildlifeSimulation(player,sample)
  const world={height,sample,structure:()=>false,visible:()=>true}
  const population=new Population(manager,[animal],world,()=>hour,solids)
  const refresh=()=>population.refresh(player.position,()=>false)
  refresh()
  const bird=animal.robin!
  function run(n=1,hz=20){
    for(let i=0;i<n;i++){
      manager.advance(1/hz)
      manager.updateVisuals()
    }
  }
  function until(state:string){
    for(let i=0;i<800 && bird.state!==state;i++)run()
    expect(bird.state).toBe(state)
  }
  return {animal,bird,world,player,population,refresh,run,until,setHour:(h:number)=>hour=h}
}

async function load(){
  const buffer=Uint8Array.from(readFileSync('public/assets/wildlife/robin.glb')).buffer
  return new RobinAsset((await new GLTFLoader().parseAsync(buffer,'')).scene)
}

test('Robin GLB has a scaled orange breast, articulated wings, isolated poses and shared detail meshes',async()=>{
  const asset=await load(),a=asset.create(0),b=asset.create(1)
  const mesh=a.root.getObjectByName('NearFur') as SkinnedMesh
  const far=a.root.getObjectByName('FarFur') as SkinnedMesh
  expect(mesh.geometry).toBe((b.root.getObjectByName('NearFur') as SkinnedMesh).geometry)
  expect(far.geometry.index!.count).toBeLessThan(mesh.geometry.index!.count/5)
  mesh.geometry.computeBoundingBox()
  const size=mesh.geometry.boundingBox!.getSize(new Vector3())
  expect(size.z).toBeCloseTo(.15,2)
  expect(size.x).toBeCloseTo(.23,1)
  const c=mesh.geometry.attributes.color
  let orange=0
  for(let i=0;i<c.count;i++)if(c.getX(i)>.55&&c.getY(i)<.4&&c.getZ(i)<.12)orange++
  expect(orange).toBeGreaterThan(100)
  a.root.traverse(part=>{
    if(!(part instanceof SkinnedMesh))return
    const {skinWeight:w,skinIndex:j}=part.geometry.attributes
    for(let i=0;i<w.count;i++){
      if(Math.abs(w.getX(i)+w.getY(i)-1)>1e-5 || Math.max(j.getX(i),j.getY(i))>=part.skeleton.bones.length)
        throw Error('Invalid skin')
    }
  })
  const {run,bird,until}=setup()
  until('approach')
  const wing=a.root.getObjectByName('LTip')!
  const other=b.root.getObjectByName('LTip')!
  const bind=other.quaternion.clone()
  a.animator.update(bird,.1,3)
  const q=wing.quaternion.clone()
  run(1)
  a.animator.update(bird,.05,3)
  expect(wing.quaternion.angleTo(q)).toBeGreaterThan(.01)
  expect(other.quaternion.equals(bind)).toBeTruthy()
  a.animator.update(bird,.1,12)
  expect(far.visible && !mesh.visible).toBeTruthy()
  until('sing')
  const bill=a.root.getObjectByName('Mandible')!,head=a.root.getObjectByName('Head')!
  let peak=0
  for(let i=0;i<60;i++){
    a.animator.update(bird,1/60,4)
    peak=Math.max(peak,bill.rotation.x)
  }
  expect(peak).toBeGreaterThan(.16)
  expect(head.rotation.x).toBeLessThan(-.2)
  expect(mesh.visible).toBeTruthy()
  let disposed=0
  mesh.geometry.addEventListener('dispose',()=>disposed++)
  disposeRig(a.root)
  disposeRig(b.root)
  expect(disposed).toBe(0)
  asset.dispose()
  expect(disposed).toBe(1)
})

test('all seeded Robins fly to woodland branches, fold their wings and return to dry ground',()=>{
  expect(residents).toHaveLength(18)
  for(const [i] of residents.entries()){
    const {bird,run,animal,population}=setup(i)
    const history=new Set<string>()
    let returned=false,folded=false
    const prev=new Vector3().copy(animal.position)
    for(let j=0;j<1800;j++){
      run()
      history.add(bird.state)
      if(prev.distanceTo(animal.position)>.32)throw Error('position discontinuity '+animal.id)
      prev.copy(animal.position)
      if(bird.perched){
        if(!bird.contact?.branch || distanceSq(bird.contact.point,animal.home)>animal.home.radius**2)
          throw Error('invalid perch')
        if(bird.pose.spread===0)folded=true
      }
      if(folded&&bird.pose.state==='grounded'&&bird.activity!=='flight'){
        expect(sample(animal.position.x,animal.position.z)!.suitable).toBeTruthy()
        returned=true
        break
      }
    }
    expect([...history],animal.id).toEqual(expect.arrayContaining(['takeoff','approach','flare','land']))
    expect(returned,animal.id).toBeTruthy()
    population.dispose()
  }
})

test('hopping, pecking and airborne motion remain consistent across display rates',()=>{
  function trace(hz:number){
    const {bird,run}=setup()
    let lift=0
    const states=new Set<string>()
    const samples=Array.from({length:120},()=>{
      run(hz/10,hz)
      states.add(bird.state)
      const p=bird.pose.position
      if(bird.state==='hop')lift=Math.max(lift,p.y-height(p.x,p.z))
      return [bird.state,...p.toArray().map(n=>n.toFixed(5))]
    })
    expect(lift).toBeGreaterThan(.095)
    expect([...states]).toEqual(expect.arrayContaining(['forage','pause','sing','approach']))
    return samples
  }
  expect(trace(30)).toEqual(trace(60))
  expect(trace(120)).toEqual(trace(60))
})

test('dawn encourages song, daytime retains foraging and night settles on a perch',()=>{
  const stats=(hour:number)=>{
    const {bird,run}=setup(5,hour)
    let song=0,food=0,rest=0
    for(let i=0;i<3000;i++){
      run()
      if(bird.singing)song++
      if(bird.state==='forage')food++
      if(bird.state==='rest'&&bird.perched)rest++
    }
    return {song,food,rest}
  }
  const dawn=stats(6),day=stats(12),night=stats(23)
  expect(dawn.song).toBeGreaterThan(day.song)
  expect(day.food).toBeGreaterThan(0)
  expect(night.rest).toBeGreaterThan(2200)
  expect(night.song).toBe(0)
})

test('occlusion reduces awareness, close footsteps trigger escape and withdrawal permits recovery',()=>{
  const {world,bird,animal,player,run,until}=setup()
  player.position.z=animal.position.z-4
  world.visible=()=>false
  run(7)
  expect(bird.threatened).toBe(false)
  player.speed=6
  run(6)
  expect(bird.threatened).toBeTruthy()
  until('takeoff')
  const launch={...animal.position}
  player.position.z-=14
  player.speed=0
  until('perched')
  expect(animal.position.y).toBeGreaterThan(launch.y+1)
  run(55)
  expect(bird.threatened).toBeFalsy()
})

test('activation preserves perched contact, resumes suspended flight and releases all resources',async()=>{
  const {animal,bird,player,until,refresh,run,population}=setup()
  const scene=new Group()
  const group=robinGroup(await load(),population,scene)
  for(const state of ['approach','sing']){
    until(state)
    group.update(.1,player.position)
    expect(group.diagnostics()).toHaveLength(1)
    const before={...animal.position}
    player.position.z-=120
    refresh()
    run(120)
    group.update(.1,player.position)
    expect(group.diagnostics()).toHaveLength(0)
    expect(animal.position).toEqual(before)
    player.position.z+=120
    refresh()
    run(2)
    expect(animal.robin).toBe(bird)
    expect(distanceSq(animal.position,before)).toBeLessThan(.2)
  }
  group.dispose()
  population.dispose()
  expect(scene.children).toHaveLength(0)
  expect(animal.robin).toBeUndefined()
})

test('coastal Robin sings on a branch and escapes a sprinting player in Chrome',async({page})=>{
  test.setTimeout(75000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:1120,height:630})
  await page.goto('/?site=coast&hour=7&still')
  const canvas=page.locator('canvas[data-robins]')
  await expect(canvas).toHaveAttribute('data-robins',/robin:5/,{timeout:30000})
  const read=async()=>JSON.parse(await canvas.getAttribute('data-robins')??'[]')
    .find((b:{id:string})=>b.id==='robin:5')
  const z=async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}').z
  // The coastal fox sends this robin to a more distant branch. Keep the
  // perch within the camera's 27 m branch visibility range.
  await page.mouse.move(520,315)
  await page.mouse.wheel(0,-500)
  await page.mouse.down()
  await page.mouse.move(573,305,{steps:6})
  await page.mouse.up()
  await expect.poll(async()=>(await read())?.state,{timeout:17000}).toBe('sing')
  const perched=await read()
  expect(perched.perched).toBeTruthy()
  expect(perched.spread).toBeLessThan(.1)
  await expect.poll(async()=>(await read())?.flight,{timeout:16000}).toBe('grounded')
  const ground=await read()
  // The flight can end uphill of the perch. Check the feet against the
  // terrain at the landing point instead of assuming a fixed altitude drop.
  expect(perched.y-height(perched.x,perched.z)).toBeGreaterThan(1)
  expect(Math.abs(ground.y-height(ground.x,ground.z)-robinProfile.footDrop)).toBeLessThan(.01)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(async()=>{
    const b=await read()
    return b?.threatened && b.spread>.35
  },{timeout:6500,intervals:[90]}).toBeTruthy()
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await expect.poll(z,{timeout:6000,intervals:[100]}).toBeGreaterThan(175)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=>{
    const b=await read()
    return b?.perched && !b.threatened
  },{timeout:12000}).toBeTruthy()
  expect(errors).toEqual([])
})

test('distant robin follows flight between joint samples without accumulating head rotations',async()=>{
  const {bird,population,until,run}=setup()
  until('takeoff')
  const asset=await load()
  const {root,animator}=asset.create(0)
  animator.update(bird,.1,22)
  const head=root.getObjectByName('Head')!
  const rotation=head.quaternion.clone()
  const start=root.position.clone()
  run(2)
  expect(start.distanceTo(bird.pose.position)).toBeGreaterThan(0)
  animator.update(bird,1/60,22)
  expect(root.position.distanceTo(bird.pose.position)).toBeLessThan(1e-6)
  expect(head.quaternion.equals(rotation)).toBe(true)
  disposeRig(root)
  asset.dispose()
  population.dispose()
})
