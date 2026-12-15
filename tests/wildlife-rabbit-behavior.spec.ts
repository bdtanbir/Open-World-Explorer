import { test,expect } from '@playwright/test'
import { createHabitat } from '../src/wildlife/habitat'
import { Population,type Individual } from '../src/wildlife/population'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'
import type { GroundWorld } from '../src/wildlife/movement'

function clearing(hour=6,offsets=[0]){
  const height=()=>4
  const original=createHabitat(height,[])
  const world:GroundWorld={height,structure:()=>false,visible:()=>true,sample(x,z){
    const h=original(x,z)
    return h && {...h,woodland:.25}
  }}
  const player=createPlayerSnapshot()
  player.position={x:40,y:4.6,z:110}
  const manager=new WildlifeSimulation(player,world.sample)
  const animals=offsets.map((offset,i):Individual=>({
    id:`rabbit:${i}`,species:'rabbit',position:{x:40+offset,y:4,z:130},
    home:{x:40+offset,z:130,id:'rabbits',radius:10,species:'rabbit',region:0}
  }))
  const population=new Population(manager,animals,world,()=>hour)
  population.refresh(player.position,()=>false)
  function run(seconds:number,hz=20){
    for(let i=0;i<Math.round(seconds*hz);i++){
      manager.advance(1/hz)
      manager.updateVisuals()
    }
  }
  return {animals,player,world,population,run}
}

test('hop displacement and phase agree at 30, 60 and 120 fps',()=>{
  const traces=[30,60,120].map(hz=>{
    const {animals:[a],run}=clearing()
    const m=a.motion!
    expect(m.planHop(0,.75,1.5)).toBe(true)
    return Array.from({length:30},()=>{
      run(.1,hz)
      return [a.position.x,a.position.z,m.hop!.phase,m.pose.distance]
    })
  })
  expect(traces[0]).toEqual(traces[1])
  expect(traces[1]).toEqual(traces[2])
  expect(traces[0].some(row=>row[2]>.3 && row[2]<.8)).toBe(true)
  expect(traces[0].some(row=>Math.abs(row[1]-130.75)<.001)).toBe(true)
})

test('rejects unsafe intermediate ground, blocked landings and exits from home',()=>{
  const {animals:[a],world}=clearing()
  const sample=world.sample
  for(const hazard of [{y:-1,suitable:false},{tree:.01},{rock:.01},{slope:.75},{bank:0}]){
    world.sample=(x,z)=>z>130.5&&z<130.9 ? {...sample(x,z)!,...hazard} : sample(x,z)
    expect(a.motion!.planHop(0,1.5,5)).toBe(false)
  }
  world.sample=sample
  world.sample=(x,z)=>z>131.45 ? null : sample(x,z)
  expect(a.motion!.planHop(0,1.5,5)).toBe(false)
  world.sample=sample
  expect(a.motion!.planHop(0,11,5)).toBe(false)
  expect(a.motion!.planHop(0,.65,1.5)).toBe(true)
})

test('an uncertain approach freezes a rabbit, an immediate threat scatters nearby rabbits without relays',()=>{
  const {animals:[a,b,c],world,player,run}=clearing(14,[0,5,10])
  world.visible=p=>p.x<41
  player.position.z=122
  run(.3)
  expect(a.rabbit!.state).toBe('alert')
  run(.85)
  expect(a.rabbit!.state).toBe('freeze')
  player.position.z=128
  run(.25)
  expect([a,b].map(r=>r.rabbit!.state)).toEqual(['flee','flee'])
  expect(c.rabbit!.state).not.toBe('flee')
  player.position.z=105
  const history=new Set<string>()
  for(let i=0;i<150;i++){
    run(.1)
    history.add(a.rabbit!.state)
    expect(Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)).toBeGreaterThan(.43)
  }
  expect(history.has('hide')&&history.has('recover')).toBe(true)
  expect(a.motion!.pose.distance).toBeGreaterThan(2)
  expect(['hide','recover','flee']).not.toContain(a.rabbit!.state)
})

test('dawn and dusk encourage feeding while tired rabbits rest at midday and night',()=>{
  for(const hour of [6,14,18,22]){
    const {animals:[a],run}=clearing(hour)
    Object.assign(a.rabbit!,{hunger:.48,fatigue:.62})
    run(1.4)
    expect(a.rabbit!.state).toBe(hour===6||hour===18?'forage':'rest')
  }
})

test('inactive rabbits retain an unfinished bound and release controllers on disposal',()=>{
  const {animals:[a],player,population,run}=clearing()
  const m=a.motion!
  m.planHop(m.yaw,.75,1.35)
  run(.2)
  const start={...a.position}
  player.position.z=0
  population.refresh(player.position,()=>false)
  run(10)
  expect(a.position).toEqual(start)
  player.position.z=120
  population.refresh(player.position,()=>false)
  run(.05)
  expect(Math.hypot(start.x-a.position.x,start.z-a.position.z)).toBeLessThan(.12)
  run(.5)
  expect(m.pose.distance).toBeCloseTo(.75,3)
  population.dispose()
  expect(a.rabbit).toBeUndefined()
  expect(a.motion).toBeUndefined()
})

test('prioritizes nearby shelter and still escapes when there is no cover',()=>{
  for(const cover of [true,false]){
    const {animals:[a],player,world,run}=clearing()
    const sample=world.sample
    world.sample=(x,z)=>{
      const h=sample(x,z)
      const sheltered=cover && x>42 && z>131
      return h && {...h,woodland:sheltered ? .8 : 0,rock:sheltered?1:8}
    }
    player.position.z=129
    run(.2)
    player.position.z=110
    run(2.2)
    expect(a.rabbit!.state).toBe('hide')
    expect(a.position.z).toBeGreaterThan(131)
    if(cover)expect(a.position.x).toBeGreaterThan(42)
  }
})

test('occlusion blocks sight but sprinting footsteps can trigger flight',()=>{
  const {animals:[a],world,player,run}=clearing()
  world.visible=()=>false
  player.position.z=122
  run(.2)
  expect(a.rabbit!.state).toBe('idle')
  player.speed=6
  player.velocity.z=6
  run(.2)
  expect(a.rabbit!.state).toBe('flee')
})
