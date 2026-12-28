import { test,expect } from '@playwright/test'
import { generateTerrain } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { starts } from '../src/island/starts'
import { sites } from '../src/landmarks/sites'
import { discoveries } from '../src/island/finds'
import { affinity,createHabitat } from '../src/wildlife/habitat'
import { basin,basinLimits,distribute,Population,regionLimit,spawnBuffer } from '../src/wildlife/population'
import { preferences, type Resident } from '../src/wildlife/species'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { distanceSq } from '../src/wildlife/spatial'
import { createPlayerSnapshot } from '../src/wildlife/types'

function island() {
  const terrain=generateTerrain()
  const {solids}=scenery(terrain.height)
  const sample=createHabitat(terrain.height,solids)
  const start=performance.now()
  const animals=distribute(sample,11107)
  console.log('Population',animals.length,'generation ms',performance.now()-start)
  return {sample,animals,solids}
}

test('seeded groups respect island, regional and freshwater budgets',()=>{
  const {sample,animals}=island()
  expect(distribute(sample,11107)).toEqual(animals)
  expect(distribute(sample,11108)).not.toEqual(animals)
  expect(new Set(animals.map(a=>a.id)).size).toBe(animals.length)
  const minima:Record<Resident,number>={deer:6,rabbit:12,fox:3,squirrel:8,robin:14,gull:6,duck:6,trout:16}
  for (const region of new Set(animals.map(a=>a.home.region))) {
    expect(animals.filter(a=>a.home.region===region).length).toBeLessThanOrEqual(regionLimit)
  }
  for (const name of Object.keys(preferences) as Resident[]) {
    const p=preferences[name]
    const group=animals.filter(a=>a.species===name)
    expect(group.length).toBeGreaterThanOrEqual(minima[name])
    expect(group.length).toBeLessThanOrEqual(p.limit)
    if (name==='duck' || name==='trout') {
      for (const water of ['main','eastern','river']) {
        const count=group.filter(a=>basin(a.position)===water).length
        expect(count).toBeGreaterThan(0)
        expect(count).toBeLessThanOrEqual(basinLimits[name])
      }
    }
    const homes=[...new Set(group.map(a=>a.home))]
    for (const home of homes) {
      const members=group.filter(a=>a.home===home)
      expect(members.length).toBeGreaterThanOrEqual(p.group[0])
      expect(members.length).toBeLessThanOrEqual(p.group[1])
      expect(group.filter(a=>a.home.region===home.region).length).toBeLessThanOrEqual(p.regional)
      expect(members.every(a=>distanceSq(a.position,home)<=p.radius**2)).toBe(true)
      expect(homes.every(t=>t===home || distanceSq(home,t)>=(2*p.radius)**2)).toBe(true)
    }
  }
})

test('individuals clear actual scenery, landmarks, starts and incompatible terrain',()=>{
  const {sample,animals,solids}=island()
  for (const a of animals) {
    const p=a.position, config=preferences[a.species]
    const h=sample(p.x,p.z)!
    expect([p.x,p.y,p.z].every(Number.isFinite)).toBe(true)
    expect(affinity(config,h)).toBeGreaterThan(0)
    // Check physical clearance independently of the candidate's centre score.
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const edge=sample(p.x+dx*config.clearance,p.z+dz*config.clearance)!
      if (a.species==='duck' || a.species==='trout') {
        expect(edge.y,a.id).toBeLessThan(p.y-.08)
      } else {
        expect(edge.y,a.id).toBeGreaterThan(0)
        expect(Math.abs(edge.y-p.y),a.id).toBeLessThan(config.clearance)
      }
    }
    expect(solids.every(s=>distanceSq(s,p)>=(s.radius+config.clearance)**2)).toBe(true)
    expect(sites.every(s=>distanceSq(s,p)>=121)).toBe(true)
    expect(discoveries.every(s=>distanceSq(s,p)>=16)).toBe(true)
    expect(Object.values(starts).every(([x,z])=>distanceSq({x,z},p)>=spawnBuffer**2)).toBe(true)
    expect(animals.every(b=>a===b || distanceSq(b.position,p)>=4)).toBe(true)
    if (a.species==='duck' || a.species==='trout') {
      expect(h.bank).toBeLessThan(0)
      expect(p.y).toBeGreaterThan(h.y)
      if (a.species==='duck') expect(p.y).toBe(0)
      else expect(p.y).toBeLessThan(0)
    } else {
      expect(p.y).toBe(h.y)
      expect(h.suitable).toBe(true)
      if (a.species==='gull') expect(h.shore).toBeLessThan(13)
      if (a.species==='squirrel') expect(h.tree).toBeLessThan(2.8)
    }
  }
})

test('visible entries wait, boundary hysteresis preserves identities and cleanup is final',()=>{
  const {sample,animals}=island()
  const player=createPlayerSnapshot()
  const manager=new WildlifeSimulation(player,sample)
  const animal=animals[0]
  const population=new Population(manager,[animal])
  let released=0
  animal.dispose=()=>{released++}
  function visit(distance:number,visible=false) {
    population.refresh({...animal.position,x:animal.position.x+distance},()=>visible)
    return manager.diagnostics().count
  }
  expect(visit(120)).toBe(0)
  expect(visit(80,true)).toBe(0)
  expect(visit(80,true)).toBe(0)
  expect(visit(80)).toBe(1)
  expect(visit(95)).toBe(1)
  expect(visit(104,true)).toBe(1)
  expect(visit(104)).toBe(0)
  expect(visit(75)).toBe(1)
  expect(population.isActive(animal)).toBe(true)
  population.dispose()
  population.dispose()
  expect(visit(30)).toBe(0)
  expect(released).toBe(2)
  manager.dispose()
})

test('rapid traversal keeps the active subset bounded without duplicating records',()=>{
  const {sample,animals}=island()
  const player=createPlayerSnapshot()
  const manager=new WildlifeSimulation(player,sample)
  const population=new Population(manager,animals)
  const hidden=()=>false
  let peak=0
  const start=performance.now()
  for (let i=0;i<1000;i++) {
    Object.assign(player.position,animals[i%animals.length].position)
    population.refresh(player.position,hidden)
    manager.advance(.25)
    manager.updateVisuals()
    peak=Math.max(peak,population.size)
  }
  console.log('1000 refreshes and 5000 ticks ms',performance.now()-start,'peak',peak)
  expect(peak).toBeLessThan(animals.length)
  expect(manager.diagnostics().count).toBe(population.size)
  for (const a of animals) {
    const distance=distanceSq(a.position,player.position)+(a.position.y-player.position.y)**2
    if (distance<=85**2) expect(population.isActive(a)).toBe(true)
    if (distance>100**2) expect(population.isActive(a)).toBe(false)
  }
  population.dispose()
  expect(manager.diagnostics().count).toBe(0)
  manager.dispose()
})

test('viable eastern lake retains a flock when higher ranked waters compete for ducks',()=>{
  const {sample}=island()
  for(const seed of [11108,11111,11114]){
    const ducks=distribute(sample,seed).filter(a=>a.species==='duck')
    for(const water of ['main','river','eastern']){
      const flock=ducks.filter(a=>basin(a.position)===water)
      expect.soft(flock.length,seed+' '+water).toBeGreaterThanOrEqual(preferences.duck.group[0])
      expect(flock.length).toBeLessThanOrEqual(basinLimits.duck)
    }
  }
})

test('last trout school uses viable space that cannot fit a separate school',()=>{
  const {sample}=island()
  const trout=distribute(sample,11139).filter(a=>a.species==='trout')
  expect(trout).toHaveLength(preferences.trout.limit)
  for(const fish of trout){
    const {x,z}=fish.position
    expect(affinity(preferences.trout,sample(x,z)!)).toBeGreaterThan(0)
    expect(trout.filter(a=>basin(a.position)===basin(fish.position)).length).toBeLessThanOrEqual(basinLimits.trout)
    expect(trout.filter(a=>a.home===fish.home).length).toBeLessThanOrEqual(preferences.trout.group[1])
  }
})
