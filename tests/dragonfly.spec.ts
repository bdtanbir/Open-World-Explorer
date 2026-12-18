import { test,expect } from '@playwright/test'
import { generateTerrain } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { dragonflyBanks } from '../src/wildlife/dragonflies'
import { InstancedMesh, Scene, Texture, Vector3 } from 'three'
import { Dragonflies,dragonflyLimit } from '../src/wildlife/dragonflies'
import { Dragonfly } from '../src/wildlife/dragonflyBehavior'
import { dragonflyGroup } from '../src/wildlife/dragonflyRendering'
import { createHabitat } from '../src/wildlife/habitat'
import { createPlayerSnapshot } from '../src/wildlife/types'
import { FlightWorld } from '../src/wildlife/flightWorld'
import { contact } from '../src/wildlife/butterflyHabitat'
import { waterAt } from '../src/island/waterSurface'

const {height}=generateTerrain()
const {group,solids}=scenery(height)
const banks=dragonflyBanks(group,solids,height)
const air=new FlightWorld(height,solids)
const sample=createHabitat(height,solids)
const river=banks[0]
function setup(home=river){
  let hour=13,time=0
  const b=new Dragonfly(home,air,()=>hour,()=>time,home.sites[0])
  function tick(h=hour){
    hour=h
    time+=.05
    b.step(.05)
    b.interpolate(1)
  }
  return {b,tick}
}

test('inland river, lake and tarn banks have real water and plant tips',()=>{
  expect(banks.some(b=>b.z>88&&b.x<30)).toBe(true)
  expect(banks.some(b=>b.x>90&&waterAt(b.water.x,b.water.z).lake>.5)).toBe(true)
  expect(banks.some(b=>b.x<50&&waterAt(b.water.x,b.water.z).lake>.5)).toBe(true)
  expect(banks.every(b=>height(b.water.x,b.water.z)<-.12&&b.sites.some(s=>s.bend))).toBe(true)
})

test('rapid phased strokes, bounded acceleration, hovering, interception and dusk return',()=>{
  const {b,tick}=setup()
  const states=new Set<string>(),v=new Vector3()
  let max=0,accel=0,catchDistance=Infinity,spread=0,hoverSpeed=Infinity
  for(let i=0;i<280;i++){
    v.copy(b.velocity)
    const hunting=b.activity==='hunt'
    tick()
    if(hunting&&b.activity==='hover')catchDistance=Math.min(catchDistance,b.pose.distanceTo(b.gnat))
    states.add(b.activity)
    max=Math.max(max,b.velocity.length())
    accel=Math.max(accel,v.distanceTo(b.velocity)/.05)
    if(b.activity==='hover'){
      spread=Math.max(spread,Math.abs(b.fore-b.hind))
      hoverSpeed=Math.min(hoverSpeed,b.velocity.length())
    }
  }
  expect([...states]).toEqual(['perch','patrol','hover','hunt','approach'])
  expect(max).toBeGreaterThan(3.8)
  expect(accel).toBeLessThan(30)
  expect(hoverSpeed).toBeLessThan(.25)
  expect(catchDistance).toBeLessThan(.06)
  expect(spread).toBeGreaterThan(.8)
  for(let i=0;i<160;i++)tick(22)
  expect(b.activity).toBe('roost')
  expect(b.fore).toBeCloseTo(.09)
  const p=b.pose.clone()
  for(let i=0;i<20;i++)tick()
  expect(b.pose.distanceTo(p)).toBeGreaterThan(.001)
  tick(10)
  expect(b.activity).toBe('patrol')
})

test('branch landing, contact and launch on the generated island',()=>{
  const bank=banks.find(b=>b.sites.some(s=>!s.bend))!
  const branch=bank.sites.find(s=>!s.bend)!
  const {b,tick}=setup({...bank,sites:[bank.sites[0],branch]})
  const target=contact(branch,0,new Vector3())
  for(let i=0;i<500&&b.pose.distanceTo(target)>.001;i++)tick()
  expect(b.pose.distanceTo(target)).toBeLessThan(.001)
  expect(b.landed).toBe(true)
  for(let i=0;i<120;i++)tick()
  expect(b.pose.distanceTo(target)).toBeGreaterThan(1)
})

test('local cap, detailed and distant batches, unloading and cleanup',()=>{
  const player=createPlayerSnapshot()
  Object.assign(player.position,river.sites[0].point)
  const flock=new Dragonflies(group,solids,air,player,sample,()=>12,()=>0)
  flock.update(.05)
  expect(flock.active.size).toBeLessThanOrEqual(dragonflyLimit)
  const b=flock.active.get(flock.active.keys().next().value!)!
  expect(b.activity).toBe('escape')
  const scene=new Scene(),batch=dragonflyGroup(scene,new Texture())
  const parts=scene.children[0].children as InstancedMesh[]
  for(const [distance,n] of [[1,5],[7,5],[12,1],[20,0]]){
    batch.update([b],b.pose.clone().add(new Vector3(distance,0,0)))
    expect(parts.filter(m=>m.visible)).toHaveLength(n)
    expect(parts[4].visible).toBe(distance<5)
  }
  player.position.x=190
  flock.update(.6)
  expect(flock.active.size).toBe(0)
  batch.dispose()
  flock.dispose()
  expect(scene.children).toHaveLength(0)
  Object.assign(player.position,river.sites[0].point)
  flock.update(1)
  expect(flock.active.size).toBe(0)
})
