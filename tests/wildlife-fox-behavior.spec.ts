import { test,expect } from '@playwright/test'
import type { GroundWorld } from '../src/wildlife/movement'
import { Population,type Individual } from '../src/wildlife/population'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'
import { distanceSq } from '../src/wildlife/spatial'

function forest(hour=6,id=0,neighbor=false){
  const player=createPlayerSnapshot()
  player.position={x:40,y:4.6,z:65}
  const world:GroundWorld={height:()=>4,structure:()=>false,visible:()=>true,
    sample:()=>({woodland:.8,tree:6,rock:6,y:4,bank:40,shore:50,slope:0,suitable:true,excluded:false})}
  const animal:Individual={id:`fox:${id}`,species:'fox',position:{x:40,z:130,y:4},
    home:{x:40,z:130,radius:24,species:'fox',id:'fox',region:0}}
  const sim=new WildlifeSimulation(player,world.sample)
  const residents=[animal]
  if(neighbor)residents.push({id:'rabbit:0',species:'rabbit',position:{x:34,y:4,z:130},
    home:{x:34,z:130,radius:10,species:'rabbit',region:0,id:'rabbit'}})
  const population=new Population(sim,residents,world,()=>hour)
  const refresh=()=>population.refresh(player.position,()=>false)
  refresh()
  const fox=animal.fox!,motion=animal.motion!
  function run(seconds:number){
    const states=new Set<string>()
    let peak=0
    for(let i=0;i<Math.round(seconds*20);i++){
      sim.advance(.05)
      sim.updateVisuals()
      states.add(fox.state)
      peak=Math.max(peak,motion.pose.speed)
      if(distanceSq(animal.home,animal.position)>576)throw Error('outside home')
    }
    return {states,peak,distance:motion.pose.distance}
  }
  return {world,player,animal,fox,motion,run,refresh,population,setHour:(h:number)=>hour=h}
}

test('solitary seeded patrols include investigation and stay more active outside midday',()=>{
  const trace=(hour:number,id=0)=>forest(hour,id).run(180)
  const dawn=trace(6)
  expect(trace(6)).toEqual(dawn)
  expect(trace(6,1).distance).not.toBe(dawn.distance)
  expect([...dawn.states]).toEqual(expect.arrayContaining(['patrol','stalk','investigate','returnHome','rest']))
  const day=trace(14)
  expect(day.states.has('sleep')).toBeTruthy()
  for(const active of [dawn,trace(18),trace(22)])expect(active.distance).toBeGreaterThan(day.distance)
})

test('occlusion, watchfulness, withdrawal, flight and recovery use only player input',()=>{
  const {player,world,run,fox,animal}=forest()
  player.position.z=118
  world.visible=()=>false
  run(.35)
  expect(fox.awareness).toBe(0)
  world.visible=()=>true
  run(.4)
  expect(fox.state).toBe('alert')
  player.position.z=122
  run(.9)
  expect(fox.state).toBe('withdraw')
  player.position.z=animal.position.z-2
  run(.25)
  expect(fox.state).toBe('flee')
  player.position.z=65
  const result=run(14)
  expect(result.peak).toBeGreaterThan(3)
  expect([...result.states]).toEqual(expect.arrayContaining(['hide','recover']))
  expect(fox.awareness).toBe(0)
})

test('blocked exits wait and retry without teleporting or entering hazardous terrain',()=>{
  const {world,player,animal,run}=forest()
  const sample=world.sample
  world.sample=()=>null
  player.position.z=128
  expect(run(2).states.has('hide')).toBeTruthy()
  expect(animal.position).toEqual({x:40,y:4,z:130})
  world.sample=(x,z)=>Math.abs(x-40)<.6 && z>131?null:sample(x,z)
  expect(run(5).distance).toBeGreaterThan(1)
})

test('sleep responds to clock changes and close disturbance, dormant identity survives re-entry',()=>{
  const {setHour,run,player,fox,refresh,animal,population}=forest(14)
  run(3)
  expect(fox.state).toBe('sleep')
  player.position.z=0
  refresh()
  const distance=run(40).distance
  expect(distance).toBe(0)
  player.position.z=65
  refresh()
  expect(animal.fox).toBe(fox)
  setHour(23.99)
  run(.5)
  setHour(0)
  expect(run(6).distance).toBeGreaterThan(0)
  population.dispose()
  expect(animal.fox).toBeUndefined()
  expect(animal.update).toBeUndefined()
  const sleeping=forest(14)
  sleeping.run(3)
  sleeping.player.position.z=128
  expect(sleeping.run(.45).states.has('flee')).toBeTruthy()
})

test('fox can leave exposed ground when no woodland endpoint is available',()=>{
  const {world,player,run,animal}=forest()
  const sample=world.sample
  world.sample=(x,z)=>({...sample(x,z)!,woodland:0})
  player.position.z=128
  expect(run(2).states.has('flee')).toBeTruthy()
  expect(animal.position.z).toBeGreaterThan(131)
})

test('occluded rabbit neither changes fox investigation nor receives an alarm',()=>{
  const solo=forest(),mixed=forest(6,0,true)
  mixed.world.visible=()=>false
  const rabbit=mixed.population.residents[1]
  for(let i=0;i<60;i++){
    solo.run(.1)
    mixed.run(.1)
    expect(mixed.fox.state).toBe(solo.fox.state)
    expect(mixed.animal.position).toEqual(solo.animal.position)
    expect(['alert','freeze','flee']).not.toContain(rabbit.rabbit!.state)
  }
  expect(mixed.population.size).toBe(2)
})

test('a spotted rabbit flees a pursuit and a close player interrupts the hunt',()=>{
  const {run,fox,population,player,animal}=forest(6,0,true)
  const rabbit=population.residents[1]
  expect(run(.4).states.has('stalk')).toBeTruthy()
  expect(fox.prey).toBe(rabbit)
  expect(run(2).states.has('chase')).toBeTruthy()
  expect(rabbit.rabbit!.state).toBe('flee')
  Object.assign(player.position,animal.position)
  expect(run(.5).states.has('flee')).toBeTruthy()
  expect(fox.prey).toBeUndefined()
})

function corneredRabbit(){
  const scene=forest(6,0,true)
  const {world}=scene
  const sample=world.sample
  world.sample=(x,z)=>x<33.9 || Math.abs(z-130)>.45 ? null : sample(x,z)
  return scene
}

test('cornered rabbit is captured once and replenished only out of sight',()=>{
  const {run,population,refresh,player}=corneredRabbit()
  const rabbit=population.residents[1]
  const fox=population.residents[0]
  let launched=false
  for(let i=0;i<240 && population.isActive(rabbit);i++){
    run(.05)
    if(fox.fox!.state==='pounce')launched=true
  }
  expect(launched).toBeTruthy()
  expect(fox.fox!.state).toBe('feed')
  expect(fox.fox!.meal).toBe(rabbit)
  const landing={...fox.position}
  run(2)
  expect(fox.position).toEqual(landing)
  run(4)
  expect(fox.fox!.meal).toBeUndefined()
  expect(population.isActive(rabbit)).toBeFalsy()
  refresh()
  expect(population.size).toBe(1)
  run(92)
  population.refresh(player.position,()=>true)
  expect(population.size).toBe(1)
  refresh()
  expect(population.size).toBe(2)
  expect(rabbit.rabbit!.state).toBe('idle')
})

for(const changeTier of [false,true]){
  test(`far pounce lands after six steps ${changeTier?'across tiers':'at distance'}`,()=>{
    const {fox,run,player}=corneredRabbit()
    for(let i=0;i<240 && fox.state!=='pounce';i++)run(.05)
    expect(fox.state).toBe('pounce')
    run(.15)
    expect(fox.pouncePhase).toBeCloseTo(.5)
    if(changeTier)player.position.z=100
    run(.15)
    expect(fox.state).toBe('feed')
  })
}

test('capture cooldown survives streaming and restores the same rabbit once, away from the player',()=>{
  const {run,population,refresh,player}=corneredRabbit()
  const rabbit=population.residents[1]
  const home=rabbit.home
  for(let i=0;i<240 && population.isActive(rabbit);i++)run(.05)
  expect(population.isActive(rabbit)).toBe(false)
  run(80)
  player.position.z=0
  refresh()
  expect(population.size).toBe(0)
  run(9.95)
  player.position.z=65
  refresh()
  expect(population.isActive(rabbit)).toBe(false)
  run(.05)
  population.refresh(rabbit.position,()=>false)
  expect(population.isActive(rabbit)).toBe(false)
  population.refresh(player.position,()=>true)
  expect(population.isActive(rabbit)).toBe(false)
  for(let i=0;i<20;i++)refresh()
  expect(population.isActive(rabbit)).toBe(true)
  expect(rabbit.home).toBe(home)
  expect(population.size).toBe(2)
})
