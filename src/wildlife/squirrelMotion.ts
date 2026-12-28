import { Euler,Quaternion,Vector3 } from 'three'
import type { Solid } from '../island/scenery'
import { GroundMotion,type GroundWorld } from './movement'
import type { Individual } from './population'
import { Climb,climbSites,type ClimbSite,type ClimbStage } from './squirrelClimb'
import { distanceSq } from './spatial'
import type { PlayerSnapshot } from './types'

type GroundState='pause'|'forage'|'groom'|'rest'|'alert'|'run'|'hop'|'approach'|'escape'
export class SquirrelMotion extends GroundMotion {
  private sites:ClimbSite[]
  private destinationTree?:ClimbSite
  private climb?:Climb
  private groundState:GroundState='pause'
  private timer:number
  private check=0
  private danger=0
  private alarm=false
  private source={x:0,z:0}
  private delay=0
  private groundRotation=new Euler()
  private takeoffDistance=0
  private airDistance=0
  private strideLength=0
  private hopStart?:Vector3
  private hopLength=0
  private hopPhase=0
  private lastPhase=0
  private resting=false
  readonly rotation=new Quaternion()
  get state():GroundState|ClimbStage{return this.climb?.state??this.groundState}
  get threatened(){return this.danger>0}
  get airborne(){return !!this.climb}
  get sleeping(){return this.resting && this.state==='perch'}
  get siteCount(){return this.sites.length}

  constructor(private resident:Individual,private terrain:GroundWorld,private rng:()=>number,
    occupied:(x:number,z:number,r:number)=>boolean,private relocate:()=>void,solids:readonly Solid[]){
    super(resident,'squirrel',terrain,rng,occupied,relocate)
    this.sites=climbSites(resident,terrain,solids).filter(site=>this.ground(site.base.x,site.base.z,true))
    this.holding=true
    this.timer=.5+rng()
    this.check=.18*rng()
  }

  private wait(state:GroundState,time:number){
    this.groundState=state
    this.timer=time
    this.respond(this.yaw,0)
  }

  private approach(){
    const p=this.resident.position
    // Reconsider the nearest viable fork after every ground excursion.
    this.sites.sort((a,b)=>distanceSq(p,a.base)-distanceSq(p,b.base))
    for(const site of this.sites){
      if(!this.setDestination(site.base,false,this.threatened?3.15:1.68))continue
      this.destinationTree=site
      this.resume()
      this.holding=false
      this.groundState='approach'
      this.timer=6
      if(distanceSq(p,site.base)<.09 && this.pose.speed<.05)this.mount(site)
      return true
    }
    return false
  }

  private mount(site:ClimbSite){
    const p=this.resident.position
    if(!this.ground(p.x,p.z) || Math.hypot(p.x-site.low.x,p.z-site.low.z)>.88)return
    this.respond(this.yaw,0)
    this.takeoffDistance=this.groundDistance
    this.climb=new Climb(site,new Vector3(p.x,p.y,p.z),this.yaw,this.pose.pitch,this.pose.roll,
      this.resting?16+10*this.rng():2.2+2.5*this.rng())
    this.strideLength=0
  }

  private explore(){
    const p=this.resident.position
    const hop=this.rng()<.52
    for(let i=0;i<9;i++){
      const angle=this.yaw+(this.rng()-.5)*Math.PI*2
      const length=hop?.44+this.rng()*.35:1.1+this.rng()*2.1
      const point={x:p.x+length*Math.sin(angle),z:p.z+length*Math.cos(angle)}
      if(hop && !this.clear(angle,length))continue
      if(!this.setDestination(point,false,hop?1.9:2.4))continue
      this.resume()
      this.holding=false
      this.groundState=hop?'hop':'run'
      if(hop){
        this.hopStart=new Vector3(p.x,p.y,p.z)
        this.hopLength=length-.16
      }
      this.timer=4
      return
    }
    this.wait('pause',.6)
  }

  update(dt:number,hour:number,player:PlayerSnapshot){
    const p=this.resident.position,q=player.position
    this.check-=dt
    this.danger=Math.max(0,this.danger-dt)
    this.delay-=dt
    this.timer-=dt
    this.resting=hour<5.5 || hour>19.5
    if(this.check<=0){
      this.check=.15+.09*this.rng()
      const d=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)
      const noise=Math.min(1,player.speed/6)
      this.alarm=d<13 && (d<3+5*noise || (this.terrain.visible?.(p,q,.16)??true))
      if(this.alarm && d<6+5*noise){
        this.danger=2.4
        Object.assign(this.source,q)
      }else if(!this.climb){
        const source=this.resident.disturbance?.()
        if(source){
          this.alarm=true
          this.danger=2.4
          Object.assign(this.source,source.position)
        }
      }
    }
    if(this.climb)return
    if(this.groundState==='approach'){
      if(this.idle && distanceSq(p,this.destinationTree!.base)<.12){
        this.mount(this.destinationTree!)
        if(this.climb)return
      }
      if(this.timer>0&&!this.idle)return
      this.delay=1.5
      this.wait('pause',.4)
      return
    }
    if(this.threatened){
      if(this.groundState==='escape' && this.timer>0)return
      this.hopStart=undefined
      this.hopPhase=0
      if(this.approach())return
      this.wait('escape',.7)
      this.respond(Math.atan2(p.x-this.source.x,p.z-this.source.z),2.8)
      return
    }
    if(this.groundState==='hop'||this.groundState==='run'){
      if(!this.idle && this.timer>0)return
      this.hopStart=undefined
      this.hopPhase=0
      this.wait('forage',1+this.rng()*1.8)
      return
    }
    if(this.timer>0)return
    if(this.alarm && this.groundState!=='alert' && this.groundState!=='forage'){
      this.wait('alert',.85)
      return
    }
    if(this.delay<=0 && (this.resting || this.groundState==='pause' || this.rng()<.44) && this.approach())return
    if(this.resting)this.wait('rest',4)
    else if(this.groundState==='forage')this.wait(this.rng()<.65?'groom':'pause',1.2+this.rng())
    else this.explore()
  }

  override steer(){
    if(!this.climb)super.steer()
  }

  override step(dt:number){
    const route=this.climb,p=this.resident.position
    this.lastPhase=this.hopPhase
    this.hopPhase=0
    if(!route || route.finished){
      if(route){
        this.climb=undefined
        this.heading+=Math.PI
        this.wait('forage',1.6)
        this.delay=4
      }
      super.step(dt)
      if(this.hopStart)this.hopPhase=Math.min(1,Math.sqrt(distanceSq(p,this.hopStart))/this.hopLength)
      return
    }
    const {x,z}=route.landing
    this.strideLength=route.step(dt,this.threatened,!route.descending || !!this.ground(x,z))
    this.airDistance+=this.strideLength
    Object.assign(p,route.position)
    this.relocate()
  }

  override interpolate(alpha:number){
    const p=this.pose
    if(!this.climb){
      super.interpolate(alpha)
      p.distance+=this.airDistance
      const phase=this.lastPhase+(this.hopPhase-this.lastPhase)*alpha
      p.y+=.105*Math.sin(Math.PI*phase)
      this.rotation.setFromEuler(this.groundRotation.set(-p.pitch,p.heading,p.roll,'YXZ'))
      return
    }
    this.climb.sample(alpha)
    const {x,y,z}=this.climb.position
    p.x=x
    p.y=y
    p.z=z
    p.speed=this.strideLength*20
    p.distance=this.takeoffDistance+this.airDistance-this.strideLength*(1-alpha)
    this.rotation.copy(this.climb.rotation)
  }
}
