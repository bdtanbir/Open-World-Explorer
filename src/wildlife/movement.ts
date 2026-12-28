import { RabbitHop } from './rabbitMovement'
import { discoveries } from '../island/finds'
import { sites } from '../landmarks/sites'
import { affinity } from './habitat'
import type { Individual } from './population'
import { groundProfiles, preferences, type GroundSpecies } from './species'
import { distanceSq, type Location } from './spatial'
import type { Environment, Point } from './types'

export interface GroundWorld {
  height(x:number,z:number):number
  sample:Environment['sample']
  visible?(from:Point,to:Readonly<Point>,eye:number):boolean
  structure(x:number,y:number,z:number,radius:number):boolean
}

const escapeAcceleration=5.5
const angles=[0,.48,-.48,.94,-.94,1.42,-1.42,2.1,-2.1,Math.PI]
const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle))
const clamp=(n:number,limit:number)=>Math.max(-limit,Math.min(limit,n))
const distance=(a:Location,b:Location)=>Math.sqrt(distanceSq(a,b))

// Heading zero points along +Z. Keep yaw unwrapped for interpolation.
export class GroundMotion {
  readonly pose:Point & {heading:number, pitch:number, roll:number, speed:number, distance:number}
  private readonly previous:Point
  private readonly origin:Point
  private readonly profile
  private readonly preference
  private readonly position
  private readonly home
  protected heading:number
  private previousHeading:number
  private desired:number
  private speed=0
  private previousSpeed=0
  private cruise=0
  private travelled=0
  private stride=0
  private target?:Location
  private side=1
  private remaining=Infinity
  private stalled=0
  private retry=0
  private blocked=false
  private readonly safe:Location
  recoveries=0
  private reacting=false
  private escapeSpeed=0
  private bankApproach=false
  holding=false
  readonly hop?:RabbitHop
  get idle() { return !this.hop?.busy && !this.target && this.speed===0 }
  get yaw() { return this.heading }
  protected get groundDistance() { return this.travelled }
  face(yaw:number) { this.desired=yaw }

  constructor(private animal:Individual,species:GroundSpecies,private world:GroundWorld,
              private random:()=>number,private occupied:(x:number,z:number,r:number)=>boolean,
              private moved:()=>void) {
    if(species==='rabbit')this.hop=new RabbitHop()
    this.position=animal.position
    this.home=animal.home
    this.profile=groundProfiles[species]
    this.preference=preferences[species]
    this.previous={...animal.position}
    this.origin={...animal.position}
    this.safe={...animal.position}
    this.heading=this.previousHeading=this.desired=random()*Math.PI*2
    this.pose={...animal.position,heading:this.heading,pitch:0,roll:0,speed:0,distance:0}
    this.interpolateGround(1)
  }

  // Core habitat is preferred for endpoints. A short crossing between
  // patches can use adjoining safe ground inside the same home territory.
  protected ground(x:number,z:number,endpoint=false,bank=this.bankApproach) {
    const {radius}=this.profile
    const h=this.world.sample(x,z)
    if (!h || !h.suitable || h.excluded || h.y>this.preference.maxHeight ||
        h.bank<radius || h.shore<radius || h.slope>this.preference.maxGrade ||
        Math.min(h.tree,h.rock)<radius+.04 || (endpoint && !affinity(this.preference,h))) return
    const point={x,z}
    const d=distanceSq(point,this.home)
    if (d>this.home.radius**2 && (endpoint || d>=distanceSq(this.position,this.home))) return
    if (discoveries.some(a=>distanceSq(a,point)<(radius+1.5)**2)) return
    if (sites.some(s=>distanceSq(s,point)<16**2) && this.world.structure(x,h.y,z,radius)) return
    if (this.occupied(x,z,radius)) return
    const height=this.world.height
    const left=height(x-radius,z), right=height(x+radius,z)
    const back=height(x,z-radius), front=height(x,z+radius)
    // Keep the entire footprint dry. Allow a smaller margin on the
    // drinking approach and while stepping back up from the waterline.
    const atBank=this.profile===groundProfiles.deer && h.shore>14 && (bank || this.position.y<.25)
    if (Math.min(left,right,back,front)<(atBank ? .008 : .08) ||
        Math.hypot(right-left,front-back)>2*radius*this.preference.maxGrade) return
    return h
  }

  setDestination(point:Location,bank=false,speed?:number) {
    if(speed!==undefined && (!Number.isFinite(speed) || speed<=0))return false
    if(this.hop)return false
    if(bank && (this.profile!==groundProfiles.deer || distanceSq(point,this.home)>this.home.radius**2)) return false
    if(!this.ground(point.x,point.z,!bank,bank)) return false
    this.bankApproach=bank
    this.target={x:point.x,z:point.z}
    this.cruise=speed??this.profile.speed*(.72+.28*this.random())
    this.remaining=distance(this.position,point)
    this.stalled=0
    this.retry=0
    this.side=this.random()<.5 ? -1 : 1
    return true
  }

  // Interrupt a route without snapping the current velocity or yaw.
  respond(yaw:number,speed:number) {
    if(!this.reacting){
      this.target=undefined
      this.retry=this.stalled=0
      this.bankApproach=false
      this.blocked=false
      this.holding=false
      this.reacting=true
    }
    this.escapeSpeed=speed
    this.desired=yaw
  }

  // Landing and capture share the 300 ms animation, shorter than a far decision.
  get requiresFixedUpdate(){return this.animal.fox?.state==='pounce'}

  landPounce(){
    this.speed=0
  }

  resume() {
    this.reacting=false
    this.blocked=false
  }

  companions:Individual[]=[]

  // Sample only at route boundaries. Follow a travelling companion loosely,
  // leaving room to forage around stationary animals and separated groups.
  private follow() {
    let x=0,z=0,count=0
    for(const other of this.companions){
      if(other.response?.state!=='calm') continue
      const m=other.motion!
      const lead=other.routine?.state==='wander' && m.speed>.4 ? 3 : 0
      x+=other.position.x+lead*Math.sin(m.yaw)
      z+=other.position.z+lead*Math.cos(m.yaw)
      count++
    }
    if(!count) return false
    const p=this.position
    const dx=x/count-p.x,dz=z/count-p.z
    const gap=Math.hypot(dx,dz)
    if(gap<4 || (gap<6 && this.random()<.4)) return false
    for(let i=0;i<4;i++){
      const yaw=Math.atan2(dx,dz)+(this.random()-.5)*(gap>8 ? .6 : 1.4)
      const length=Math.min(7,gap-2-this.random())
      const goal={x:p.x+length*Math.sin(yaw),z:p.z+length*Math.cos(yaw)}
      if(this.companions.every(a=>distanceSq(goal,a.position)>2.4**2) && this.setDestination(goal)) return true
    }
    return false
  }

  traffic?:()=>readonly Individual[]

  // Bend away before the hard footprint check. Limit the deflection so
  // pressure from behind cannot reverse an escape or prevent arrival.
  private spaced(yaw:number) {
    const crossing=this.traffic?.()
    const bias=this.separation(yaw,this.companions,3.5)
    return yaw+clamp(bias+(crossing?this.separation(yaw,crossing,2.5):0),.85)
  }

  private separation(yaw:number,others:readonly Individual[],range:number){
    let turn=0
    for(const other of others){
      const dx=other.position.x-this.position.x,dz=other.position.z-this.position.z
      const d=Math.hypot(dx,dz)
      if(d>=range) continue
      const angle=wrap(Math.atan2(dx,dz)-yaw)
      if(Math.abs(angle)<1.5) turn+=(angle<0?1:-1)*(range-d)*.55*Math.cos(angle)
    }
    return turn
  }

  private choose() {
    if(this.companions.length && this.follow()) return true
    const p=this.position
    if (distance(p,this.home)>.88*this.home.radius && distance(p,this.origin)>1 &&
        this.setDestination(this.origin)) return true
    for (let i=0;i<10;i++) {
      const yaw=this.heading+(this.random()-.5)*(i<4 ? 2.4 : 2*Math.PI)
      const length=Math.min(9,this.home.radius)*(.3+.65*this.random())
      if (this.setDestination({x:p.x+Math.sin(yaw)*length,z:p.z+Math.cos(yaw)*length})) return true
    }
    return distance(p,this.origin)>1 && this.setDestination(this.origin)
  }

  protected clear(yaw:number,length:number) {
    const dx=Math.sin(yaw), dz=Math.cos(yaw)
    const steps=Math.ceil(length/.32)
    let y=this.position.y
    for (let i=1;i<=steps;i++) {
      const t=length*i/steps
      const h=this.ground(this.position.x+dx*t,this.position.z+dz*t)
      if (!h || Math.abs(h.y-y)>this.preference.maxGrade*length/steps+.001) return false
      y=h.y
    }
    return true
  }

  planHop(yaw:number,length:number,speed:number){
    if(!this.hop || this.hop.busy || !Number.isFinite(yaw+length+speed) || length<=0 || speed<=0)return false
    if(!this.clear(yaw,length))return false
    this.hop.plan(yaw,length,speed)
    return true
  }

  steer() {
    if(this.hop)return
    if(this.reacting){
      if(!this.escapeSpeed || this.animal.fox?.state==='pounce') return
      // Probe to at least braking distance. Prefer a clear lateral exit
      // over turning back toward the disturbance.
      // Stop the steering probe before prey. Actual steps still enforce separation.
      const prey=this.animal.fox?.prey
      const ahead=Math.min(1.1+this.speed*this.speed/(2*escapeAcceleration),
        prey?Math.max(.05,distance(this.position,prey.position)-.85):Infinity)
      const heading=this.spaced(this.desired)
      for(const angle of angles){
        const yaw=heading+angle*this.side
        if(!this.clear(yaw,ahead)) continue
        this.desired=yaw
        this.blocked=false
        return
      }
      this.blocked=true
      return
    }
    if (this.holding || this.retry>0) return
    if (this.stalled>3) {
      this.recoveries++
      this.target=undefined
      this.bankApproach=false
      this.stalled=0
      this.blocked=false
      if (distance(this.position,this.safe)>.65) this.setDestination(this.safe)
    }
    if (!this.target && !this.choose()) {
      this.retry=.45+this.random()*.45
      return
    }
    const goal=this.target!
    const p=this.position
    let direct=Math.atan2(goal.x-p.x,goal.z-p.z)
    if(!this.bankApproach && distance(p,goal)>1) direct=this.spaced(direct)
    const ahead=Math.min(distance(p,goal),1.1+this.speed*.8)
    for (const angle of angles) {
      const yaw=direct+angle*this.side
      if (!this.clear(yaw,ahead)) continue
      this.desired=this.heading+wrap(yaw-this.heading)
      this.blocked=false
      return
    }
    this.blocked=true
  }

  step(dt:number) {
    const p=this.position, profile=this.profile
    Object.assign(this.previous,p)
    this.previousHeading=this.heading
    this.previousSpeed=this.speed
    this.stride=0
    this.retry=Math.max(0,this.retry-dt)
    if(this.hop){
      const turn=wrap((this.hop.busy ? this.hop.yaw : this.desired)-this.heading)
      this.heading+=clamp(turn,dt*10)
      if(this.hop.busy)this.desired=this.hop.yaw
      const length=this.hop.advance(dt,Math.abs(turn)<=dt*10)
      this.speed=length/dt
      if(length>0)this.move(length)
      return
    }
    if (!this.target && !this.reacting) {
      if(this.holding) this.heading+=clamp(wrap(this.desired-this.heading),dt*profile.turn)
      this.speed=0
      return
    }
    const gap=this.target ? distance(p,this.target) : Infinity
    if (gap<this.remaining-.08) {
      this.remaining=gap
      this.stalled=0
    } else if(!this.reacting) this.stalled+=dt
    const turn=wrap(this.desired-this.heading)
    const walkTurn=this.speed<.25 ? profile.turn : Math.min(profile.turn,this.speed/profile.turnRadius)
    const rate=this.reacting ? (this.escapeSpeed ? 3.4 : 1.8) : walkTurn
    this.heading+=clamp(turn,dt*rate)
    const stopDistance=this.bankApproach ? .035 : .16
    const braking=Math.sqrt(2*profile.acceleration*Math.max(0,gap-stopDistance))
    const cruise=this.reacting ? this.escapeSpeed : this.cruise
    const wanted=this.blocked ? 0 : Math.min(braking,cruise*Math.max(0,Math.cos(turn))**2)
    this.speed+=clamp(wanted-this.speed,(this.reacting ? escapeAcceleration : profile.acceleration)*dt)
    if (gap<stopDistance+.02 && this.speed<.001) {
      this.speed=0
      this.target=undefined
      this.bankApproach=false
      this.retry=.15+.45*this.random()
      return
    }
    if (this.speed<.001) return
    const length=Math.min(gap,this.speed*dt)
    this.move(length)
  }

  private move(length:number){
    const p=this.position
    const x=p.x+Math.sin(this.heading)*length,z=p.z+Math.cos(this.heading)*length
    const h=this.ground(x,z)
    if (!h || Math.abs(h.y-p.y)>length*this.preference.maxGrade+.0001) {
      this.hop?.stop()
      this.blocked=true
      this.speed=0
      return
    }
    if (distanceSq(this.safe,p)>3**2) Object.assign(this.safe,this.previous)
    this.stride=Math.hypot(length,h.y-p.y)
    this.travelled+=this.stride
    p.x=x
    p.y=h.y
    p.z=z
    this.moved()
  }

  interpolate(alpha:number) {
    this.interpolateGround(alpha)
  }

  // Island terrain is static. Keep contact separate from the animated pose
  // because squirrels add a hop offset after ground interpolation.
  private readonly contact={x:NaN,z:NaN,heading:NaN,y:0,pitch:0,roll:0}

  private interpolateGround(alpha:number) {
    this.hop?.interpolate(alpha)
    const pose=this.pose, from=this.previous, to=this.position
    pose.x=from.x+(to.x-from.x)*alpha
    pose.z=from.z+(to.z-from.z)*alpha
    pose.heading=this.previousHeading+(this.heading-this.previousHeading)*alpha
    pose.speed=this.previousSpeed+(this.speed-this.previousSpeed)*alpha
    pose.distance=this.travelled-this.stride*(1-alpha)
    const {x,z,heading}=pose
    const contact=this.contact
    if(x!==contact.x || z!==contact.z || heading!==contact.heading){
      contact.x=x
      contact.z=z
      contact.heading=heading
      const r=this.profile.radius, dx=Math.sin(heading)*r,dz=Math.cos(heading)*r
      const height=this.world.height
      contact.y=height(x,z)
      contact.pitch=Math.atan2(height(x+dx,z+dz)-height(x-dx,z-dz),2*r)
      contact.roll=Math.atan2(height(x+dz,z-dx)-height(x-dz,z+dx),2*r)
    }
    pose.y=contact.y
    pose.pitch=contact.pitch
    pose.roll=contact.roll
  }
}
