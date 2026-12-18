import { test,expect } from '@playwright/test'
import { generateTerrain } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { createHabitat } from '../src/wildlife/habitat'
import { Population,distribute } from '../src/wildlife/population'
import { createWaterSampler } from '../src/island/waterSurface'
import { WaterWakes } from '../src/island/waterWakes'
import { AquaticWorld } from '../src/wildlife/aquaticMotion'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'

const {height}=generateTerrain()
const {solids}=scenery(height)
const sample=createHabitat(height,solids)

function setup(x=-2,z=104){
  let time=0
  const water=createWaterSampler(height,()=>time)
  const world=new AquaticWorld(water,solids,new WaterWakes())
  const player=createPlayerSnapshot()
  Object.assign(player.position,{x,z})
  const sim=new WildlifeSimulation(player,sample)
  const residents=distribute(sample,11107).filter(a=>a.species==='trout')
  const pop=new Population(sim,residents,{height,sample,structure:()=>false,visible:()=>true},()=>14,solids,world)
  pop.refresh(player.position,()=>false)
  function step(){
    time+=.05
    world.wakes.advance(.05)
    sim.advance(.05)
    sim.updateVisuals()
  }
  return {world,water,player,pop,step,fish:residents.map(a=>a.trout!)}
}

test('river school climbs the current, feeds, rests and jumps within the real column',()=>{
  const {water,step,fish,pop,world}=setup()
  const first=fish[8],start=first.position.z
  const seen=new Set<string>()
  let shallow=1,bedGap=1,airGap=1,peak=0
  for(let i=0;i<1800;i++){
    step()
    if(i===60)expect(first.position.z).toBeLessThan(start-.8)
    for(const f of fish.slice(8,11)){
      seen.add(f.activity)
      const {x,y,z}=f.center,yaw=f.motion.pose.yaw
      shallow=Math.min(shallow,water(x,z)!.depth)
      peak=Math.max(peak,y)
      // Sweep the snout, dorsal tip, peduncle and both tail lobes.
      for(const [along,up] of [[.145,0],[.008,.053],[0,-.04],[-.105,0],[-.165,.034],[-.165,-.034]]){
        const forward=along*Math.cos(f.pitch)+up*Math.sin(f.pitch)
        const h=y+up*Math.cos(f.pitch)-along*Math.sin(f.pitch)
        const w=water(x+forward*Math.sin(yaw),z+forward*Math.cos(yaw))!
        bedGap=Math.min(bedGap,h-w.bed)
        if(f.activity!=='jump')airGap=Math.min(airGap,w.surface-h)
      }
    }
  }
  expect([...seen]).toEqual(expect.arrayContaining(['school','feed','rise','rest','jump']))
  expect(shallow).toBeLessThan(.45)
  expect(peak).toBeGreaterThan(.2)
  expect(first.splashes).toBeGreaterThan(0)
  expect(bedGap).toBeGreaterThan(0)
  expect(airGap).toBeGreaterThan(0)
  pop.dispose()
  expect(world.size).toBe(0)
  expect(world.wakes.count.value).toBe(0)
})

test('player approach triggers accelerated escape and distant removal freezes the resident',()=>{
  const {fish,player,pop,step}=setup()
  const f=fish[8],p=f.position
  Object.assign(player.position,{x:p.x,z:p.z+1})
  const start=p.z
  step()
  expect(f.activity).toBe('escape')
  expect(Math.hypot(f.motion.velocity.x,f.motion.velocity.z)).toBeCloseTo(2.4*.05)
  for(let i=0;i<20;i++)step()
  expect(p.z).toBeLessThan(start-.7)
  player.position.x=190
  pop.refresh(player.position,()=>false)
  const frozen=p.clone()
  for(let i=0;i<50;i++)step()
  expect(f.tier).toBe('dormant')
  expect(p.equals(frozen)).toBe(true)
  expect(height(-30,-65)).toBeGreaterThan(0)
  expect(f.motion.seek(-30,-65)).toBe(false)
  pop.dispose()
})

test('western branch school swims against the westward current',()=>{
  const {fish,step,pop}=setup(-110,46)
  const school=fish.slice(14,17)
  const meanX=()=>school.reduce((sum,f)=>sum+f.position.x,0)/school.length
  const start=meanX()
  for(let i=0;i<60;i++)step()
  expect(meanX()).toBeGreaterThan(start+.4)
  pop.dispose()
})

test('bank margin admits a narrow wet channel and rejects the adjoining shoal',()=>{
  const {water,fish,pop}=setup()
  const f=fish[8],z=107
  let x=f.position.x
  while(x>0 && water(x,z)!.depth>.265)x-=.01
  expect(water(x,z)!.depth).toBeGreaterThan(.244)
  expect(f.motion.seek(x,z,.4)).toBe(true)
  while(x>0 && water(x,z)!.depth>.23)x-=.01
  expect(water(x,z)!.depth).toBeLessThan(.244)
  expect(f.motion.seek(x,z,.4)).toBe(false)
  pop.dispose()
})
