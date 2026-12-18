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
import {DuckAsset,duckGroup} from '../src/wildlife/duckRendering'
import {FlightWorld} from '../src/wildlife/flightWorld'
import {PerchSystem} from '../src/wildlife/perching'
import {duckFlight} from '../src/wildlife/duckBehavior'
import {createWaterSampler} from '../src/island/waterSurface'
import {WaterWakes} from '../src/island/waterWakes'
import {AquaticWorld} from '../src/wildlife/aquaticMotion'
import {FlightMotion} from '../src/wildlife/flightMotion'

const {height}=generateTerrain()
const {solids}=scenery(height)
const sample=createHabitat(height,solids)
const residents=distribute(sample,11107).filter(a=>a.species==='duck')
function setup(index=0,hour=12){
  const flock=residents.filter(a=>a.home===residents[index].home).map(a=>({...a,position:{...a.position}}))
  const player=createPlayerSnapshot()
  player.position={...flock[0].position,z:flock[0].position.z+14}
  const manager=new WildlifeSimulation(player,sample)
  const wakes=new WaterWakes()
  let time=0
  const water=new AquaticWorld(createWaterSampler(height,()=>time),solids,wakes)
  const population=new Population(manager,flock,{height,sample,structure:()=>false,visible:()=>true},()=>hour,solids,water)
  const refresh=()=>population.refresh(player.position,()=>false)
  refresh()
  function run(n=1){
    for(let i=0;i<n;i++){
      time+=.05
      wakes.advance(.05)
      manager.advance(.05)
      manager.updateVisuals()
    }
  }
  return {flock,player,population,water,wakes,run,refresh,setHour:(v:number)=>hour=v}
}
test('all seeded flocks use freshwater, feed ashore and complete continuous round trips',()=>{
  expect(residents).toHaveLength(8)
  const activities=new Set<string>()
  for(const index of [0,3,6]){
    const {flock,run,population}=setup(index)
    const seen=flock.map(()=>new Set<string>())
    const last=flock.map(a=>a.duck!.pose.position.clone())
    const launches=new Set<number>()
    for(let i=0;i<1500;i++){
      run()
      flock.forEach(({duck},j)=>{
        const b=duck!
        if(b.state==='takeoff'&&!seen[j].has(b.state))launches.add(i)
        seen[j].add(b.state)
        seen[j].add(b.medium)
        activities.add(b.activity)
        if(b.coordinating)activities.add('flock')
        const p=b.pose.position
        if(!(p.distanceTo(last[j])<.56))throw Error('Jump at '+b.id+' '+b.state)
        if(b.medium==='surface'&&sample(p.x,p.z)!.shore<12)throw Error('Left freshwater')
        last[j].copy(p)
      })
    }
    expect(launches.size).toBeGreaterThan(1)
    for(const [i,s] of seen.entries()){
      expect([...s]).toEqual(expect.arrayContaining(['surface','bank','wade','land','feed','return',
        'takeoff','climb','approach','flare','grounded']))
      expect(flock[i].duck!.splashes).toBeGreaterThan(0)
    }
    population.dispose()
  }
  expect([...activities]).toEqual(expect.arrayContaining(['dabble','preen','flock']))
})

test('night rest gives way to alarm, escape and recovery with no dormant catch-up',()=>{
  const {flock,player,population,run,refresh,water,wakes,setHour}=setup(0,23)
  run(100)
  const b=flock[0].duck!
  expect(b.state).toBe('rest')
  setHour(8)
  player.position={...b.position,z:b.position.z+4}
  player.speed=7
  run(45)
  expect(b.threatened).toBeTruthy()
  expect(b.pose.spread).toBeGreaterThan(.8)
  const frozen=b.pose.position.clone()
  player.position.z+=130
  refresh()
  run(100)
  expect(b.tier).toBe('dormant')
  expect(b.pose.position.equals(frozen)).toBeTruthy()
  player.speed=0
  player.position.z-=115
  refresh()
  run(1)
  expect(b.pose.position.distanceTo(frozen)).toBeLessThan(.6)
  run(160)
  expect(b.threatened).toBeFalsy()
  for(let i=0;i<650&&!b.splashes;i++)run()
  expect(b.splashes).toBe(1)
  expect(wakes.count.value).toBeGreaterThan(0)
  population.dispose()
  expect(water.size).toBe(0)
  expect(wakes.count.value).toBe(0)
  expect(flock.every(a=>!a.duck)).toBeTruthy()
})

test('water contact is restricted to deep enough sites and preserves dry flight clearance',()=>{
  const world=new FlightWorld(x=>x>5?-.1:-.6,[])
  const perches=new PerchSystem(world,[])
  const site={water:true,key:'water',point:new Vector3(0,-.01,0),normal:new Vector3(0,1,0),exit:new Vector3(0,0,1)}
  const profile=duckFlight
  expect(world.clear(site.point,.12)).toBe(false)
  expect(world.clear(site.point,.12,site)).toBe(true)
  expect(perches.reserve(site,profile,'a')).toBe(true)
  expect(perches.reserve(site,profile,'b')).toBe(false)
  expect(perches.valid({...site,point:new Vector3(6,0,0)},profile)).toBe(false)
  perches.dispose()
})

test('mallard rigs share geometry with independent paddles, wings, head and LOD',async()=>{
  const bytes=Uint8Array.from(readFileSync('public/assets/wildlife/duck.glb')).buffer
  const asset=new DuckAsset((await new GLTFLoader().parseAsync(bytes,'')).scene)
  const {population,run,flock}=setup()
  const scene=new Group()
  const group=duckGroup(asset,population,scene)
  const [,a,b]=scene.children[0].children
  const near=a.getObjectByName('NearFur') as SkinnedMesh
  const far=a.getObjectByName('FarFur') as SkinnedMesh
  expect(near.geometry).toBe((b.getObjectByName('NearFur') as SkinnedMesh).geometry)
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count/5)
  for(const name of ['Head','Neck','LWeb','RFoot','LShoulder','RTip','Mandible']){
    expect(a.getObjectByName(name)).toBeDefined()
    expect(a.getObjectByName(name)).not.toBe(b.getObjectByName(name))
  }
  near.geometry.computeBoundingBox()
  expect(near.geometry.boundingBox!.getSize(new Vector3()).x).toBeCloseTo(.92,1)
  const pos=flock[0].position
  run(2)
  group.update(.1,pos)
  expect(near.visible).toBeTruthy()
  const foot=a.getObjectByName('LWeb')!,before=foot.quaternion.clone()
  run(6)
  group.update(.1,pos)
  expect(foot.quaternion.angleTo(before)).toBeGreaterThan(.05)
  group.update(.1,{...pos,x:pos.x+28})
  expect(far.visible).toBeTruthy()
  expect(near.visible).toBeFalsy()
  group.update(.1,{...pos,x:pos.x+85})
  expect(a.visible).toBeFalsy()
  group.dispose()
  population.dispose()
  expect(scene.children).toHaveLength(0)
})

test('water launch rejects a submerged shelf and spreads wings during the clear run',()=>{
  let shallow=true
  const world=new FlightWorld((_x,z)=>shallow&&z>.21&&z<.48?-.12:-.6,[])
  const sites=new PerchSystem(world,[])
  const site={water:true,key:'launch',point:new Vector3(),normal:new Vector3(0,1,0),exit:new Vector3(0,0,1)}
  const f=new FlightMotion('duck:test',duckFlight,sites,site)
  expect(f.launch()).toBe(false)
  expect(f.state).toBe('grounded')
  shallow=false
  expect(f.launch()).toBe(true)
  for(let i=0;i<9;i++)f.step(.05)
  f.interpolate(1)
  expect(f.state).toBe('takeoff')
  expect(f.position.z).toBeGreaterThan(0)
  expect(f.position.y).toBeCloseTo(0)
  expect(f.pose.spread).toBeGreaterThan(.25)
  f.dispose()
  expect(sites.size).toBe(0)
})
