import { MathUtils,Vector3 } from 'three'
import { anchor,gate,PerchSystem } from './perching'
import type { FlightProfile,FlightState,FlightPose,Support } from './flightTypes'
import type { Animal,Tier } from './types'

const {clamp,lerp}=MathUtils
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const toward=(a:number,b:number,limit:number)=>a+clamp(b-a,-limit,limit)
const bearing=(v:Vector3)=>Math.atan2(v.x,v.z)
type Motion=NonNullable<Animal['motion']>
function pose():FlightPose{
  return {position:new Vector3(),normal:new Vector3(0,1,0),state:'grounded',yaw:0,pitch:0,bank:0,speed:0,phase:0,spread:0,feet:1,effort:0}
}

export class FlightMotion implements Motion {
  readonly pose=pose()
  private current=pose()
  private previous=pose()
  readonly position=this.current.position
  readonly velocity=new Vector3()
  readonly goal=new Vector3()
  readonly lastSafe=new Vector3()
  private next=new Vector3()
  private offset=new Vector3()
  private direction=new Vector3()
  private probe=new Vector3()
  private support?:Support
  private target?:Support
  private contact=new Vector3()
  private corridor=new Vector3()
  private desired=0
  private vertical=0
  private glide=false
  private fast=false
  private time=0
  private suspended=false
  private disposed=false
  private travelled=0
  private blocked=false
  private runTo?:Vector3
  private leaving?:Support
  get state(){return this.current.state}
  get settled(){return this.state==='perched'||this.state==='grounded'}
  get destination(){return this.target}
  get origin(){return this.support}
  get speed(){return this.current.speed}
  get distance(){return this.travelled}

  constructor(readonly id:string,readonly profile:FlightProfile,readonly perches:PerchSystem,site:Support,initialYaw=bearing(site.exit)){
    if(!perches.reserve(site,profile,id,true))throw Error('Unsafe or occupied start')
    this.support=site
    this.position.copy(anchor(site,profile))
    this.current.normal.copy(site.normal)
    this.lastSafe.copy(this.position)
    perches.world.track(id,this.position,profile.foldedWidth/2)
    this.current.yaw=initialYaw
    this.set(site.branch||site.rock?'perched':'grounded')
    this.save()
    this.interpolate(1)
  }

  private set(state:FlightState){
    this.current.state=state
    this.time=0
  }
  private save(){
    const position=this.previous.position.copy(this.position)
    const normal=this.previous.normal.copy(this.current.normal)
    Object.assign(this.previous,this.current,{position,normal})
  }

  launch(){
    const s=this.support,p=this.profile
    if(!s||!this.settled||this.suspended||this.disposed||!this.perches.valid(s,p,this.id))return false
    this.corridor.copy(gate(s,p))
    if(!s.branch && !s.rock && p.launchRun){
      const run=this.position.clone().addScaledVector(s.exit,p.launchRun)
      const world=this.perches.world
      const steps=Math.ceil(p.launchRun/p.bodyRadius)
      if(steps>128)return false
      for(let i=1;i<=steps;i++){
        const q=this.next.lerpVectors(this.position,run,i/steps)
        if(s.water && world.height(q.x,q.z)>-.24)return false
        if(!s.water&&!world.ground(q.x,q.z,bearing(s.exit),p))return false
      }
      run.y=world.surface(run.x,run.z)+p.footDrop
      this.corridor.addScaledVector(s.exit,p.launchRun)
      if(!world.corridor(this.position,run,p.bodyRadius,s,this.id) ||
        !world.corridor(run,this.corridor,p.foldedWidth/2,s,this.id))return false
      this.runTo=run
    }
    this.goal.copy(this.corridor).addScaledVector(s.exit,p.cruiseSpeed*2)
    this.goal.y+=p.minClearance
    this.glide=this.fast=false
    this.set('prepare')
    return true
  }

  flyTo(point:Vector3,mode:'powered'|'glide'|'escape'='powered'){
    if(this.disposed||this.suspended||this.settled||this.target||
       !Number.isFinite(point.y+this.perches.world.surface(point.x,point.z)))return false
    this.goal.copy(point)
    this.glide=mode==='glide'
    this.fast=mode==='escape'
    return true
  }

  land(site:Support){
    if(this.disposed||this.suspended||this.support||this.target||
       !['climb','powered','glide'].includes(this.state))return false
    if(!this.perches.reserve(site,this.profile,this.id))return false
    this.leaving=undefined
    this.target=site
    this.contact.copy(anchor(site,this.profile))
    this.corridor.copy(gate(site,this.profile))
    this.goal.copy(this.corridor)
    this.glide=this.fast=false
    this.set('approach')
    this.steer()
    return true
  }

  abort(){
    if(!this.target)return
    this.leaving=this.target
    this.perches.release(this.id,true)
    this.target=undefined
    this.set('goAround')
    this.goal.copy(this.position).addScaledVector(this.leaving.exit,this.profile.cruiseSpeed*2)
    this.goal.y+=this.profile.minClearance*2
    this.steer()
  }

  // Long-range decisions are tiered. Each fixed step still checks the
  // actual swept segment, even during the last few centimetres of a flare.
  steer(){
    if(this.suspended||this.disposed||this.settled||this.support||this.state==='flare'||this.state==='land')return
    const p=this.profile,c=this.current,w=this.perches.world
    const delta=this.offset.subVectors(this.goal,this.position)
    const range=Math.hypot(delta.x,delta.z)
    const yaw=range>.05?bearing(delta):c.yaw
    const ahead=Math.min(Math.max(.45,range),.65+c.speed*.4+c.speed*c.speed/(2*p.deceleration))
    const climb=clamp(delta.y*Math.min(2,p.cruiseSpeed/Math.max(range,.1)),-p.descentRate,p.climbRate)
    this.blocked=true
    for(const angle of [0,.48,-.48,1,-1,1.6,-1.6,Math.PI]){
      const heading=yaw+angle
      const end=this.probe.set(Math.sin(heading)*ahead,0,Math.cos(heading)*ahead).add(this.position)
      const floor=w.surface(end.x,end.z)+p.minClearance
      const seconds=ahead/Math.max(c.speed,p.landingSpeed)
      const rise=clamp(Math.max(climb,(floor-c.position.y)/seconds),-p.descentRate,p.climbRate)
      end.y+=rise*seconds
      if(!w.corridor(this.position,end,p.wingspan/2,this.leaving,this.id))continue
      this.desired=heading
      this.vertical=rise
      this.blocked=false
      return
    }
    this.vertical=p.climbRate
  }

  private turn(yaw:number,dt:number){
    const c=this.current,p=this.profile
    const rate=Math.min(p.turnRate,c.speed>.01?c.speed/p.turnRadius:p.turnRate)
    const change=clamp(wrap(yaw-c.yaw),-dt*rate,dt*rate)
    c.yaw+=change
    c.bank=toward(c.bank,-p.maxBank*change/(dt*p.turnRate),dt*3)
  }

  private travel(to:Vector3,radius:number,support?:Support){
    if(!this.perches.world.corridor(this.position,to,radius,support,this.id))return false
    this.lastSafe.copy(this.position)
    this.travelled+=this.position.distanceTo(to)
    this.position.copy(to)
    return true
  }

  private launchStep(dt:number,site:Support){
    const p=this.profile,c=this.current
    const yaw=bearing(site.exit)
    if(this.state==='prepare'){
      c.yaw+=clamp(wrap(yaw-c.yaw),-p.turnRate*dt,p.turnRate*dt)
      if(this.time<.32 || Math.abs(wrap(yaw-c.yaw))>.01)return
      if(!this.perches.valid(site,p,this.id)){
        this.runTo=undefined
        this.set(site.branch||site.rock?'perched':'grounded')
        return
      }
      this.set('takeoff')
    }
    const end=this.runTo??this.corridor
    const delta=this.offset.subVectors(end,this.position),gap=delta.length()
    c.speed=Math.min(p.cruiseSpeed,c.speed+p.acceleration*dt)
    const t=Math.min(1,c.speed*dt/Math.max(.00001,gap),p.climbRate*dt/Math.max(.00001,delta.y))
    const next=this.next.lerpVectors(this.position,end,t)
    if(this.runTo)next.y=this.perches.world.surface(next.x,next.z)+p.footDrop
    if(!this.travel(next,p.foldedWidth/2,site)){
      this.runTo=undefined
      if(this.position.distanceToSquared(anchor(site,p))<1e-8){
        c.speed=0
        this.set(site.branch||site.rock?'perched':'grounded')
        return
      }
      this.depart(site)
      this.set('goAround')
      this.goal.y+=p.minClearance
      return
    }
    if(t===1){
      if(this.runTo)this.runTo=undefined
      else this.depart(site)
    }
  }

  private depart(site:Support){
    this.perches.release(this.id)
    this.support=undefined
    this.leaving=site
    this.set('climb')
    this.steer()
  }

  private touchdown(dt:number,site:Support){
    const c=this.current,p=this.profile
    const gap=this.position.distanceTo(this.contact)
    const speed=Math.max(p.landingSpeed,Math.min(c.speed,1.4*gap))
    c.speed=toward(c.speed,speed,p.deceleration*dt)
    this.turn(bearing(site.exit)+Math.PI,dt)
    const t=Math.min(1,c.speed*dt/Math.max(.00001,gap),p.descentRate*dt/Math.max(.00001,this.position.y-this.contact.y))
    if(gap<.22)this.set('land')
    const next=this.next.lerpVectors(this.position,this.contact,t)
    if(!this.travel(next,Math.max(p.bodyRadius,p.foldedWidth/2),site)){this.abort();return}
    if(t===1){
      if(!this.perches.reserve(site,p,this.id,true)){this.abort();return}
      this.support=site
      this.target=undefined
      c.speed=0
      this.set(site.branch||site.rock?'perched':'grounded')
    }
  }

  private airStep(dt:number){
    const c=this.current,p=this.profile
    const d=this.position.distanceTo(this.goal)
    let speed=this.fast?p.escapeSpeed:p.cruiseSpeed
    if(this.target){
      const alignment=Math.abs(wrap(c.yaw-bearing(this.target.exit)-Math.PI))
      if(this.time>10 || (d<.5 && alignment>.85)){this.abort();return}
      speed=Math.min(speed,Math.sqrt(p.landingSpeed**2+2*p.deceleration*d))
      if(d<Math.max(.12,c.speed*dt)){
        if(c.speed>p.landingSpeed+p.deceleration*.25 || alignment>.48){this.abort();return}
        this.set('flare')
        this.touchdown(dt,this.target)
        return
      }
    }else if(this.state!=='goAround'||this.time>.85){
      if(this.leaving && this.position.distanceTo(this.leaving.point)>p.launchDistance)this.leaving=undefined
      const mode=this.glide && this.vertical<=0?'glide':this.vertical>.35?'climb':'powered'
      if(mode!==this.state)this.set(mode)
    }
    this.turn(this.desired,dt)
    if(this.blocked || Math.abs(wrap(c.yaw-this.desired))>1.05)speed=p.landingSpeed
    c.speed=toward(c.speed,speed,(speed>c.speed?p.acceleration:p.deceleration)*dt)
    const climb=this.state==='glide'?-c.speed/p.glideRatio:this.vertical
    let dy=clamp(climb,-p.descentRate,p.climbRate)
    let forward=c.speed
    // A short, steep approach can reach the gate horizontally before the
    // body reaches its height. Split speed along the remaining 3D segment.
    if(this.target && !this.blocked){
      const offset=this.offset.subVectors(this.goal,this.position)
      const horizontal=Math.hypot(offset.x,offset.z)
      const direct=bearing(offset)
      if(Math.abs(wrap(direct-c.yaw))<.35 && Math.abs(wrap(direct-this.desired))<.35){
        dy=clamp(c.speed*offset.y/d,-p.descentRate,p.climbRate)
        forward=c.speed*horizontal/d
        if(Math.abs(offset.y)>.001)forward=Math.min(forward,horizontal*Math.abs(dy/offset.y))
      }
    }
    const next=this.next.copy(this.position)
    this.direction.set(Math.sin(c.yaw),0,Math.cos(c.yaw))
    next.addScaledVector(this.direction,dt*forward)
    next.y+=dt*dy
    if(this.travel(next,p.wingspan/2,this.leaving))return
    if(this.target){this.abort();return}
    // Emergency vertical exit, followed by a fresh steering search.
    next.copy(this.position).y+=dt*p.climbRate
    this.travel(next,p.foldedWidth/2,this.leaving)
    this.steer()
  }

  step(dt:number){
    if(this.suspended||this.disposed||dt<=0)return
    this.save()
    this.time+=dt
    const c=this.current,p=this.profile
    if(this.settled)c.bank=toward(c.bank,0,dt*3)
    else if(this.support)this.launchStep(dt,this.support)
    else if(this.target && (!this.perches.holds(this.target,this.id)||!this.perches.valid(this.target,p,this.id)))this.abort()
    else if(this.target && (this.state==='flare'||this.state==='land'))this.touchdown(dt,this.target)
    else this.airStep(dt)
    this.velocity.subVectors(this.position,this.previous.position).divideScalar(dt)
    const flare=this.state==='flare'||this.state==='land'
    const contact=this.support??(flare?this.target:undefined)
    if(contact){
      const blend=1-clamp((this.position.distanceTo(contact.point)-p.footDrop)/.36,0,1)
      c.normal.set(0,1,0).lerp(contact.normal,blend).normalize()
    }else c.normal.set(0,1,0)
    const flying=!this.settled&&this.state!=='prepare'&&(!this.runTo||!!this.support?.water)
    c.feet=toward(c.feet,!flying||flare?1:0,dt*5)
    c.spread=toward(c.spread,flying?1:0,dt*4)
    c.effort=toward(c.effort,!flying||this.state==='glide'?0:flare?.42:1,dt*5)
    c.pitch=toward(c.pitch,flare?Math.min(.35,this.position.distanceTo(this.contact)):clamp(Math.atan2(this.velocity.y,Math.max(.1,c.speed)),-.5,.65),dt*3)
    this.perches.world.track(this.id,this.position,lerp(p.foldedWidth,p.wingspan,c.spread)/2)
    c.phase+=dt*p.wingbeatRate*(this.state==='takeoff'?1.25:1)*c.effort
  }

  interpolate(alpha:number){
    const a=this.previous,b=this.current
    this.pose.position.lerpVectors(a.position,b.position,alpha)
    this.pose.normal.lerpVectors(a.normal,b.normal,alpha).normalize()
    this.pose.state=b.state
    for(const key of ['yaw','pitch','bank','speed','phase','feet','spread','effort'] as const)
      this.pose[key]=lerp(a[key],b[key],alpha)
  }

  // Wire to the simulation's tier notification. Temporary removal uses
  // suspend/resume, while final asset teardown owns dispose.
  setTier(tier:Tier){
    if(tier==='dormant' && !this.suspended)this.suspend()
    if(tier!=='dormant' && this.suspended)this.resume()
  }
  suspend(){
    if(this.target)this.abort()
    this.suspended=true
    this.save()
  }
  resume(){
    this.suspended=false
    this.steer()
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    this.perches.world.untrack(this.id)
    this.perches.release(this.id)
  }
}
