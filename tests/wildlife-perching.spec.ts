import {test,expect} from '@playwright/test'
import { Vector3 } from 'three'
import { generateTerrain } from '../src/island/terrain'
import { scenery,type Solid } from '../src/island/scenery'
import { FlightWorld } from '../src/wildlife/flightWorld'
import { FlightMotion } from '../src/wildlife/flightMotion'
import { PerchSystem,anchor,gate } from '../src/wildlife/perching'
import { agile } from '../src/wildlife/flightFixtures'
import { branchGeometry } from '../src/wildlife/branchGeometry'

const {height}=generateTerrain()
const {solids}=scenery(height)
function setup(){
  let blocked=false
  const w=new FlightWorld(height,solids,()=>false,(x,y,z)=>blocked && x>3.8 && y>2 && z<126)
  const perches=new PerchSystem(w,solids)
  const branch=perches.candidates({x:4,z:125},3,agile).find(s=>s.key==='2/1/0.79')!
  const start=gate(branch,agile).addScaledVector(branch.exit,7)
  const ground=w.ground(start.x,start.z,Math.atan2(-branch.exit.x,-branch.exit.z),agile)!
  const m=new FlightMotion('a',agile,perches,ground)
  const tick=()=>{m.steer();m.step(.05);m.interpolate(1)}
  function until(state:string){
    for(let i=0;i<180 && m.state!==state;i++)tick()
    expect(m.state).toBe(state)
  }
  return {m,perches,branch,ground,tick,until,block:()=>blocked=true}
}

test('canonical branch transform preserves authored rotation, taper and Squirrel data',()=>{
  const tree=solids[2],limb=tree.limbs![1],before=JSON.stringify(limb)
  const g=branchGeometry(tree,limb)
  const expected=limb.start.clone().multiplyScalar(tree.radius/.27).applyAxisAngle(new Vector3(0,1,0),tree.angle!).add(tree)
  expect(g.a.distanceTo(expected)).toBeLessThan(1e-8)
  expect(g.radius(.2)).toBeGreaterThan(g.radius(.8))
  expect(g.normal.dot(g.direction)).toBeCloseTo(0)
  expect(JSON.stringify(limb)).toEqual(before)
})

test('site filters reject steep and thin supports, solid trunks and obstructed corridors',()=>{
  const tree:Solid={x:0,y:2,z:0,kind:'oak',angle:0,tree:true,radius:.27,
    limbs:[{start:new Vector3(0,2,0),end:new Vector3(2,2,0),base:.12,tip:.08,trunk:new Vector3(0,3,0)}]}
  const w=new FlightWorld(()=>2,[tree])
  const perches=new PerchSystem(w,[tree])
  expect(perches.candidates(tree,4,agile).length).toBeGreaterThan(0)
  expect(perches.candidates(tree,4,{...agile,perchRadius:.2})).toEqual([])
  expect(w.corridor(new Vector3(-1,3,0),new Vector3(1,3,0),.15)).toBe(false)
  expect(w.corridor(new Vector3(1,4,-1),new Vector3(1,4,1),.1)).toBe(false)
  const steep={...tree,limbs:[{...tree.limbs![0],end:new Vector3(1,5,0)}]}
  expect(new PerchSystem(w,[steep]).candidates(tree,4,agile)).toHaveLength(0)
})

test('ground to branch and back retains exact contact, ownership and folded wings',()=>{
  const {m,perches,branch,ground,tick,until}=setup()
  for(const site of [branch,ground]){
    expect(m.launch()).toBe(true)
    expect(perches.size).toBe(1)
    until('climb')
    expect(perches.size).toBe(0)
    expect(m.land(site)).toBe(true)
    expect(perches.reserve(site,agile,'other')).toBe(false)
    until('flare')
    let speed=m.speed
    while(m.state==='flare'||m.state==='land'){
      tick()
      expect(m.speed).toBeLessThanOrEqual(speed+.00001)
      speed=m.speed
    }
    for(let i=0;i<20;i++)tick()
    expect(m.settled).toBeTruthy()
    expect(m.position.distanceTo(anchor(site,agile))).toBeLessThan(1e-6)
    expect(m.pose.spread).toBe(0)
    m.suspend()
    expect(perches.holds(site,m.id)).toBeTruthy()
    m.resume()
  }
  m.dispose()
  expect(perches.size).toBe(0)
})

test('late occupancy aborts the flare and releases its claim; suspension never replays time',()=>{
  const {m,perches,branch,until,block,tick}=setup()
  m.launch()
  until('climb')
  m.land(branch)
  until('flare')
  block()
  tick()
  expect(m.state).toBe('goAround')
  expect(perches.size).toBe(0)
  const before=m.position.clone()
  m.suspend()
  for(let i=0;i<200;i++)tick()
  expect(m.position.equals(before)).toBe(true)
  m.resume()
  for(let i=0;i<20;i++)tick()
  expect(m.position.distanceTo(before)).toBeGreaterThan(.5)
})

test('cancelling an approach releases temporary occupancy without releasing another owner',()=>{
  const {m,branch,perches,until}=setup()
  m.launch()
  until('climb')
  expect(m.land(branch)).toBeTruthy()
  m.suspend()
  expect(perches.reserve(branch,agile,'b')).toBeTruthy()
  m.dispose()
  expect(perches.holds(branch,'b')).toBeTruthy()
  perches.dispose()
  expect(perches.size).toBe(0)
})

test('branch-to-branch departure clears the old support before acquiring the next',()=>{
  const trees:Solid[]=[0,9].map(z=>({x:0,y:2,z,kind:'oak',angle:0,tree:true,radius:.27,
    limbs:[{start:new Vector3(0,2,0),end:new Vector3(2,2,0),base:.12,tip:.08,trunk:new Vector3(0,3,0)}]}))
  const w=new FlightWorld(()=>2,trees),perches=new PerchSystem(w,trees)
  const [a]=perches.candidates(trees[0],2,agile)
  const [b]=perches.candidates(trees[1],2,agile)
  const target={...b,exit:b.exit.clone().negate()}
  const m=new FlightMotion('branch',agile,perches,a)
  expect(m.launch()).toBe(true)
  let requested=false
  for(let i=0;i<160 && !m.settled;i++){
    if(!m.origin && !requested){
      expect(perches.size).toBe(0)
      requested=m.land(target)
    }
    m.steer()
    m.step(.05)
    m.interpolate(1)
  }
  expect(m.origin).toBe(target)
  expect(m.state).toBe('perched')
  expect(perches.size).toBe(1)
})
