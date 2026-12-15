import { test,expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { SkinnedMesh,Vector3,Group } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { generateTerrain } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { createHabitat } from '../src/wildlife/habitat'
import { Population,distribute } from '../src/wildlife/population'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'
import { distanceSq } from '../src/wildlife/spatial'
import { SquirrelAsset,squirrelGroup } from '../src/wildlife/squirrelRendering'
import { disposeRig } from '../src/wildlife/rendering'
import { climbSites } from '../src/wildlife/squirrelClimb'

const {height}=generateTerrain()
const {solids}=scenery(height)
const sample=createHabitat(height,solids)
const residents=distribute(sample,11107).filter(a=>a.species==='squirrel')

function setup(index=8,trees=true,hour=10){
  const src=residents[index]
  const animal={...src,position:{...src.position}}
  const player=createPlayerSnapshot()
  player.position={...animal.position,z:animal.position.z-18}
  const sim=new WildlifeSimulation(player,sample)
  const world={height,sample,structure:()=>false,visible:()=>true}
  const population=new Population(sim,[animal],world,()=>hour,trees?solids:[])
  const refresh=()=>population.refresh(player.position,()=>false)
  refresh()
  const m=animal.squirrel!
  function run(n=1){
    for(let i=0;i<n;i++){
      sim.advance(.05)
      sim.updateVisuals()
    }
  }
  function until(state:string){
    for(let i=0;i<800 && m.state!==state;i++)run()
    expect(m.state).toBe(state)
  }
  return {m,run,until,world,player,animal,population,refresh}
}

async function load(){
  const buffer=Uint8Array.from(readFileSync('public/assets/wildlife/squirrel.glb')).buffer
  return new SquirrelAsset((await new GLTFLoader().parseAsync(buffer,'')).scene)
}

test('squirrel skin, independent poses, LOD hysteresis and group disposal',async()=>{
  const asset=await load()
  const a=asset.create(0),b=asset.create(1)
  const near=a.root.getObjectByName('NearFur') as SkinnedMesh
  const far=a.root.getObjectByName('FarFur') as SkinnedMesh
  expect(near.geometry).toBe((b.root.getObjectByName('NearFur') as SkinnedMesh).geometry)
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count/4)
  for(const name of ['Plume','Curl','LEar','RWrist','LFoot']){
    expect(a.root.getObjectByName(name)).not.toBe(b.root.getObjectByName(name))
  }
  a.root.traverse(mesh=>{
    if(!(mesh instanceof SkinnedMesh))return
    const {skinWeight:w,skinIndex:j}=mesh.geometry.attributes
    for(let i=0;i<w.count;i++){
      if(Math.abs(w.getX(i)+w.getY(i)-1)>1e-5 || Math.max(j.getX(i),j.getY(i))>=mesh.skeleton.bones.length)
        throw Error('Invalid squirrel skin')
    }
  })
  for(const [d,high] of [[11,true],[13,false],[11,false],[9,true]] as const){
    a.detail(d)
    expect(near.visible).toBe(high)
    expect(far.visible).toBe(!high)
  }
  let released=0
  near.geometry.addEventListener('dispose',()=>released++)
  disposeRig(a.root)
  disposeRig(b.root)
  expect(released).toBe(0)
  const scene=new Group()
  const {population,player,run,refresh}=setup()
  const group=squirrelGroup(asset,population,scene)
  run(50)
  group.update(.1,player.position)
  expect(group.diagnostics()[0].state).toBe('climb')
  player.position.z-=120
  refresh()
  group.update(.1,player.position)
  expect(group.diagnostics()).toEqual([])
  group.dispose()
  expect(scene.children).toHaveLength(0)
  expect(released).toBe(1)
})

test('all seeded squirrels traverse actual limbs and descend headfirst inside their territories',()=>{
  expect(residents).toHaveLength(10)
  for(const [i] of residents.entries()){
    const {m,run,animal,world}=setup(i)
    const sites=climbSites(animal,world,solids)
    expect(m.siteCount).toBeGreaterThan(0)
    const history=new Set<string>()
    const prev=new Vector3().copy(animal.position),dir=new Vector3()
    let maxStep=0
    for(let k=0;k<1200;k++){
      run()
      history.add(m.state)
      maxStep=Math.max(maxStep,prev.distanceTo(animal.position))
      prev.copy(animal.position)
      if(distanceSq(animal.position,animal.home)>animal.home.radius**2)throw Error('Left home')
      if(m.state==='perch' && !sites.some(s=>s.perch.distanceTo(animal.position)<.001))throw Error('Missed limb')
      if(m.state==='descend' && m.pose.speed>1 && dir.set(0,0,1).applyQuaternion(m.rotation).y>-.97)
        throw Error('Expected headfirst descent')
      if(history.has('land') && m.state==='forage')break
    }
    expect(maxStep).toBeLessThan(.18)
    expect([...history]).toEqual(expect.arrayContaining(['mount','climb','transfer','branch','perch','turn','return','lower','descend','land','forage']))
    expect(animal.position.y).toBeCloseTo(height(animal.position.x,animal.position.z),4)
  }
})

test('ground excursions include short hops, grooming and runs, with safe escape without a tree',()=>{
  const {m,run,player,animal}=setup(8,false)
  expect(m.siteCount).toBe(0)
  const states=new Set<string>()
  let lift=0
  for(let i=0;i<1200;i++){
    run()
    states.add(m.state)
    if(m.state==='hop')lift=Math.max(lift,m.pose.y-height(m.pose.x,m.pose.z))
  }
  expect(lift).toBeGreaterThan(.075)
  expect([...states]).toEqual(expect.arrayContaining(['run','hop','forage','groom']))
  player.position={...animal.position,z:animal.position.z-1}
  run(5)
  expect(m.state).toBe('escape')
  expect(m.airborne).toBe(false)
})

test('danger holds a perch, obstructed landing delays descent and withdrawal releases it',()=>{
  const {m,run,until,player,animal,world}=setup()
  until('perch')
  const perch={...animal.position}
  player.position={...perch,y:perch.y-3}
  run(130)
  expect(m.threatened).toBeTruthy()
  expect(animal.position).toEqual(perch)
  player.position.z-=18
  until('descend')
  world.sample=()=>null
  run(90)
  expect(m.state).toBe('descend')
  expect(animal.position.y).toBeGreaterThan(height(animal.position.x,animal.position.z)+.35)
  world.sample=sample
  until('forage')
  expect(m.threatened).toBeFalsy()
})

test('nocturnal rest and a suspended climb survive deactivation without replay',()=>{
  const {m,run,until,player,animal,population,refresh}=setup(8,true,23)
  until('climb')
  const before={...animal.position}
  player.position.z-=120
  refresh()
  run(200)
  expect(animal.position).toEqual(before)
  player.position.z+=120
  refresh()
  run(1)
  expect(Math.abs(animal.position.y-before.y)).toBeLessThan(.1)
  until('perch')
  run(170)
  expect(m.sleeping).toBeTruthy()
  population.dispose()
  expect(animal.squirrel).toBeUndefined()
  expect(animal.motion).toBeUndefined()
  expect(animal.update).toBeUndefined()
})

test('river squirrel descends, notices the approaching player and climbs to safety in Chrome',async({page})=>{
  test.setTimeout(75000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:1120,height:630})
  await page.goto('/?site=river&hour=10&still')
  const canvas=page.locator('canvas[data-squirrels]')
  await expect(canvas).toHaveAttribute('data-squirrels',/squirrel:8/,{timeout:30000})
  const read=async()=>JSON.parse(await canvas.getAttribute('data-squirrels')??'[]')
    .find((a:{id:string})=>a.id==='squirrel:8')
  const z=async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}').z
  await page.mouse.move(810,350)
  await page.mouse.down()
  await page.mouse.move(286,350,{steps:8})
  await page.mouse.up()
  await expect.poll(async()=>(await read()).state,{timeout:10000}).toBe('perch')
  const high=(await read()).y
  await expect.poll(async()=>(await read()).state,{timeout:15000,intervals:[150]}).toBe('forage')
  const ground=(await read()).y
  expect(high-ground).toBeGreaterThan(2)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(z,{timeout:6500,intervals:[80]}).toBeGreaterThan(148)
  await page.keyboard.up('w')
  await expect.poll(async()=>{
    const a=await read()
    return a.threatened && a.y>ground+1.2
  },{timeout:6500}).toBeTruthy()
  await page.keyboard.down('s')
  await expect.poll(z,{timeout:6000,intervals:[100]}).toBeLessThan(139)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=>(await read()).threatened,{timeout:6000}).toBe(false)
  expect(errors).toEqual([])
})

test('sudden obstruction during dismount returns the squirrel to the trunk',()=>{
  const {m,run,until,world,animal}=setup()
  until('land')
  const anchor={...animal.position}
  run(3)
  expect(distanceSq(animal.position,anchor)).toBeGreaterThan(.01)
  world.sample=()=>null
  run(8)
  expect(m.state).toBe('land')
  expect(distanceSq(animal.position,anchor)).toBeLessThan(.0001)
  world.sample=sample
  until('forage')
})
