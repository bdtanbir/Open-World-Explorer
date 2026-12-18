import {test,expect} from '@playwright/test'
import {Vector3} from 'three'
import {generateTerrain} from '../src/island/terrain'
import {createWaterSampler,waterSurface} from '../src/island/waterSurface'
import {WaterWakes,wakeLimit} from '../src/island/waterWakes'
import {AquaticMotion,AquaticWorld} from '../src/wildlife/aquaticMotion'
import {WildlifeSimulation} from '../src/wildlife/simulation'
import {createPlayerSnapshot} from '../src/wildlife/types'

const {height,positions,indices}=generateTerrain()
const profile={radius:.1,draft:.03,speed:2,turnRate:3,verticalSpeed:.7,acceleration:2}
const bank={speed:1,maxGrade:.55}
const flat=()=>({surface:0,bed:-1,depth:1})
const lake=createWaterSampler(height,()=>0)

function run(m:AquaticMotion,n:number){
  for(let i=0;i<n;i++){
    m.steer()
    m.step(.05)
    m.interpolate(1)
  }
}

test('physical column tracks the displaced render triangles at both diagonals and rejects invalid boundaries',()=>{
  let time=1.7
  const sample=createWaterSampler(height,()=>time)
  const g=waterSurface(positions,indices)
  const p=g.attributes.position,w=g.attributes.profile
  function level(x:number,z:number){
    const i=(z+256)/2*257+(x+256)/2
    expect(p.getX(i)).toBe(x)
    expect(p.getY(i)).toBe(-z)
    const deep=Math.min(1,Math.max(0,w.getW(i)/2.8))
    const amp=.012+(.049+.104*deep*deep*(3-2*deep))*w.getY(i)
    return amp*(.65*Math.sin(.25*x+.41*z+1.63*time)+.4*Math.sin(-.53*x+.21*z+1.27*time)
      +.22*Math.sin(.34*x-.71*z-2.06*time))
  }
  for(const [x,z] of [[10,18],[10,134],[0,204],[-108,166]]){
    expect(sample(x+.5,z+.5)!.surface).toBeCloseTo(.5*level(x,z)+.25*(level(x+2,z)+level(x,z+2)),6)
    expect(sample(x+1.5,z+1.5)!.surface).toBeCloseTo(.5*level(x+2,z+2)+.25*(level(x+2,z)+level(x,z+2)),6)
  }
  const a=sample(10,19)!
  expect(a.depth).toBeCloseTo(.62+a.surface)
  time+=1
  expect(sample(10,19)!.surface).not.toBe(a.surface)
  expect(sample(10,53)!.depth).toBe(0)
  expect(sample(254,0)).toBeUndefined()
  expect(sample(NaN,0)).toBeUndefined()
  g.dispose()
})

test('bank-capable body enters and exits the real lake without penetrating the bed',()=>{
  const world=new AquaticWorld(lake,[],new WaterWakes())
  const m=new AquaticMotion('a',world,{...profile,bank},8,50)
  const states=new Set<string>()
  for(const z of [40,50]){
    expect(m.seek(8,z)).toBe(true)
    for(let i=0;i<400&&!m.arrived;i++){
      run(m,1)
      const p=m.position
      if(p.y<height(p.x,p.z)+profile.radius-1e-6)throw Error('Bed penetration')
      states.add(m.state)
    }
    expect(m.arrived).toBe(true)
    expect(m.state).toBe(z===40?'surface':'land')
  }
  expect(states.has('wade')).toBeTruthy()
  expect(world.wakes.count.value).toBeGreaterThan(0)
})

test('dive and recovery obey rate, bed, draft and water-only constraints',()=>{
  const world=new AquaticWorld(lake,[],new WaterWakes())
  const m=new AquaticMotion('a',world,{...profile,draft:.13},10,19)
  expect(m.seek(10,53)).toBeFalsy()
  expect(m.seek(10,19,NaN)).toBeFalsy()
  expect(m.seek(10,19,5)).toBeTruthy()
  run(m,1)
  expect(Math.abs(m.velocity.y)).toBeLessThanOrEqual(.701)
  run(m,80)
  expect(m.position.y).toBeCloseTo(height(10,19)+.1,4)
  expect(m.state).toBe('submerged')
  expect(world.wakes.count.value).toBe(0)
  m.seek(10,19,0)
  run(m,80)
  expect(m.position.y).toBeCloseTo(lake(10,19)!.surface-.13,4)
  expect(()=>new AquaticMotion('dry',world,profile,10,53)).toThrow()
})

test('floating follows moving water with damping and rejects a steep beach',()=>{
  let surface=0
  const world=new AquaticWorld((x)=>{
    const bed=x<.5?-1:2
    return {surface,bed,depth:Math.max(0,surface-bed)}
  },[],new WaterWakes())
  const m=new AquaticMotion('a',world,{...profile,bank},0,0)
  surface=.12
  run(m,1)
  expect(m.position.y).toBeGreaterThan(-.03)
  expect(m.position.y).toBeLessThan(.09)
  run(m,40)
  expect(m.position.y).toBeCloseTo(.09,3)
  m.seek(2,0)
  run(m,100)
  expect(m.position.x).toBeLessThan(.5)
})

test('steering detours around a rock, respects acceleration and avoids registered traffic',()=>{
  const rock={x:0,y:0,z:2,radius:.4,tree:false,kind:'rock' as const}
  const world=new AquaticWorld(flat,[rock],new WaterWakes())
  const m=new AquaticMotion('a',world,profile,0,0)
  const other=new AquaticMotion('b',world,profile,0,4)
  m.seek(0,6)
  run(m,1)
  expect(m.velocity.length()).toBeCloseTo(.1)
  for(let i=0;i<240&&!m.arrived;i++){
    const yaw=m.pose.yaw
    run(m,1)
    if(Math.abs(m.pose.yaw-yaw)>.151||m.position.distanceTo(rock)<.5||
      m.position.distanceTo(other.position)<.2)throw Error('Unsafe movement')
  }
  expect(m.arrived).toBe(true)
  expect(()=>new AquaticMotion('b',world,profile,1,0)).toThrow()
})

test('swept checks stop thin obstacles between fixed steps and during dives',()=>{
  const world=new AquaticWorld(flat,[],new WaterWakes(),(_x,y,z,r)=>Math.abs(z-.3)<r||Math.abs(y+.4)<r)
  const m=new AquaticMotion('a',world,{...profile,speed:14,acceleration:300,verticalSpeed:10},0,0)
  m.seek(0,5,.8)
  for(let i=0;i<30;i++)m.step(.05)
  expect(m.position.z).toBeLessThan(.21)
  expect(m.position.y).toBeGreaterThan(-.31)
})

test('wake pool is bounded, releases only its owner and fades to zero',()=>{
  const wakes=new WaterWakes()
  for(let i=0;i<50;i++)wakes.emit('a',i,2,.5)
  expect(wakes.count.value).toBe(wakeLimit)
  wakes.advance(.7)
  wakes.emit('b',1,2,1)
  wakes.release('a')
  expect(wakes.count.value).toBe(1)
  expect(wakes.rings[0].z).toBe(0)
  wakes.advance(1.61)
  expect(wakes.count.value).toBe(0)
})

test('fixed-step poses agree across display rates and dormant bodies resume without catch-up',()=>{
  const results:Vector3[]=[]
  for(const hz of [30,60,120]){
    const player=createPlayerSnapshot()
    const manager=new WildlifeSimulation<{species:'test',id:'test:0',position:Vector3,motion:AquaticMotion,
      dispose:()=>void}>(player,()=>null)
    const world=new AquaticWorld(flat,[],new WaterWakes())
    const m=new AquaticMotion('a',world,profile,0,0)
    m.seek(9,9)
    manager.register({species:'test',id:'test:0',position:m.position,motion:m,dispose:()=>m.dispose()})
    for(let i=0;i<hz*2;i++){manager.advance(1/hz);manager.updateVisuals()}
    results.push(m.pose.position.clone())
    const before=m.position.clone()
    m.setTier('dormant')
    run(m,120)
    expect(m.position.equals(before)).toBe(true)
    m.setTier('far')
    run(m,1)
    expect(m.position.distanceTo(before)).toBeLessThan(.101)
    expect(world.wakes.count.value).toBe(0)
    manager.dispose()
    m.dispose()
    expect(world.size).toBe(0)
    expect(m.seek(1,1)).toBeFalsy()
  }
  expect(results[0].equals(results[1])&&results[1].equals(results[2])).toBe(true)
})

test('a diving bank-capable body reaches a depth-only goal gradually',()=>{
  const world=new AquaticWorld(flat,[],new WaterWakes())
  const m=new AquaticMotion('a',world,{...profile,bank},0,0)
  expect(m.seek(0,0,2)).toBe(true)
  expect(m.arrived).toBe(false)
  run(m,1)
  expect(Math.abs(m.velocity.y)).toBeLessThanOrEqual(.701)
  run(m,80)
  expect(m.arrived).toBe(true)
  expect(m.position.y).toBeCloseTo(-.9,3)
})

test('mixed distance traffic stays bounded and all entries release their slots',()=>{
  const wakes=new WaterWakes(),world=new AquaticWorld(flat,[],wakes)
  const bodies=Array.from({length:36},(_,i)=>{
    const m=new AquaticMotion(String(i),world,profile,i,0)
    m.setTier(i<12?'near':i<24?'mid':'far')
    m.seek(i,30)
    return m
  })
  for(let tick=0;tick<200;tick++){
    wakes.advance(.05)
    for(const [i,m] of bodies.entries()){
      if(tick%(i<12?1:i<24?2:8)===0)m.steer()
      m.step(.05)
    }
    if(wakes.count.value>wakeLimit)throw Error('Exceeded ripple capacity')
  }
  expect(world.size).toBe(36)
  for(const m of bodies){
    expect(m.position.z).toBeGreaterThan(18)
    m.dispose()
  }
  expect(wakes.count.value).toBe(0)
  expect(world.size).toBe(0)
})
