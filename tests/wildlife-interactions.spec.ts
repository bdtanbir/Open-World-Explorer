import {expect,test} from '@playwright/test'
import {Vector3} from 'three'
import {Population,type Individual} from '../src/wildlife/population'
import {WildlifeSimulation} from '../src/wildlife/simulation'
import {createPlayerSnapshot} from '../src/wildlife/types'
import {AquaticWorld,AquaticMotion} from '../src/wildlife/aquaticMotion'
import {WaterWakes} from '../src/island/waterWakes'
import type {GroundWorld} from '../src/wildlife/movement'

function resident(species:Individual['species'],x:number,z=130):Individual{
  return {species,id:`${species}:0`,position:{x,y:4,z},
    home:{x,z,species,id:species,radius:16,region:0}}
}

function clearing(animals:Individual[],visible=true){
  const player=createPlayerSnapshot()
  player.position={x:40,y:4,z:112}
  const terrain:GroundWorld={height:()=>4,structure:()=>false,visible:()=>visible,
    sample:()=>({woodland:.6,tree:8,rock:6,y:4,bank:40,shore:50,slope:0,suitable:true,excluded:false})}
  const sim=new WildlifeSimulation(player,terrain.sample)
  const water=new AquaticWorld(()=>({surface:4,depth:1,bed:3}),[],new WaterWakes())
  const pop=new Population(sim,animals,terrain,()=>10,[],water)
  pop.refresh(player.position,()=>false)
  function run(ticks:number){
    for(let i=0;i<ticks;i++){
      sim.advance(.05)
      sim.updateVisuals()
    }
  }
  return {run,player,terrain,pop,water}
}

test('visible fox startles grounded birds and a squirrel, then pressure expires',()=>{
  for(const species of ['robin','gull','squirrel','duck'] as const){
    const fox=resident('fox',40),a=resident(species,43)
    const {run,terrain}=clearing([fox,a])
    const listener=a[species]!
    run(6)
    expect(listener.threatened,species).toBe(true)
    expect(fox.fox!.prey).toBeUndefined()
    terrain.visible=()=>false
    run(80)
    expect(listener.threatened,species).toBe(false)
  }
})

test('deer watches the fox without passing a second-hand alarm to companions',()=>{
  const fox=resident('fox',40),near=resident('deer',43),other=resident('deer',48)
  const companion:Individual={...other,id:'deer:1',home:near.home}
  const {run,terrain}=clearing([fox,near,companion])
  run(13)
  expect(near.response!.state).toBe('alert')
  expect(companion.response!.fear).toBe(0)
  terrain.visible=()=>false
  run(130)
  expect(near.response!.state).toBe('calm')
})

test('sensing ignores an occluded, sleeping or dormant fox',()=>{
  const fox=resident('fox',40),bird=resident('robin',44)
  const {run,terrain,player}=clearing([fox,bird],false)
  run(4)
  expect(bird.robin!.threatened).toBe(false)
  terrain.visible=()=>true
  fox.fox!.state='sleep'
  expect(bird.disturbance!()).toBeUndefined()
  fox.fox!.state='chase'
  expect(bird.disturbance!()).toBe(fox)
  player.position={x:127,y:4,z:130}
  run(1)
  expect(bird.disturbance!()).toBeUndefined()
})

test('nearby fleeing mammals are local disturbances, not new predators',()=>{
  const deer=resident('deer',40),rabbit=resident('rabbit',45),bird=resident('robin',43)
  const {run}=clearing([deer,rabbit,bird])
  run(1)
  deer.response!.state='flee'
  expect(bird.disturbance!()).toBe(deer)
  deer.response!.state='calm'
  rabbit.rabbit!.state='flee'
  expect(bird.disturbance!()).toBe(rabbit)
  expect(deer.disturbance!()).toBeUndefined()
})

test('birds and shore walkers avoid ground footprints while preserving overhead clearance',()=>{
  const deer=resident('deer',40),bird=resident('robin',44)
  const {pop}=clearing([deer,bird])
  const air=pop.air!
  expect(air.clear(new Vector3(40,4.35,130),.1)).toBe(false)
  expect(air.clear(new Vector3(40,6,130),.1)).toBe(true)
  const bank=new AquaticWorld(()=>({surface:0,bed:4,depth:0}),[],new WaterWakes())
  const m=new AquaticMotion('walker',bank,{radius:.175,draft:0,turnRate:4,speed:1.2,
    acceleration:2,verticalSpeed:1,bank:{speed:1,maxGrade:.48}},40,128,0,0,air.occupied)
  m.setTier('near')
  m.seek(40,132)
  for(let i=0;i<140;i++){
    m.steer()
    m.step(.05)
    expect(Math.hypot(m.position.x-40,m.position.z-130)).toBeGreaterThan(.72)
  }
  expect(m.position.z).toBeGreaterThan(130)
})

test('a moving duck scatters nearby trout and they resume schooling when clear',()=>{
  const duck=resident('duck',103,75),fish=resident('trout',106,75)
  const {player,run,terrain}=clearing([duck,fish])
  const sample=terrain.sample
  terrain.sample=(x,z)=>({...sample(x,z)!,y:-1})
  player.position={x:100,y:4,z:75}
  let escaped=false
  for(let i=0;i<80;i++){
    run(1)
    if(fish.trout!.activity==='escape'){
      expect(duck.duck!.disturbingWater).toBe(true)
      expect(Math.hypot(fish.position.x-100,fish.position.z-75)).toBeGreaterThan(3)
      escaped=true
      break
    }
  }
  expect(escaped).toBe(true)
  player.position.z=92
  // Wait for the duck to leave the encounter before checking recovery.
  for(let i=0;i<240 && duck.duck!.disturbingWater;i++)run(1)
  expect(duck.duck!.disturbingWater).toBe(false)
  run(32)
  expect(fish.trout!.activity).toBe('school')
})

test('ground separation steers around a different species without adding herd members',()=>{
  const deer=resident('deer',40),rabbit=resident('rabbit',42)
  const {run}=clearing([deer,rabbit])
  run(2)
  const m=deer.motion!
  expect(m.companions).toHaveLength(0)
  expect(m.traffic!()).toContain(rabbit)
  const start={...deer.position}
  m.resume()
  expect(m.setDestination({x:46,z:130},false,1.95)).toBe(true)
  m.holding=false
  let detour=0
  for(let i=0;i<120 && deer.position.x<44;i++){
    m.steer()
    m.step(.05)
    const d=Math.hypot(deer.position.x-rabbit.position.x,deer.position.z-rabbit.position.z)
    detour=Math.max(detour,Math.abs(deer.position.z-start.z))
    expect(d).toBeGreaterThan(1)
  }
  expect(deer.position.x).toBeGreaterThan(start.x+2.5)
  expect(detour).toBeGreaterThan(.5)
})
