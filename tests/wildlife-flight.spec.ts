import { test,expect } from '@playwright/test'
import { Vector3 } from 'three'
import { FlightMotion } from '../src/wildlife/flightMotion'
import { FlightWorld } from '../src/wildlife/flightWorld'
import { PerchSystem } from '../src/wildlife/perching'
import { agile,broad } from '../src/wildlife/flightFixtures'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'

function flight(profile=agile,w=new FlightWorld(()=>2,[])){
  const perches=new PerchSystem(w,[])
  const m=new FlightMotion('a',profile,perches,w.ground(0,0,0,profile)!)
  function run(n:number){
    for(let i=0;i<n;i++){m.steer();m.step(.05);m.interpolate(1)}
  }
  return {m,perches,run}
}

test('flight uses fixed steps, bounded banking and a consistent phase at 30/60/120 fps',()=>{
  function trace(fps:number){
    const {m}=flight()
    const player=createPlayerSnapshot()
    const sim=new WildlifeSimulation<{id:string,species:string,position:Vector3,motion:FlightMotion}>(player,()=>null)
    sim.register({id:'fixture:0',species:'fixture',position:m.position,motion:m})
    m.launch()
    m.flyTo(new Vector3(10,6,12))
    const result=[]
    let peak=0
    for(let i=0;i<fps*3;i++){
      sim.advance(1/fps)
      sim.updateVisuals()
      peak=Math.max(peak,Math.abs(m.pose.bank))
      if((i+1)%(fps/10)===0)result.push([...m.position.toArray(),m.pose.phase].map(v=>v.toFixed(5)))
    }
    expect(peak).toBeGreaterThan(.1)
    expect(peak).toBeLessThanOrEqual(agile.maxBank)
    return result
  }
  expect(trace(30)).toEqual(trace(60))
  expect(trace(120)).toEqual(trace(60))
})

test('powered climb, escape acceleration and glide respect profile limits',()=>{
  for(const p of [agile,broad]){
    const {m,run}=flight(p)
    expect(m.launch()).toBe(true)
    m.flyTo(new Vector3(0,12,30),'escape')
    let last=0
    for(let i=0;i<70;i++){
      run(1)
      expect(m.speed-last).toBeLessThanOrEqual(p.acceleration*.05+1e-6)
      expect(m.velocity.y).toBeLessThanOrEqual(p.climbRate+1e-6)
      last=m.speed
    }
    expect(m.speed).toBeGreaterThan(p.cruiseSpeed)
    m.flyTo(new Vector3(0,2,100),'glide')
    run(20)
    expect(m.state).toBe('glide')
    expect(m.velocity.y).toBeCloseTo(-m.speed/p.glideRatio,5)
    expect(m.flyTo(new Vector3(Infinity,2,0))).toBe(false)
  }
})

test('sweeps detect rocks, rising terrain, thin structures, water and world limits',()=>{
  const w=new FlightWorld((x,z)=>x>4?-4:z>5?6:2,[{x:0,y:3,z:2,kind:'rock',tree:false,radius:.55}],
    (x,_y,z,r)=>x< -1 && Math.abs(z-2.13)<r)
  const path=(x:number,y:number,end:number)=>w.corridor(new Vector3(x,y,0),new Vector3(x,y,end),.13)
  expect(path(0,3,4)).toBe(false)
  expect(path(-2,3,4)).toBe(false)
  expect(path(2,3,6)).toBe(false)
  expect(path(2,7,6)).toBe(true)
  expect(path(6,-1,6)).toBe(false)
  expect(path(6,1,6)).toBe(true)
  expect(w.ground(6,0,0,agile)).toBeUndefined()
  expect(w.ground(255,0,0,agile)).toBeUndefined()
})

test('far-tier steering still checks intervening steps and avoids a rock',()=>{
  const rock={x:0,y:3,z:6,kind:'rock' as const,tree:false,radius:.8}
  const {m}=flight(agile,new FlightWorld(()=>2,[rock]))
  m.launch()
  m.flyTo(new Vector3(0,3.4,18))
  let gap=Infinity
  for(let i=0;i<100;i++){
    if(i%8===0)m.steer()
    m.step(.05)
    gap=Math.min(gap,m.position.distanceTo(rock)-rock.radius)
  }
  expect(gap).toBeGreaterThanOrEqual(agile.bodyRadius)
  expect(m.position.z).toBeGreaterThan(8)
})

test('blocked launch stays grounded, optional run stays dry before lifting off',()=>{
  let wall=false
  const {m,run}=flight({...agile,launchRun:.8},new FlightWorld(()=>2,[],()=>wall))
  wall=true
  expect(m.launch()).toBe(false)
  wall=false
  expect(m.launch()).toBe(true)
  run(11)
  expect(m.position.z).toBeGreaterThan(0)
  expect(m.position.y).toBeCloseTo(2+agile.footDrop)
  run(20)
  expect(m.position.y).toBeGreaterThan(2.6)
})

test('26 active fixtures share bounded probes, vertical separation and disposal',()=>{
  const w=new FlightWorld(()=>2,[]),sites=new PerchSystem(w,[])
  const flyers=Array.from({length:26},(_,i)=>{
    const p=i<18?agile:broad
    return new FlightMotion(String(i),p,sites,w.ground(i*2,0,0,p)!)
  })
  expect(w.clear(new Vector3(0,2.2,0),.15)).toBe(false)
  expect(w.clear(new Vector3(0,5,0),.15)).toBe(true)
  for(const m of flyers){
    expect(m.launch()).toBe(true)
    m.flyTo(new Vector3(m.position.x,6,90))
  }
  let max=0
  const start=performance.now()
  for(let i=0;i<160;i++){
    const before=w.probes
    for(const m of flyers){m.steer();m.step(.05);m.interpolate(.5)}
    max=Math.max(max,w.probes-before)
  }
  console.log({fixtures:flyers.length,ticks:160,ms:performance.now()-start,maxProbes:max})
  expect(max).toBeLessThan(26*100)
  for(const m of flyers){
    expect(m.position.z).toBeGreaterThan(20)
    m.dispose()
    expect(w.clear(m.position,.1)).toBeTruthy()
  }
  expect(sites.size).toBe(0)
})

test('a dry endpoint cannot authorize a launch run across water',()=>{
  const profile={...agile,launchRun:1.25}
  const {m}=flight(profile,new FlightWorld((_x,z)=>z>.5&&z<.85?-1:2,[]))
  expect(m.launch()).toBe(false)
  expect(m.state).toBe('grounded')
})

test('dormancy stops travel and stale disposal leaves the replacement claim intact',()=>{
  const {m,perches,run}=flight()
  const start=m.origin!
  m.launch()
  run(30)
  m.setTier('dormant')
  const distance=m.distance
  run(80)
  expect(m.distance).toBe(distance)
  m.setTier('near')
  run(1)
  expect(m.distance-distance).toBeGreaterThan(0)
  expect(m.distance-distance).toBeLessThan(.3)
  m.dispose()
  const replacement=new FlightMotion('a',agile,perches,start)
  m.dispose()
  expect(perches.holds(start,'a')).toBeTruthy()
  replacement.dispose()
})

test('a steep short Robin approach reaches gate height before passing the branch',()=>{
  const profile={...agile,bodyRadius:.033,foldedWidth:.076,wingspan:.23,footDrop:.052,
    launchDistance:.62,minClearance:.48,cruiseSpeed:3.35,climbRate:3.8,landingSpeed:.39,
    deceleration:9,acceleration:9}
  const tree={kind:'oak' as const,tree:true,x:-1.16,y:2,z:3.6,radius:.27,angle:0,
    limbs:[{start:new Vector3(0,3.4,0),end:new Vector3(2,3.4,0),base:.1,tip:.06,trunk:new Vector3(0,3.7,0)}]}
  const w=new FlightWorld(()=>2,[tree])
  const sites=new PerchSystem(w,[tree])
  const [branch]=sites.candidates(tree,2,profile)
  const site={...branch,exit:branch.exit.clone().negate()}
  const m=new FlightMotion('test',profile,sites,w.ground(0,0,0,profile)!)
  expect(m.launch()).toBeTruthy()
  for(let i=0;i<120 && !m.settled;i++){
    if(m.state==='climb'&&!m.destination)expect(m.land(site)).toBeTruthy()
    m.steer()
    m.step(.05)
    expect(m.state).not.toBe('goAround')
  }
  expect(m.state).toBe('perched')
})
