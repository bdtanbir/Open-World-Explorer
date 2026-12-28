import { test,expect } from '@playwright/test'
import { generateTerrain } from '../src/island/terrain'
import { scenery, type Solid } from '../src/island/scenery'
import { createHabitat } from '../src/wildlife/habitat'
import { GroundMotion, type GroundWorld } from '../src/wildlife/movement'
import { distribute, Population, type Individual } from '../src/wildlife/population'
import { WildlifeSimulation, wildlifeRandom } from '../src/wildlife/simulation'
import { distanceSq } from '../src/wildlife/spatial'
import { groundProfiles, preferences, type GroundSpecies } from '../src/wildlife/species'
import { createPlayerSnapshot } from '../src/wildlife/types'

const flat=()=>4
function fixture(height:(x:number,z:number)=>number=flat,solids:Solid[]=[],x=40,z=130) {
  const player=createPlayerSnapshot()
  player.position={x,y:height(x,z),z}
  const sample=createHabitat(height,solids)
  const world:GroundWorld={height,structure:()=>false,sample(x,z) {
    const h=sample(x,z)
    return h && {...h,woodland:.4}
  }}
  const animal:Individual={id:'deer:0',species:'deer',position:{...player.position},
    home:{id:'deer-0',species:'deer',region:0,x,z,radius:17}}
  const manager=new WildlifeSimulation(player,world.sample)
  const motion=new GroundMotion(animal,'deer',world,wildlifeRandom(1),()=>false,()=>{})
  animal.motion=motion
  manager.register(animal)
  function frame(dt=.05) {
    manager.advance(dt)
    manager.updateVisuals()
  }
  return {animal,motion,world,frame}
}

test('steers around tree and rock footprints',()=>{
  for (const tree of [true,false]) {
    const solid:Solid={x:44,z:130,y:4,tree,kind:tree?'pine':'rock',radius:tree?.5:1.25}
    const {animal,motion,frame}=fixture(flat,[solid])
    const goal={x:49,z:130}
    expect(motion.setDestination(goal)).toBe(true)
    let closest=Infinity, gap=Infinity
    for(let i=0;i<360;i++){
      frame()
      closest=Math.min(closest,Math.sqrt(distanceSq(solid,animal.position))-solid.radius)
      gap=Math.min(gap,Math.sqrt(distanceSq(goal,animal.position)))
      if(gap<.2)break
    }

    expect(closest).toBeGreaterThanOrEqual(groundProfiles.deer.radius)
    expect(gap).toBeLessThan(.2)
  }
})

test('contact, orientation, smooth heading, speed and travel agree at 30, 60 and 120 fps',()=>{
  const height=(x:number,z:number)=>4+.14*(x-40)+.07*(z-130)
  const frames=[30,60,120].map(fps=>{
    const {animal,motion,frame}=fixture(height)
    expect(motion.setDestination({x:49,z:130})).toBe(true)
    let yaw=motion.pose.heading
    let error=0, turn=0, speed=0
    for(let i=0;i<fps*6;i++) {
      frame(1/fps)
      const p=motion.pose
      error=Math.max(error,Math.abs(p.y-height(p.x,p.z)),
        Math.abs(Math.tan(p.pitch)-.14*Math.sin(p.heading)-.07*Math.cos(p.heading)),
        Math.abs(Math.tan(p.roll)-.14*Math.cos(p.heading)+.07*Math.sin(p.heading)))
      turn=Math.max(turn,Math.abs(p.heading-yaw)*fps)
      speed=Math.max(speed,p.speed)
      yaw=p.heading
    }
    expect(error).toBeLessThan(1e-8)
    expect(turn).toBeLessThanOrEqual(groundProfiles.deer.turn+.0001)
    expect(speed).toBeLessThanOrEqual(groundProfiles.deer.speed)
    expect(motion.pose.distance).toBeGreaterThan(5)
    return animal.position
  })
  expect(frames[0]).toEqual(frames[1])
  expect(frames[1]).toEqual(frames[2])
})

test('real island ground residents traverse safely together',()=>{
  const {height}=generateTerrain()
  const {solids}=scenery(height)
  const sample=createHabitat(height,solids)
  const animals=distribute(sample,11107)
  const player=createPlayerSnapshot()
  const manager=new WildlifeSimulation(player,sample)
  const population=new Population(manager,animals,{sample,height,structure:()=>false})
  const walkers=animals.filter(a=>a.motion)
  expect(walkers.length).toBe(animals.filter(a=>a.species in groundProfiles).length)
  let peak=0,steps=0,elapsed=0
  for (const focus of walkers) {
    Object.assign(player.position,focus.position)
    population.refresh(player.position,()=>false)
    peak=Math.max(peak,walkers.filter(a=>population.isActive(a)).length)
    for (let i=0;i<160;i++) {
      const start=performance.now()
      manager.advance(.05)
      manager.updateVisuals()
      elapsed+=performance.now()-start
      for(const a of walkers) {
        if(!population.isActive(a)) continue
        steps++
        const p=a.position
        const h=sample(p.x,p.z)!
        const radius=groundProfiles[a.species as GroundSpecies].radius
        if(!h.suitable || h.excluded || h.y!==p.y || h.bank<radius || h.slope>preferences[a.species].maxGrade ||
           Math.min(h.tree,h.rock)<radius || distanceSq(a.home,p)>a.home.radius**2) throw Error(a.id+' '+JSON.stringify(h))
        for(const b of walkers) {
          if(a!==b && distanceSq(p,b.position)<(radius+groundProfiles[b.species as GroundSpecies].radius)**2) throw Error(a.id+' overlaps '+b.id)
        }
      }
    }
  }
  console.log({peak,steps,elapsed,ticks:manager.diagnostics().ticks,shortest:Math.min(...walkers.map(a=>a.motion!.pose.distance))})
  expect(walkers.every(a=>a.motion!.pose.distance>2)).toBeTruthy()
  population.dispose()
  expect(manager.diagnostics().count).toBe(0)
  manager.dispose()
})

test('rejects water, cliff faces, protected sites and invalid coordinates',()=>{
  const {motion,world,frame,animal}=fixture()
  for (const goal of [{x:Infinity,z:0},{x:257,z:130},{x:40,z:0},{x:NaN,z:130}]) {
    expect(motion.setDestination(goal)).toBe(false)
  }
  const terrain=generateTerrain()
  const lake=fixture(terrain.height,[],10,53)
  expect(lake.motion.setDestination({x:10,z:39})).toBe(false)
  const river=fixture(terrain.height,[],0,134)
  expect(river.motion.setDestination({x:11,z:134})).toBe(false)
  const steep=fixture(x=>4+Math.max(0,x-44)*1.3)
  expect(steep.motion.setDestination({x:46,z:130})).toBe(false)
  const gate=fixture(flat,[],-40,138)
  expect(gate.motion.setDestination({x:-40,z:126})).toBe(false)
  let queries=0
  gate.world.structure=(x,_y,z,r)=>{
    queries++
    return Math.hypot(x+40,z-134)<r+.8
  }
  expect(gate.motion.setDestination({x:-40,z:134})).toBe(false)
  expect(gate.motion.setDestination({x:-35,z:133})).toBe(true)
  for(let i=0;i<150;i++){
    gate.frame()
    const p=gate.animal.position
    if (Math.hypot(p.x+40,p.z-134)<1.35) throw Error('entered structure')
  }
  expect(queries).toBeGreaterThan(1)

  // Obstruction appears after the path has already been chosen.
  expect(motion.setDestination({x:49,z:130})).toBe(true)
  for(let i=0;i<30;i++) frame()
  const before={...animal.position}
  const sample=world.sample
  world.sample=()=>null
  for(let i=0;i<90;i++) frame()
  expect(animal.position).toEqual(before)
  expect(motion.recoveries).toBeGreaterThan(0)
  world.sample=sample
  let maxStep=0
  for(let i=0;i<140;i++){
    const prev={...animal.position}
    frame()
    maxStep=Math.max(maxStep,Math.sqrt(distanceSq(prev,animal.position)))
  }
  expect(maxStep).toBeLessThanOrEqual(groundProfiles.deer.speed*.05+.00001)
  expect(distanceSq(animal.position,before)).toBeGreaterThan(1)
})

test('crosses a safe woodland margin and returns toward its home',()=>{
  const {animal,motion,world,frame}=fixture()
  const sample=world.sample
  world.sample=(x,z)=>{
    const h=sample(x,z)
    return h && {...h,woodland:x>42 && x<44 ? .05 : .4}
  }
  expect(motion.setDestination({x:43,z:130})).toBe(false)
  expect(motion.setDestination({x:46,z:130})).toBe(true)
  let crossed=false
  for(let i=0;i<160;i++){
    frame()
    if(animal.position.x>45) crossed=true
  }
  expect(crossed).toBe(true)
  const returning=fixture()
  returning.animal.position.x+=15.5
  for(let i=0;i<240;i++) returning.frame()
  expect(distanceSq(returning.animal.position,returning.animal.home)).toBeLessThan(40)
})

test('moving across a grid cell changes reactivation location without reseeding',()=>{
  const {animal,world}=fixture(flat,[],47,130)
  const player=createPlayerSnapshot()
  Object.assign(player.position,animal.position)
  // Keep the player behind the travel corridor so this tests grid movement.
  player.position.x-=16
  const manager=new WildlifeSimulation(player,world.sample)
  const population=new Population(manager,[animal],world)
  population.refresh(player.position,()=>false)
  const motion=animal.motion!
  expect(motion.setDestination({x:54,z:130})).toBe(true)
  for(let i=0;i<240 && animal.position.x<51;i++) manager.advance(.05)
  expect(animal.position.x).toBeGreaterThanOrEqual(51)
  player.position.x=180
  population.refresh(player.position,()=>false)
  expect(population.size).toBe(0)
  player.position.x=134
  population.refresh(player.position,()=>false)
  expect(population.size).toBe(1)
  expect(animal.motion).toBe(motion)
  population.dispose()
  manager.dispose()
})

test('river and lake routes stay above the water plane along the real banks',()=>{
  const {height}=generateTerrain()
  for (const [x,z,tx,tz] of [[0,134,-3,129],[-8,53,-3,54]]) {
    const {motion,animal,frame}=fixture(height,[],x,z)
    expect(motion.setDestination({x:tx,z:tz})).toBe(true)
    let closest=Infinity
    for(let i=0;i<240;i++){
      frame()
      const p=animal.position
      if (p.y<=0 || p.y!==height(p.x,p.z)) throw Error('lost contact')
      closest=Math.min(closest,Math.hypot(p.x-tx,p.z-tz))
      if (closest<.2) break
    }
    expect(closest).toBeLessThan(.2)
  }
})

test('lower mountain woodland follows uneven mesh triangles between ticks',()=>{
  const {height}=generateTerrain()
  const sample=createHabitat(height,[])
  const animal:Individual={id:'fox:0',species:'fox',position:{x:86,y:height(86,-24),z:-24},
    home:{id:'fox-0',species:'fox',region:0,x:86,z:-24,radius:24}}
  const motion=new GroundMotion(animal,'fox',{height,sample,structure:()=>false},
    wildlifeRandom(1),()=>false,()=>{})
  expect(motion.setDestination({x:92,z:-24})).toBe(true)
  let error=0
  for(let i=0;i<150;i++) {
    motion.steer()
    motion.step(.05)
    motion.interpolate(.5)
    const p=motion.pose
    error=Math.max(error,Math.abs(p.y-height(p.x,p.z)))
    if (p.x>91.7) break
  }
  expect(error).toBeLessThan(1e-8)
  expect(motion.pose.y).toBeGreaterThan(height(86,-24)+1)
})

test('a clear approach accelerates and brakes to a stop within the configured rate',()=>{
  const {motion,frame}=fixture()
  expect(motion.setDestination({x:46,z:130})).toBe(true)
  let peak=0,change=0
  for (let i=0;i<200;i++) {
    const before=motion.pose.speed
    frame()
    peak=Math.max(peak,motion.pose.speed)
    change=Math.max(change,Math.abs(motion.pose.speed-before))
    if (peak>1 && motion.pose.speed===0) break
  }
  expect(peak).toBeGreaterThan(1)
  expect(motion.pose.speed).toBe(0)
  expect(motion.pose.x).toBeCloseTo(46,0)
  expect(change).toBeLessThanOrEqual(groundProfiles.deer.acceleration*.05+1e-6)
})

test('optional destination speed bounds cruising and leaves default routes unchanged',()=>{
  for(const speed of [.49,2.15,undefined]){
    const {motion,frame}=fixture()
    const goal={x:49,z:130}
    for(const bad of [0,-1,Infinity,NaN])expect(motion.setDestination(goal,false,bad)).toBe(false)
    expect(motion.setDestination(goal,false,speed)).toBe(true)
    let peak=0
    for(let i=0;i<80;i++){
      frame()
      peak=Math.max(peak,motion.pose.speed)
    }
    if(speed)expect(peak).toBeCloseTo(speed,5)
    else {
      expect(peak).toBeGreaterThanOrEqual(.72*groundProfiles.deer.speed)
      expect(peak).toBeLessThanOrEqual(groundProfiles.deer.speed)
    }
  }
})

test('stationary visual frames reuse terrain contact until heading or position changes',()=>{
  let probes=0
  const {motion,animal}=fixture((x,z)=>{probes++;return 4+.1*(x-40)+.2*(z-130)})
  const initial={...motion.pose}
  probes=0
  for(let frame=0;frame<120;frame++){
    // Squirrel hops offset the rendered pose after each ground sample.
    motion.pose.y+=.1
    motion.interpolate((frame%3)/3)
  }
  expect(motion.pose).toEqual(initial)
  expect(probes).toBe(0)
  motion.respond(motion.yaw+.5,0)
  motion.step(.05)
  motion.interpolate(1)
  expect(motion.pose.pitch).not.toBe(initial.pitch)
  animal.position.x+=1
  motion.interpolate(1)
  expect(motion.pose.y).toBeCloseTo(4.1)
})
