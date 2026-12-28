import { disturbance } from './threats'
import { TroutBehavior } from './troutBehavior'
import { DuckBehavior } from './duckBehavior'
import type { AquaticWorld } from './aquaticMotion'
import { GullBehavior } from './gullBehavior'
import { RobinBehavior } from './robinBehavior'
import { FlightWorld } from './flightWorld'
import { PerchSystem } from './perching'
import type { Solid } from '../island/scenery'
import { SquirrelMotion } from './squirrelMotion'
import { FoxBehavior } from './foxBehavior'
import { RabbitBehavior } from './rabbitBehavior'
import { DeerResponse } from './response'
import { DeerRoutine } from './routine'
import { GroundMotion, type GroundWorld } from './movement'
import { starts } from '../island/starts'
import { discoveries } from '../island/finds'
import { waterAt } from '../island/waterSurface'
import { extent } from '../island/terrain'
import { sites } from '../landmarks/sites'
import { affinity, type HabitatSample } from './habitat'
import { wildlifeRandom, type WildlifeSimulation } from './simulation'
import { groundProfiles, preferences, walksOnGround, type Resident } from './species'
import { distanceSq, HomeGrid, type Location } from './spatial'
import type { Animal, Environment, Point } from './types'

type Candidate = Location & { sample:HabitatSample, region:number }
export type Territory = Location & { id:string, species:Resident, radius:number, region:number }
export interface Individual extends Animal {
  species: Resident
  disturbance?:()=>Individual|undefined
  motion?: GroundMotion
  trout?: TroutBehavior
  duck?: DuckBehavior
  gull?: GullBehavior
  robin?: RobinBehavior
  squirrel?: SquirrelMotion
  fox?: FoxBehavior
  rabbit?: RabbitBehavior
  routine?: DeerRoutine
  response?: DeerResponse
  home: Territory
}

// A lake can straddle several regions. Cap each basin separately so one
// productive lake cannot consume the whole freshwater budget.
export const basinLimits = {duck:4,trout:8}
export function basin({x,z}:Location) {
  return waterAt(x,z).lake>.5 ? (x>60 ? 'eastern' : 'main') : 'river'
}

export const regionLimit = 12
export const spawnBuffer = 10
const regionWidth=64
const regionsAcross=2*extent/regionWidth
const protectedStarts=Object.values(starts).map(([x,z])=>({x,z}))

function candidates(sample:Environment['sample'],random:()=>number) {
  const points:Candidate[]=[]
  const grid=new HomeGrid<Candidate>()
  // Exclude every start so switching development viewpoints preserves the seed.
  for (let z=-extent;z<extent;z+=5) {
    for (let x=-extent;x<extent;x+=5) {
      const point={x:x+random()*5,z:z+random()*5}
      if (point.x**2+point.z**2>(extent-12)**2 || protectedStarts.some(start=>distanceSq(point,start)<spawnBuffer**2) ||
          discoveries.some(d=>distanceSq(point,d)<4**2) ||
          sites.some(site=>distanceSq(point,site)<11**2)) continue
      const h=sample(point.x,point.z)
      if (!h || h.excluded || h.shore<0) continue
      const region=Math.floor((point.z+extent)/regionWidth)*regionsAcross+Math.floor((point.x+extent)/regionWidth)
      const candidate={...point,sample:h,region}
      points.push(candidate)
      grid.add(candidate)
    }
  }
  return {points,grid}
}

function placementHeight(species:Resident,ground:number) {
  return species==='duck' ? 0 : species==='trout' ? ground*.5 : ground
}

// Only probe the footprint of shortlisted individuals, not every grid sample.
const directions=[[1,0],[-1,0],[0,1],[0,-1]]
function fits(sample:Environment['sample'],species:Resident,point:Candidate) {
  // A one-metre habitat grade can hide a steep face under a small body.
  // Require a little margin for turning away from the initial position.
  if (walksOnGround(species)) {
    const {x,z}=point, r=groundProfiles[species].radius
    const left=sample(x-r,z), right=sample(x+r,z), back=sample(x,z-r), front=sample(x,z+r)
    if (!left || !right || !back || !front) return false
    const dx=right.y-left.y, dz=front.y-back.y
    if (Math.hypot(dx,dz)>2*r*preferences[species].maxGrade*.9) return false
  }
  const radius=preferences[species].clearance
  const y=placementHeight(species,point.sample.y)
  for (const [dx,dz] of directions) {
    const edge=sample(point.x+dx*radius,point.z+dz*radius)
    if (!edge) return false
    if (species==='duck' || species==='trout') {
      if (edge.y>=y-.08) return false
    } else if (edge.y<=0 || Math.abs(edge.y-y)>=radius) return false
  }
  return true
}

export function distribute(sample:Environment['sample'],seed:number) {
  const random=wildlifeRandom(seed)
  const {points,grid}=candidates(sample,random)
  const residents:Individual[]=[]
  const occupied=new HomeGrid<Location>()
  const homes=new HomeGrid<Territory>()
  const totals=new Map<number,number>()
  const neighbors:Candidate[]=[], nearby:Location[]=[], territories:Territory[]=[]
  const maxRadius=Math.max(...Object.values(preferences).map(p=>p.radius))

  for (const species of Object.keys(preferences) as Resident[]) {
    const p=preferences[species]
    const ranked:{point:Candidate,score:number}[]=[]
    for (const point of points) {
      const weight=affinity(p,point.sample)
      if (weight>0) ranked.push({point,score:weight*(.5+random())})
    }
    ranked.sort((a,b)=>b.score-a.score)
    const counts=new Map<number,number>()
    const waters=new Map<string,number>()
    const waterLimit=species==='duck' || species==='trout' ? basinLimits[species] : 0
    // Leave room for one minimum flock per remaining basin. Retry in
    // score order without reservations if a basin cannot support a flock.
    const firstPass=ranked.length
    const basins=species==='duck' ? new Set(ranked.map(({point})=>basin(point))).size : 0
    let count=0, groups=0
    for (const [rank,{point}] of ranked.entries()) {
      const {x,z,region}=point
      const [min,max]=p.group
      if (p.limit-count<min) break
      const local=counts.get(region)??0, total=totals.get(region)??0
      const water=waterLimit ? basin(point) : ''
      const used=waters.get(water)??0
      const reserve=basins && rank<firstPass
        ? (basins-waters.size-(used ? 0 : 1))*min : 0
      if(p.limit-count-reserve<min){
        ranked.push(ranked[rank])
        continue
      }
      const capacity=Math.min(p.limit-count-reserve,p.regional-local,regionLimit-total,max,waterLimit ? waterLimit-used : max)
      if (capacity<min) continue
      homes.nearby(point,p.radius+maxRadius,territories)
      if (territories.some(t=>t.species===species && distanceSq(t,point)<(t.radius+p.radius)**2)) continue
      occupied.nearby(point,2,nearby)
      if (nearby.length || !fits(sample,species,point)) continue
      let size=min+Math.floor(random()*(capacity-min+1))
      // Use spare places in the last school when too few would remain
      // for another school in this basin or on the island.
      if(species==='trout' && Math.min(waterLimit-used,p.limit-count)-size<min)size=capacity
      const members=[point]
      if (size>1) {
        grid.nearby(point,p.radius,neighbors)
        neighbors.sort((a,b)=>distanceSq(a,point)-distanceSq(b,point))
        for (const other of neighbors) {
          if (other.region!==region || (waterLimit && basin(other)!==water) || !affinity(p,other.sample) ||
              members.some(m=>distanceSq(m,other)<4)) continue
          occupied.nearby(other,2,nearby)
          if (nearby.length || !fits(sample,species,other)) continue
          members.push(other)
          if (members.length===size) break
        }
      }
      if (members.length<min) continue
      const home={id:`${species}-${groups++}`,species,x,z,region,radius:p.radius}
      homes.add(home)
      for (const member of members) {
        const y=placementHeight(species,member.sample.y)
        const position={x:member.x,y,z:member.z}
        occupied.add(position)
        residents.push({id:`${species}:${count++}`,species,home,position})
      }
      if (waterLimit) waters.set(water,used+members.length)
      counts.set(region,local+members.length)
      totals.set(region,total+members.length)
      // Preserve the first fox territory and favour a clearing for the second.
      if(species==='fox' && count===1){
        const rabbits=residents.filter(a=>a.species==='rabbit')
        const index=ranked.findIndex(({point},i)=>{
          if(i<=rank || counts.has(point.region) || distanceSq(point,home)<(2*p.radius)**2)return false
          const nearest=Math.min(...rabbits.map(a=>distanceSq(point,a.position)))
          return nearest>=8**2 && nearest<=13**2 && fits(sample,species,point)
        })
        if(index>rank)ranked.splice(rank+1,0,...ranked.splice(index,1))
      }
    }
  }
  return residents
}

// Keep identities and homes across exits. Only the nearby subset is registered
// with the fixed-step manager. The index follows their current positions.
export class Population {
  private grid=new HomeGrid<Location & {animal:Individual}>()
  private nearby:Array<Location & {animal:Individual}>=[]
  private perches?:PerchSystem
  private active=new Map<Individual,()=>void>()
  private absent=new Map<Individual,number>()
  private initialized=false
  private disposed=false

  constructor(private manager:WildlifeSimulation,readonly residents:readonly Individual[],world?:GroundWorld, hour=()=>14, solids?:readonly Solid[],aquatic?:AquaticWorld) {
    const groups=new Map<string,Individual[]>()
    const neighbors:typeof this.nearby=[]
    const awake=(animal:Individual)=>manager.isAwake(animal.id)
    const crossing:Individual[]=[]
    for (const animal of residents) {
      const item={...animal.position,animal}
      this.grid.add(item)
      if (!world) continue
      const species=animal.species
      let seed=manager.seed
      for (const letter of animal.id) seed=Math.imul(seed,31)+letter.charCodeAt(0)
      const moved=()=>this.grid.move(item,animal.position)
      if(species!=='fox' && species!=='rabbit'){
        animal.disturbance=()=>{
          this.grid.nearby(item,species==='trout'?2.4:9,neighbors)
          return disturbance(animal,neighbors,world,awake)
        }
      }
      if(species==='trout' && aquatic){
        const school=groups.get(animal.home.id)??[]
        school.push(animal)
        groups.set(animal.home.id,school)
        animal.trout=new TroutBehavior(animal,aquatic,school,wildlifeRandom(seed),moved)
        continue
      }
      if((species==='robin'||species==='gull'||(species==='duck'&&aquatic)) && solids){
        if(!this.perches){
          const air=new FlightWorld(world.height,solids,(x,y,z,r)=>world.structure(x,y-r,z,r),
            (x,y,z,r)=>{
              // Birds and bank-walking ducks share the same ground footprints.
              this.grid.nearby({x,z},r+groundProfiles.deer.radius,neighbors)
              for(const other of neighbors){
                const a=other.animal
                if(!walksOnGround(a.species)||!this.active.has(a))continue
                const radius=groundProfiles[a.species].radius
                const dy=Math.max(0,Math.abs(y-a.position.y-radius)-radius)
                if(dy*dy+distanceSq(other,{x,z})<(r+radius)**2)return true
              }
              return false
            })
          this.perches=new PerchSystem(air,solids)
        }
        if(species==='duck'&&aquatic){
          const flock=groups.get(animal.home.id)??[]
          flock.push(animal)
          groups.set(animal.home.id,flock)
          animal.duck=new DuckBehavior(animal,world,aquatic,this.perches,wildlifeRandom(seed),hour,moved,flock)
        }else if(species==='gull'){
          const flock=groups.get(animal.home.id)??[]
          flock.push(animal)
          groups.set(animal.home.id,flock)
          animal.gull=new GullBehavior(animal,world,this.perches,wildlifeRandom(seed),hour,moved,flock)
        }else animal.robin=new RobinBehavior(animal,world,this.perches,wildlifeRandom(seed),hour,moved)
        continue
      }
      if(!walksOnGround(species))continue
      const nearestVisible=(kind:'fox'|'rabbit',range:number)=>{
        this.grid.nearby(item,range,neighbors)
        let closest:Individual|undefined
        let best=Infinity
        for(const {animal:other} of neighbors){
          if(animal.fox?.prey && animal.fox.prey!==other)continue
          if(other.species!==kind || !this.active.has(other))continue
          const d=distanceSq(item,other.position)
          if(d>=best || (world.visible && !world.visible(animal.position,other.position,kind==='fox'?.27:.43)))continue
          closest=other
          best=d
        }
        return closest
      }
      const occupied=(x:number,z:number,radius:number)=>{
        const point={x,z}
        this.grid.nearby(point,radius+1,neighbors)
        for (const other of neighbors) {
          if (other===item || this.absent.has(other.animal)) continue
          if((other.animal.squirrel?.airborne || other.animal.robin?.aloft || other.animal.gull?.aloft || other.animal.duck?.aloft) && other.animal.position.y>animal.position.y+1)continue
          const name=other.animal.species
          const padding=animal.fox?.state==='pounce' && animal.fox.prey===other.animal ? 0 : .25
          const separation=radius+(walksOnGround(name) ? groundProfiles[name].radius : .2)+padding
          if (distanceSq(other,point)<separation**2 && distanceSq(other,point)<=distanceSq(other,item)) return true
        }
        return false
      }
      // Only steer ordinary ground routes. Hops and committed hunts keep
      // their own direction and still check every step against occupancy.
      const traffic=()=>{
        this.grid.nearby(item,2.5,neighbors)
        crossing.length=0
        for(const {animal:other} of neighbors){
          if(other.species===species || other.trout || !awake(other))continue
          if(Math.abs(other.position.y-animal.position.y)>1)continue
          crossing.push(other)
        }
        return crossing
      }
      if(species==='squirrel' && solids){
        const squirrel=new SquirrelMotion(animal,world,wildlifeRandom(seed),occupied,moved,solids)
        animal.squirrel=animal.motion=squirrel
        squirrel.traffic=traffic
        animal.update=(dt,env,tier)=>{
          if(tier!=='dormant')squirrel.update(dt,hour(),env.player)
        }
        continue
      }
      animal.motion=new GroundMotion(animal,species,world,wildlifeRandom(seed),occupied,moved)
      if(species==='fox'){
        const fox=new FoxBehavior(animal,world,wildlifeRandom(Math.imul(seed,0x9e3779b1)))
        animal.fox=fox
        animal.update=(dt,env,tier)=>{
          if(tier==='dormant')return
          fox.update(dt,hour(),env.player,()=>nearestVisible('rabbit',15),prey=>{
            const remove=this.active.get(prey)
            if(!remove)return false
            remove()
            this.active.delete(prey)
            prey.rabbit!.resetAfterCapture()
            this.absent.set(prey,this.manager.seconds+90)
            return true
          })
        }
      }
      if(species==='rabbit'){
        const rabbit=new RabbitBehavior(animal,world,wildlifeRandom(Math.imul(seed,0x9e3779b1)),source=>{
          this.grid.nearby(item,6,neighbors)
          for(const other of neighbors){
            if(other!==item && this.active.has(other.animal))other.animal.rabbit?.hear(source)
          }
        },goal=>{
          this.grid.nearby(goal,1,neighbors)
          return neighbors.some(other=>other!==item && !this.absent.has(other.animal) && other.animal.species==='rabbit' &&
            distanceSq(goal,other)<distanceSq(item,other))
        })
        animal.rabbit=rabbit
        animal.update=(dt,env,tier)=>{
          if(tier!=='dormant')rabbit.update(dt,hour(),env.player,()=>nearestVisible('fox',9))
        }
      }
      if(species==='deer'){
        animal.motion.traffic=traffic
        const group=groups.get(animal.home.id)??[]
        for(const member of group){
          member.motion!.companions.push(animal)
          animal.motion.companions.push(member)
        }
        group.push(animal)
        groups.set(animal.home.id,group)
        const routine=new DeerRoutine(animal,animal.motion,world,wildlifeRandom(seed^0xabcde))
        animal.routine=routine
        const response=new DeerResponse(animal.position,animal.motion,routine,world,(source,strong)=>{
          this.grid.nearby(item,strong ? 13 : 9,neighbors)
          for(const other of neighbors){
            if(other!==item && this.active.has(other.animal)) other.animal.response?.hear(source,strong)
          }
        },wildlifeRandom(Math.imul(seed,0x9e3779b1)^0x237bc)())
        animal.response=response
        animal.update=(dt,env,tier)=>{
          if(tier==='dormant') return
          const now=hour()
          response.update(dt,now,env.player,animal.disturbance)
          routine.update(dt,now,response.state!=='calm')
        }
      }
    }
  }

  get air(){return this.perches?.world}
  get size() { return this.active.size }
  isActive(animal:Individual) { return this.active.has(animal) }

  refresh(player:Point,visible:(position:Point)=>boolean) {
    if (this.disposed) return
    for (const [animal,remove] of this.active) {
      if (distanceSq(player,animal.position)+(player.y-animal.position.y)**2>100**2 && !visible(animal.position)) {
        animal.trout?.setTier('dormant')
        animal.duck?.setTier('dormant')
        animal.gull?.setTier('dormant')
        animal.robin?.setTier('dormant')
        remove()
        this.active.delete(animal)
      }
    }
    this.grid.nearby(player,85,this.nearby)
    for (const {animal} of this.nearby) {
      if (this.active.has(animal)) continue
      if (distanceSq(player,animal.position)+(player.y-animal.position.y)**2>85**2) continue
      if (this.initialized && visible(animal.position)) continue
      if(this.absent.has(animal)){
        if(this.manager.seconds<this.absent.get(animal)! || distanceSq(player,animal.position)<spawnBuffer**2)continue
        const local:typeof this.nearby=[]
        this.grid.nearby(animal.position,2,local)
        if(local.some(o=>o.animal!==animal && !this.absent.has(o.animal)))continue
        this.absent.delete(animal)
      }
      this.active.set(animal,this.manager.register(animal.trout??animal.duck??animal.gull??animal.robin??animal))
    }
    this.initialized=true
  }

  dispose() {
    this.disposed=true
    for (const remove of this.active.values()) remove()
    this.active.clear()
    this.absent.clear()
    for (const animal of this.residents) {
      animal.trout?.motion.dispose()
      delete animal.trout
      animal.duck?.release()
      delete animal.duck
      animal.gull?.release()
      delete animal.gull
      animal.robin?.release()
      delete animal.robin
      delete animal.disturbance
      delete animal.motion
      if(animal.squirrel){
        delete animal.squirrel
        delete animal.update
      }
      if(animal.fox){
        delete animal.fox
        delete animal.update
      }
      if(animal.rabbit){
        delete animal.rabbit
        delete animal.update
      }
      if(animal.routine){
        delete animal.response
        delete animal.routine
        delete animal.update
      }
    }
    this.perches?.dispose()
  }
}
