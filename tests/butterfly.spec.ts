import { test,expect } from '@playwright/test'
import { InstancedMesh, Matrix4, Scene, Texture, Vector3 } from 'three'
import { generateTerrain } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { Butterflies, butterflyLimit } from '../src/wildlife/butterflies'
import { butterflyMeadows, contact } from '../src/wildlife/butterflyHabitat'
import { butterflyGroup } from '../src/wildlife/butterflyRendering'
import { FlightWorld } from '../src/wildlife/flightWorld'
import { Butterfly } from '../src/wildlife/butterflyBehavior'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createHabitat } from '../src/wildlife/habitat'
import { createPlayerSnapshot } from '../src/wildlife/types'

const {height}=generateTerrain()
const landscape=scenery(height)
const sample=createHabitat(height,landscape.solids)
const patches=butterflyMeadows(landscape.group)
const patch=patches.find(p=>p.seed===152)!
const air=new FlightWorld(height,landscape.solids)

function setup(world=air){
  const player=createPlayerSnapshot()
  Object.assign(player.position,{x:-6.5,z:141,y:height(-6.5,141)+1})
  const clock={time:0,hour:13}
  const sim=new WildlifeSimulation<Butterfly>(player,sample)
  const b=new Butterfly(patch,world,()=>clock.hour,()=>clock.time,patch.flowers[0])
  sim.register(b)
  function tick(dt=.05){
    clock.time+=dt
    sim.advance(dt)
    sim.updateVisuals()
  }
  return {b,player,clock,tick}
}

test('nectar patches use real flower centers and transformed wind-bent grass tips',()=>{
  expect(patches.length).toBeGreaterThan(100)
  const flower=patch.flowers[0],blade=patch.blades[0]
  const matrix=new Matrix4(),v=new Vector3()
  const matches=new Set<string>()
  for(const mesh of landscape.group.children){
    if(!(mesh instanceof InstancedMesh)||!['flower','grass'].includes(mesh.name))continue
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      if(matrix.elements[12]!==flower.point.x||matrix.elements[14]!==flower.point.z)continue
      const {position,bend}=mesh.geometry.attributes
      const target=mesh.name==='grass'?blade:flower
      for(let j=0;j<position.count;j++){
        v.fromBufferAttribute(position,j).applyMatrix4(matrix)
        if(v.distanceTo(target.point)<1e-6&&bend.getX(j)===target.bend)matches.add(mesh.name)
      }
    }
  }
  expect(matches.size).toBe(2)
  expect(contact(blade,1,v).distanceTo(contact(blade,2,new Vector3()))).toBeGreaterThan(.005)
  expect(contact(flower,1,v).distanceTo(contact(flower,2,new Vector3()))).toBe(0)
})

test('daytime flight banks, glides, lands to feed and tracks its blade during rest',()=>{
  const {b,tick,clock}=setup()
  const seen=new Set<string>(),v=new Vector3()
  let gap=0,bank=0,reach=0,low=2,high=-2,clearance=Infinity
  for(let i=0;i<1200;i++){
    tick(1/60)
    seen.add(b.activity)
    bank=Math.max(bank,Math.abs(b.bank))
    reach=Math.max(reach,b.probe)
    clearance=Math.min(clearance,b.pose.y-height(b.pose.x,b.pose.z))
    if(b.flying){
      low=Math.min(low,b.wing)
      high=Math.max(high,b.wing)
      continue
    }
    const sites=b.activity==='nectar'?patch.flowers:patch.blades
    gap=Math.max(gap,Math.min(...sites.map(s=>contact(s,clock.time,v).distanceTo(b.pose))))
  }
  expect([...seen]).toEqual(expect.arrayContaining(['flutter','glide','approach','nectar','rest']))
  expect(gap).toBeLessThan(.0001)
  expect(high-low).toBeGreaterThan(1.5)
  expect(bank).toBeGreaterThan(.1)
  expect(reach).toBeGreaterThan(.95)
  expect(clearance).toBeGreaterThan(.055)
})

test('dusk sends a feeding butterfly to roost until daylight returns',()=>{
  const {b,tick,clock}=setup()
  clock.hour=19
  for(let i=0;i<200;i++)tick()
  expect(b.activity).toBe('roost')
  expect(b.wing).toBeCloseTo(1.49)
  expect(b.probe).toBeCloseTo(0)
  clock.hour=10
  for(let i=0;i<100&&!b.flying;i++)tick()
  expect(b.flying).toBe(true)
})

test('a fast approach flushes the insect to a more distant perch',()=>{
  const {b,tick,player}=setup()
  Object.assign(player.position,b.position)
  player.position.z+=1.65
  tick()
  expect(b.activity).toBe('nectar')
  player.speed=4
  tick()
  expect(b.activity).toBe('escape')
  for(let i=0;i<100&&b.flying;i++)tick()
  expect(b.flying).toBe(false)
  expect(b.position.distanceTo(player.position)).toBeGreaterThan(2)
})

test('shared flight probes prevent crossing a newly obstructed corridor',()=>{
  const wall=patch.z-.42
  const world=new FlightWorld(height,landscape.solids,(_x,_y,z,r)=>Math.abs(z-wall)<r)
  const {b,tick}=setup(world)
  let closest=Infinity
  for(let i=0;i<300;i++){
    tick()
    closest=Math.min(closest,b.position.z-wall)
  }
  expect(closest).toBeGreaterThan(.055)
  expect(world.probes).toBeGreaterThan(10)
})

test('motion is frame-rate independent and the ambient pool releases distant entries',()=>{
  function trace(hz:number){
    const {b,tick}=setup()
    for(let i=0;i<3*hz;i++)tick(1/hz)
    return [...b.pose.toArray(),b.wing]
  }
  expect(trace(30)).toEqual(trace(120))
  const player=createPlayerSnapshot()
  const pool=new Butterflies(landscape.group,air,player,sample,()=>23,()=>0)
  for(const p of patches.slice(0,30)){
    Object.assign(player.position,{x:p.x,y:height(p.x,p.z),z:p.z})
    pool.update(.45)
    expect(pool.active.size).toBeGreaterThan(0)
    expect(pool.active.size).toBeLessThanOrEqual(butterflyLimit)
    for(const b of pool.active.values())expect(b.activity).toBe('roost')
  }
  player.position.x=240
  pool.update(.45)
  expect(pool.active.size).toBe(0)
  pool.dispose()
  player.position.x=patch.x
  player.position.z=patch.z
  pool.update(.5)
  expect(pool.active.size).toBe(0)
})

test('instanced wings retain their hinges across LODs and release GPU resources',()=>{
  const scene=new Scene(),atlas=new Texture()
  const group=butterflyGroup(scene,atlas)
  const {b,tick}=setup()
  for(let i=0;i<10;i++)tick()
  const parts=scene.children[0].children as InstancedMesh[]
  const released=new Set()
  atlas.addEventListener('dispose',()=>released.add(atlas))
  for(const mesh of parts){
    mesh.addEventListener('dispose',()=>released.add(mesh))
    mesh.geometry.addEventListener('dispose',()=>released.add(mesh.geometry))
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
    for(const material of materials)material.addEventListener('dispose',()=>released.add(material))
  }
  const camera=b.pose.clone(),instances=()=>parts.map(m=>m.count)
  group.update([b],camera)
  expect(instances()).toEqual([1,1,1,1])
  const matrix=new Matrix4()
  for(const panel of parts.slice(0,2)){
    panel.getMatrixAt(0,matrix)
    expect(new Vector3().setFromMatrixPosition(matrix).distanceTo(b.pose)).toBeLessThan(.0001)
  }
  camera.x+=7
  group.update([b],camera)
  expect(instances()).toEqual([1,1,0,0])
  camera.x+=12
  group.update([b],camera)
  expect(instances()).toEqual([0,0,0,0])
  group.dispose()
  expect(scene.children).toHaveLength(0)
  expect(released.size).toBe(12)
})
