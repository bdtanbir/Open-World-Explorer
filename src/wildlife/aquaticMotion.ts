import { MathUtils,Vector3 } from 'three'
import type { Solid } from '../island/scenery'
import type { createWaterSampler } from '../island/waterSurface'
import type { WaterWakes } from '../island/waterWakes'
import { HomeGrid } from './spatial'
import type { Tier } from './types'

type Water=ReturnType<typeof createWaterSampler>
type Body={id:string,x:number,y:number,z:number,radius:number}
type Obstruction=(x:number,y:number,z:number,radius:number)=>boolean
const {clamp,lerp,smoothstep}=MathUtils
const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle))

// Body centre coordinates in metres. Zero requested depth means floating
// at the configured draft. Omit bank locomotion for water-only bodies.
export interface AquaticProfile {
  radius:number
  draft:number
  speed:number
  acceleration:number
  turnRate:number
  verticalSpeed:number
  bank?:{speed:number,maxGrade:number}
}

export class AquaticWorld {
  private fixed=new HomeGrid<Solid>()
  private traffic=new HomeGrid<Body>()
  private bodies=new Map<string,Body>()
  private nearby:Solid[]=[]
  private neighbors:Body[]=[]
  private widest=0
  private largest=0
  constructor(readonly sample:Water,solids:readonly Solid[],readonly wakes:WaterWakes,
    private obstructed:Obstruction=()=>false){
    for(const solid of solids){
      this.fixed.add(solid)
      this.largest=Math.max(this.largest,solid.radius)
    }
  }
  get size(){return this.bodies.size}
  register(id:string,p:Vector3,radius:number){
    if(this.bodies.has(id))throw Error('Duplicate swimmer')
    const body={id,x:p.x,y:p.y,z:p.z,radius}
    this.bodies.set(id,body)
    this.traffic.add(body)
    this.widest=Math.max(this.widest,radius)
  }
  move(id:string,p:Vector3){
    const body=this.bodies.get(id)!
    this.traffic.move(body,p)
    body.y=p.y
  }
  release(id:string){
    const body=this.bodies.get(id)
    if(body)this.traffic.remove(body)
    this.bodies.delete(id)
    this.wakes.release(id)
  }
  clear(id:string,p:Vector3,r:number){
    if(this.obstructed(p.x,p.y,p.z,r))return false
    this.fixed.nearby(p,r+this.largest,this.nearby)
    for(const s of this.nearby){
      const dy=s.tree?Math.min(0,p.y-s.y):p.y-s.y
      if((s.x-p.x)**2+dy*dy+(s.z-p.z)**2<(r+s.radius)**2)return false
    }
    this.traffic.nearby(p,r+this.widest,this.neighbors)
    for(const b of this.neighbors)if(b.id!==id && p.distanceToSquared(b)<(r+b.radius)**2)return false
    return true
  }
}

export class AquaticMotion {
  readonly position=new Vector3()
  readonly pose={position:new Vector3(),yaw:0,pitch:0}
  readonly velocity=new Vector3()
  private previous=new Vector3()
  private candidate=new Vector3()
  private goal=new Vector3()
  private yaw=0
  private previousYaw=0
  private desired=0
  private speed=0
  private heave=0
  private depth=0
  private cooldown=0
  private tier:Tier='near'
  private disposed=false
  private blocked=false
  state:'land'|'wade'|'surface'|'submerged'='land'
  get arrived(){
    const p=this.position
    if(Math.hypot(this.goal.x-p.x,this.goal.z-p.z)>=.09 || this.speed>=.1)return false
    const w=this.world.sample(p.x,p.z)
    return !!w && Math.abs(this.level(w)-p.y)<.035
  }

  private level(w:NonNullable<ReturnType<Water>>){
    return Math.max(w.bed+this.profile.radius,w.surface-Math.max(this.depth,this.profile.draft))
  }

  constructor(readonly id:string,readonly world:AquaticWorld,readonly profile:AquaticProfile,
    x:number,z:number,depth=0,yaw=0,private bankOccupied?:Obstruction){
    const {radius,draft,speed,acceleration,turnRate,verticalSpeed,bank}=profile
    if(![radius,speed,acceleration,turnRate,verticalSpeed,...(bank?[bank.speed,bank.maxGrade]:[])]
      .every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(depth+draft+yaw)||depth<0||draft<0)
      throw Error('Invalid aquatic profile or start')
    this.depth=depth
    this.previousYaw=this.desired=this.yaw=yaw
    const water=world.sample(x,z)
    if(!water||!this.supported(water.depth))throw Error('Insufficient water')
    this.position.set(x,this.level(water),z)
    if(!world.clear(id,this.position,radius))throw Error('Occupied start')
    this.previous.copy(this.position)
    this.goal.copy(this.position)
    world.register(id,this.position,radius)
    this.classify(water)
    this.interpolate(1)
  }

  private supported(depth:number){
    const {bank,radius,draft}=this.profile
    return !!bank || depth>=radius+draft
  }
  seek(x:number,z:number,depth=0){
    if(this.disposed||!Number.isFinite(depth)||depth<0)return false
    const w=this.world.sample(x,z)
    if(!w||!this.supported(w.depth))return false
    this.goal.set(x,0,z)
    this.depth=depth
    return true
  }

  private classify(w:NonNullable<ReturnType<Water>>){
    const {radius,draft}=this.profile
    this.state=w.depth===0?'land':w.depth<radius+draft?'wade':
      w.surface-this.position.y>radius+.015?'submerged':'surface'
  }

  // Probe the entire chord in body-sized increments. Look-ahead uses the
  // same constraints as committed movement, even at the slowest steering tier.
  private path(yaw:number,length:number,dt:number){
    const {radius,bank,verticalSpeed}=this.profile
    const count=Math.max(1,Math.ceil(length/radius))
    if(count>96)return false
    const p=this.position,q=this.candidate.copy(p)
    const dx=Math.sin(yaw)*length/count,dz=Math.cos(yaw)*length/count
    const rise=verticalSpeed*dt/count
    for(let i=0;i<count;i++){
      const x=q.x+dx,z=q.z+dz,w=this.world.sample(x,z)
      if(!w||!this.supported(w.depth))return false
      const floor=w.bed+radius
      if(floor>q.y+rise+.00001)return false
      if(bank && floor>=w.surface-this.profile.draft){
        const last=this.world.sample(q.x,q.z)!
        if(Math.abs(w.bed-last.bed)>bank.maxGrade*length/count+.00001)return false
      }
      q.set(x,Math.max(q.y,floor),z)
      if(bank && w.depth<=radius+this.profile.draft && this.bankOccupied?.(x,q.y,z,radius))return false
      if(!this.world.clear(this.id,q,radius))return false
    }
    return true
  }

  steer(){
    if(this.disposed||this.tier==='dormant')return
    const p=this.position,dx=this.goal.x-p.x,dz=this.goal.z-p.z
    const distance=Math.hypot(dx,dz)
    const ahead=Math.min(distance,.35+this.speed*.45+this.speed**2/(2*this.profile.acceleration))
    this.blocked=false
    if(distance<.09)return
    const direct=Math.atan2(dx,dz)
    for(const offset of [0,.47,-.47,.95,-.95,1.57,-1.57,2.25,-2.25]){
      const yaw=direct+offset
      if(this.path(yaw,ahead,ahead/Math.max(.2,this.speed))){
        this.desired=yaw
        return
      }
    }
    this.blocked=true
  }

  step(dt:number){
    if(this.disposed||this.tier==='dormant'||!(dt>0&&dt<=.25))return
    const p=this.position,c=this.profile
    this.previous.copy(p)
    this.previousYaw=this.yaw
    const turn=wrap(this.desired-this.yaw)
    this.yaw+=clamp(turn,-dt*c.turnRate,dt*c.turnRate)
    const water=this.world.sample(p.x,p.z)!
    const blend=smoothstep(water.depth,0,c.radius+c.draft)
    const cruise=lerp(c.bank?.speed??c.speed,c.speed,blend)
    const range=Math.max(0,Math.hypot(this.goal.x-p.x,this.goal.z-p.z)-.04)
    const desired=this.blocked?0:Math.min(cruise,Math.sqrt(2*c.acceleration*range))*Math.max(0,Math.cos(turn))
    this.speed+=clamp(desired-this.speed,-c.acceleration*dt,c.acceleration*dt)
    if(this.path(this.yaw,Math.min(range,this.speed*dt),dt)){
      p.copy(this.candidate)
    }else{
      this.speed=0
      this.steer()
    }
    const w=this.world.sample(p.x,p.z)!
    const floor=w.bed+c.radius
    const target=this.level(w)
    // Critically damped heave, capped dive rate and hard bed/surface limits.
    this.heave=clamp(this.heave+(64*(target-p.y)-16*this.heave)*dt,-c.verticalSpeed,c.verticalSpeed)
    const y=c.bank && w.depth<=c.radius+c.draft ? floor :
      clamp(p.y+this.heave*dt,floor,Math.max(floor,w.surface))
    const steps=Math.ceil(Math.abs(y-p.y)/c.radius)
    const start=p.y
    for(let i=1;i<=steps;i++){
      const next=lerp(start,y,i/steps)
      if(!this.world.clear(this.id,this.candidate.set(p.x,next,p.z),c.radius)){
        this.heave=0
        break
      }
      p.y=next
    }
    this.velocity.subVectors(p,this.previous).divideScalar(dt)
    this.world.move(this.id,p)
    const before=this.state
    this.classify(w)
    this.cooldown-=dt
    if(this.tier!=='far' && this.state!=='land' && this.state!=='submerged' &&
       (before!==this.state||this.cooldown<=0)){
      const strength=before!==this.state?.95:Math.min(.85,.12+.48*this.speed)
      this.world.wakes.emit(this.id,p.x,p.z,strength)
      this.cooldown=this.speed<.08?1.25:this.tier==='mid'?.48:.18
    }
  }
  interpolate(alpha:number){
    this.pose.position.lerpVectors(this.previous,this.position,alpha)
    this.pose.yaw=lerp(this.previousYaw,this.yaw,alpha)
    this.pose.pitch=-Math.atan2(this.velocity.y,Math.max(.6,this.speed))
  }
  setTier(tier:Tier){
    if(this.disposed||tier===this.tier)return
    this.tier=tier
    if(tier==='dormant'){
      this.previous.copy(this.position)
      this.previousYaw=this.yaw
      this.world.wakes.release(this.id)
    }else this.steer()
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    this.world.release(this.id)
  }
}
