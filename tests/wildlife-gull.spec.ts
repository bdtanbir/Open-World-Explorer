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
import { GullAsset,gullGroup } from '../src/wildlife/gullRendering'
import { gullProfile } from '../src/wildlife/gullBehavior'
import { PerchSystem,anchor } from '../src/wildlife/perching'
import { FlightWorld } from '../src/wildlife/flightWorld'
import { distanceSq } from '../src/wildlife/spatial'

const {height}=generateTerrain()
const {solids}=scenery(height)
const sample=createHabitat(height,solids)
const residents=distribute(sample,11107).filter(a=>a.species==='gull')
function setup(index:number,hour=12){
  const flock=residents.filter(a=>a.home===residents[index].home).map(a=>({...a,position:{...a.position}}))
  const player=createPlayerSnapshot()
  player.position={...flock[0].position,z:flock[0].position.z+30}
  const manager=new WildlifeSimulation(player,sample)
  const population=new Population(manager,flock,{height,sample,structure:()=>false,visible:()=>true},()=>hour,solids)
  const refresh=()=>population.refresh(player.position,()=>false)
  refresh()
  function run(n=1){
    for(let i=0;i<n;i++){
      manager.advance(.05)
      manager.updateVisuals()
    }
  }
  return {flock,player,population,run,refresh,setHour:(v:number)=>hour=v}
}

test('all eight residents forage, stagger departures, coordinate, bank and land within one minute',()=>{
  expect(residents).toHaveLength(8)
  const contacts=new Set<string>()
  for(const index of [0,3,5]){
    const {flock,run,population}=setup(index)
    const states=flock.map(()=>new Set<string>())
    const departures=new Map<string,number>()
    for(let i=0;i<1200;i++){
      run()
      flock.forEach(({gull},j)=>{
        const b=gull!
        states[j].add(b.state)
        if(b.coordinating)states[j].add('flock')
        if(Math.abs(b.pose.bank)>.25)states[j].add('bank')
        if(b.state==='takeoff'&&!departures.has(b.id))departures.set(b.id,i)
        if(b.perched)contacts.add(b.support?.rock?'rock':'branch')
        if(b.state==='grounded'){
          contacts.add('shore')
          if(distanceSq(b.position,flock[j].home)>15**2 || height(b.position.x,b.position.z)<=0)
            throw Error('Landed outside dry colony')
        }
      })
    }
    expect(new Set(departures.values()).size).toBeGreaterThan(1)
    for(const seen of states)expect([...seen]).toEqual(expect.arrayContaining(
      ['walk','forage','takeoff','climb','flock','bank','glide','approach','flare','land']))
    population.dispose()
  }
  expect([...contacts].sort()).toEqual(['branch','rock','shore'])
})

test('night rest, alarm, departure, suspension and recovery preserve the resident',()=>{
  const {run,player,refresh,flock,population,setHour}=setup(5,23)
  run(220)
  const b=flock[0].gull!
  expect(b.state).toBe('rest')
  setHour(8)
  const start={...b.position}
  Object.assign(player.position,start,{z:start.z+5})
  player.speed=7
  run(7)
  expect(b.threatened).toBeTruthy()
  run(53)
  expect(b.pose.spread).toBeGreaterThan(.9)
  expect(b.pose.position.distanceTo(player.position)).toBeGreaterThan(6)
  player.speed=0
  player.position.z=100
  refresh()
  const frozen=b.pose.position.clone()
  run(40)
  expect(b.tier).toBe('dormant')
  expect(b.pose.position.equals(frozen)).toBeTruthy()
  player.position.z=start.z+28
  refresh()
  run(130)
  expect(b.threatened).toBeFalsy()
  expect(b.pose.position.distanceTo(frozen)).toBeGreaterThan(1)
  population.dispose()
  expect(flock.every(a=>!a.gull)).toBeTruthy()
})

test('rock ridge matches scenery, excludes overlapping claims and keeps the hull solid',()=>{
  const rock={kind:'rock' as const,x:0,y:1,z:0,radius:1.2,tree:false}
  const world=new FlightWorld(()=>1,[rock])
  const system=new PerchSystem(world,[rock])
  const [site]=system.rockSites(rock,5,gullProfile)
  expect(site.point.y).toBeCloseTo(1+.69753*rock.radius,4)
  expect(system.reserve(site,gullProfile,'gull:a',true)).toBeTruthy()
  expect(system.reserve(site,gullProfile,'gull:b')).toBeFalsy()
  expect(world.clear(anchor(site,gullProfile),.12,site)).toBeTruthy()
  expect(world.clear(new Vector3(0,1,0),.1,site)).toBeFalsy()
  system.release('gull:a')
  expect(system.size).toBe(0)
})

test('articulated mesh shares geometry, switches LOD and releases the flock',async()=>{
  const data=Uint8Array.from(readFileSync('public/assets/wildlife/gull.glb')).buffer
  const asset=new GullAsset((await new GLTFLoader().parseAsync(data,'')).scene)
  const {population,run,flock}=setup(0)
  const scene=new Group()
  const group=gullGroup(asset,population,scene)
  run(2)
  const pos=flock[0].position
  group.update(.1,pos)
  const [a,b]=scene.children[0].children
  const near=a.getObjectByName('NearFur') as SkinnedMesh
  const far=a.getObjectByName('FarFur') as SkinnedMesh
  expect(near.visible).toBeTruthy()
  expect(near.geometry).toBe((b.getObjectByName('NearFur') as SkinnedMesh).geometry)
  expect(a.getObjectByName('LTip')).not.toBe(b.getObjectByName('LTip'))
  near.geometry.computeBoundingBox()
  expect(near.geometry.boundingBox!.getSize(new Vector3()).x).toBeCloseTo(1.28,1)
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count/8)
  group.update(.1,{...pos,x:pos.x+35})
  expect(far.visible).toBeTruthy()
  expect(near.visible).toBeFalsy()
  group.update(.1,{...pos,x:pos.x+95})
  expect(a.visible).toBeFalsy()
  group.dispose()
  population.dispose()
  expect(scene.children).toHaveLength(0)
})
