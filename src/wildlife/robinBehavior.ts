import { MathUtils,Vector3 } from 'three'
import type { Animal,Environment,PlayerSnapshot,Tier } from './types'
import type { Individual } from './population'
import type { GroundWorld } from './movement'
import { affinity } from './habitat'
import { preferences } from './species'
import { distanceSq } from './spatial'
import { FlightMotion } from './flightMotion'
import type { FlightPose,FlightProfile,Support } from './flightTypes'
import { anchor,gate,PerchSystem } from './perching'

export const robinProfile:FlightProfile={
  bodyRadius:.033,wingspan:.23,foldedWidth:.076,footDrop:.052,
  cruiseSpeed:3.35,escapeSpeed:5.1,acceleration:9,deceleration:9,climbRate:3.8,
  descentRate:3.1,turnRate:6.2,turnRadius:.38,maxBank:.82,minClearance:.48,
  wingbeatRate:8.2,glideRatio:4.5,landingSpeed:.39,perchRadius:.014,launchDistance:.62
}
type Activity='pause'|'hop'|'forage'|'sing'|'alert'|'rest'|'flight'
const profile=robinProfile
const yawOf=(v:Vector3)=>Math.atan2(v.x,v.z)
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

// Ground decisions run at the resident tier. Committed hops, steering and
// contact use the same fixed-step motion interface as the shared flyer.
export class RobinBehavior implements Animal {
  readonly species='robin'
  readonly id
  readonly position
  readonly motion=this
  activity:Activity='pause'
  tier:Tier='dormant'
  singing=false
  private timer:number
  private check=0
  private pressure=0
  private aware=false
  private danger=new Vector3()
  private launchIn:number
  private flying?:FlightMotion
  private goal?:Support
  private retry=0
  private hops=0
  private from=new Vector3()
  private to=new Vector3()
  private phase=0
  private previousPhase=0
  private hopTime=0
  private ground:Support
  private yaw:number
  private desired:number
  private previousYaw:number
  private previous=new Vector3()
  private current=new Vector3()
  private groundPose:FlightPose={position:new Vector3(),normal:new Vector3(0,1,0),
    yaw:0,pitch:0,bank:0,phase:0,speed:0,state:'grounded',spread:0,feet:1,effort:0}
  get pose(){return this.flying?.pose??this.groundPose}
  get state(){return this.activity==='flight'?this.flying?.state??'pause':this.activity}
  get perched(){return this.flying?.state==='perched'}
  get aloft(){return !!this.flying && this.flying.state!=='grounded'}
  get threatened(){return this.pressure>0}
  get hopPhase(){return this.previousPhase+(this.phase-this.previousPhase)*this.alpha}
  private alpha=1
  private lastContact?:Support
  private correction=0
  get contact(){return this.flying?.origin??this.flying?.destination}

  // The shared perch is a tapered cylinder. Match the actual polygonal
  // bark beneath the toes, using the same radial basis as Plant.limb.
  get inset(){
    const s=this.contact
    if(!s?.branch)return 0
    if(s!==this.lastContact){
      const {tree,index,radius}=s.branch
      const limb=tree.limbs![index]
      const axis=limb.end.clone().sub(limb.start).normalize()
      const x=axis.clone().cross(new Vector3(1,0,.1)).normalize()
      const z=axis.clone().cross(x)
      const normal=s.normal.clone().applyAxisAngle(new Vector3(0,1,0),-tree.angle!)
      const sides=tree.kind==='pine'||tree.kind==='fir'?3:5
      const sector=2*Math.PI/sides
      const angle=Math.atan2(normal.dot(z),normal.dot(x))
      const middle=(Math.floor(angle/sector)+.5)*sector
      this.correction=radius*(1-Math.cos(sector/2)/Math.cos(angle-middle))
      this.lastContact=s
    }
    return this.correction
  }

  constructor(private animal:Individual,private terrain:GroundWorld,private perches:PerchSystem,
    private random:()=>number,private hour:()=>number,private moved:()=>void){
    this.id=animal.id
    this.position=animal.position
    this.desired=this.previousYaw=this.yaw=random()*2*Math.PI
    this.timer=.35+random()*.8
    this.launchIn=2.4+random()*4.4
    const {x,y,z}=this.position
    this.ground=perches.world.ground(x,z,this.yaw,profile)??{
      point:new Vector3(x,y,z),normal:new Vector3(0,1,0),exit:new Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),key:this.id
    }
    this.current.copy(anchor(this.ground,profile))
    this.previous.copy(this.current)
    this.sync()
    this.interpolate(1)
  }

  private sync(){
    Object.assign(this.position,this.current)
    if(!this.flying)this.perches.world.track(this.id,this.current,profile.foldedWidth/2)
    this.moved()
  }

  private wait(state:Activity,seconds:number){
    this.activity=state
    this.timer=seconds
    this.singing=state==='sing'
  }

  private sense(player:PlayerSnapshot){
    const p=player.position,d=this.current.distanceTo(p),noise=Math.min(1,player.speed/6)
    this.aware=d<9 && (d<2+4*noise || (this.terrain.visible?.(this.position,p,.025)??true))
    if(this.aware && d<(this.perched?2.8:4.3)+3.6*noise){
      this.pressure=2.6
      this.danger.copy(p)
    }else if(!this.aloft){
      const source=this.animal.disturbance?.()
      if(source){
        this.aware=true
        this.danger.copy(source.position)
        this.pressure=1.8
      }
    }
  }

  private patch(x:number,z:number,yaw:number){
    if(distanceSq({x,z},this.animal.home)>this.animal.home.radius**2)return
    const h=this.terrain.sample(x,z)
    if(!h || !affinity(preferences.robin,h))return
    return this.perches.world.ground(x,z,yaw,profile)
  }

  private hop(){
    for(let i=0;i<7;i++){
      const yaw=this.yaw+(this.random()-.5)*(i<4?2:6)
      const length=.19+this.random()*.31
      const site=this.patch(this.current.x+length*Math.sin(yaw),this.current.z+length*Math.cos(yaw),yaw)
      if(!site)continue
      const end=anchor(site,profile)
      if(!this.perches.world.corridor(this.current,end,profile.bodyRadius,undefined,this.id))continue
      this.from.copy(this.current)
      this.to.copy(end)
      this.ground=site
      this.desired=yaw
      this.hopTime=.17+length*.19
      this.phase=this.previousPhase=0
      this.wait('hop',this.hopTime)
      return
    }
    this.wait('pause',.55)
  }

  // Rank nearby branches by a clear inbound corridor, the home range
  // and separation from a disturbance. Approach either side of a limb.
  private choosePerch(){
    const p=this.current
    let best:Support|undefined,score=-Infinity
    const sites=this.perches.candidates(this.animal.home,this.animal.home.radius,profile,32)
    for(const s of sites){
      const dx=p.x-s.point.x,dz=p.z-s.point.z,r=Math.hypot(dx,dz)
      if(r<1.65 || r>11)continue
      const exit=new Vector3(dx/r,0,dz/r)
      if(Math.abs(exit.dot(s.branch!.tangent))>.88)continue
      const value=this.random()*.9-Math.abs(r-5)*.31+
        (this.threatened?.8*s.point.distanceTo(this.danger):0)
      if(value<=score)continue
      const candidate={...s,exit}
      if(!this.perches.valid(candidate,profile,this.id))continue
      const start=p.clone().addScaledVector(exit,-profile.launchDistance)
      start.y+=profile.minClearance
      if(!this.perches.world.corridor(start,gate(candidate,profile),profile.wingspan/2,undefined,this.id))continue
      best=candidate
      score=value
    }
    return best
  }

  private chooseGround(){
    const p=this.current,exit=this.flying?.origin?.exit
    const yaw=exit?yawOf(exit):this.threatened?Math.atan2(p.x-this.danger.x,p.z-this.danger.z):
      Math.atan2(this.animal.home.x-p.x,this.animal.home.z-p.z)
    for(let i=0;i<18;i++){
      const angle=yaw+(this.random()-.5)*(i<7?.8:6.28)
      const length=3.6+this.random()*3.8
      const x=p.x+length*Math.sin(angle),z=p.z+length*Math.cos(angle)
      const site=this.patch(x,z,angle+Math.PI)
      if(!site||!this.perches.valid(site,profile,this.id))continue
      if(this.threatened && site.point.distanceTo(this.danger)<4)continue
      return site
    }
  }

  private depart(){
    this.goal=this.perched?this.chooseGround():this.choosePerch()
    this.goal??=this.chooseGround()
    if(!this.goal && !this.threatened)return false
    if(!this.flying){
      const heading=this.goal?Math.atan2(this.goal.point.x-this.current.x,this.goal.point.z-this.current.z):
        Math.atan2(this.current.x-this.danger.x,this.current.z-this.danger.z)
      const site={...this.ground,exit:new Vector3(Math.sin(heading),0,Math.cos(heading))}
      if(!this.perches.reserve(site,profile,this.id,true))return false
      this.flying=new FlightMotion(this.id,profile,this.perches,site,this.yaw)
    }
    if(!this.flying.launch())return false
    this.wait('flight',0)
    this.retry=0
    return true
  }

  private directFlight(dt:number){
    const flight=this.flying!
    if(flight.settled){
      if(flight.state==='grounded'){
        // Let shared animation finish folding before ground control resumes.
        if(flight.pose.spread>.01)return
        this.ground=flight.origin!
        this.yaw=this.previousYaw=this.desired=flight.pose.yaw
        this.groundPose.phase=flight.pose.phase
        flight.dispose()
        this.flying=undefined
        this.sync()
      }
      this.launchIn=3+this.random()*5
      this.wait('pause',.45+this.random()*.9)
      return
    }
    if(flight.origin)return
    if(flight.destination){
      if(this.threatened && flight.destination.point.distanceTo(this.danger)<3.2)flight.abort()
      return
    }
    if(flight.state==='goAround'){this.goal=undefined;return}
    this.retry-=dt
    if(this.retry>0)return
    this.goal??=this.choosePerch()??this.chooseGround()
    if(this.goal && flight.land(this.goal)){
      this.goal=undefined
      return
    }
    this.goal=undefined
    this.retry=.45
    const home=this.animal.home
    const center=new Vector3(home.x,this.terrain.height(home.x,home.z)+3,home.z)
    if(this.threatened){
      const away=this.current.clone().sub(this.danger).setY(0).normalize()
      center.copy(this.current).addScaledVector(away,5)
      center.y+=1.2
    }
    flight.flyTo(center,this.threatened?'escape':'powered')
  }

  update(dt:number,env:Environment,tier:Tier){
    if(tier==='dormant')return
    this.timer-=dt
    this.launchIn-=dt
    this.pressure=Math.max(0,this.pressure-dt)
    this.check-=dt
    if(this.check<=0){
      this.sense(env.player)
      this.check=.13+this.random()*.1
    }
    if(this.activity==='flight'){this.directFlight(dt);return}
    if(this.activity==='hop')return
    const hour=this.hour(),dawn=hour>=5&&hour<8,night=hour<5||hour>=19.5
    if(this.threatened && this.perched && this.current.distanceTo(this.danger)>4){
      this.wait('alert',.8)
      return
    }
    if(this.threatened && (this.activity!=='alert'||this.timer<=0)){
      if(this.depart())return
      this.wait('alert',.5)
      return
    }
    if(this.timer>0)return
    if(night && this.perched){this.wait('rest',4);return}
    if(this.launchIn<=0 || (night&&!this.perched)){
      if(this.depart())return
      this.launchIn=1.5
    }
    if(night){this.wait('rest',2);return}
    if(this.aware && this.activity!=='alert'){this.wait('alert',.48);return}
    if(this.perched){
      this.wait(this.random()<(dawn?.9:.42)?'sing':'pause',1.3+this.random()*1.6)
    }else if(this.hops>0){
      this.hops--
      this.hop()
    }else{
      this.hops=1+Math.floor(this.random()*3)
      this.wait(this.random()<.76?'forage':'pause',.55+this.random()*.92)
    }
  }

  steer(){this.flying?.steer()}

  step(dt:number){
    this.previous.copy(this.current)
    this.previousYaw=this.yaw
    this.previousPhase=this.phase
    if(this.flying){
      this.flying.step(dt)
      this.current.copy(this.flying.position)
    }else if(this.activity==='hop'){
      const turn=wrap(this.desired-this.yaw)
      this.yaw+=MathUtils.clamp(turn,-dt*12,dt*12)
      if(Math.abs(turn)<=dt*12){
        this.phase=Math.min(1,this.phase+dt/this.hopTime)
        this.current.lerpVectors(this.from,this.to,this.phase)
        this.current.y+=.072*Math.sin(Math.PI*this.phase)
        if(this.phase>=1)this.wait('pause',.12+this.random()*.24)
      }
    }else this.previousPhase=this.phase=0
    if(!this.current.equals(this.previous))this.sync()
  }

  interpolate(alpha:number){
    this.alpha=alpha
    if(this.flying){this.flying.interpolate(alpha);return}
    const p=this.groundPose
    p.position.lerpVectors(this.previous,this.current,alpha)
    p.normal.copy(this.ground.normal)
    p.yaw=MathUtils.lerp(this.previousYaw,this.yaw,alpha)
    p.speed=this.current.distanceTo(this.previous)*20
  }

  render(_alpha:number,tier:Tier){this.setTier(tier)}

  setTier(tier:Tier){
    this.tier=tier
    this.flying?.setTier(tier)
  }
  release(){
    this.flying?.dispose()
    this.perches.world.untrack(this.id)
    this.perches.release(this.id)
  }
}
