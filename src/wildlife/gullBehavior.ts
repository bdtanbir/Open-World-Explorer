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

export const gullProfile:FlightProfile={
  bodyRadius:.11,wingspan:1.28,foldedWidth:.24,footDrop:.197,
  cruiseSpeed:6.6,escapeSpeed:9,acceleration:7,deceleration:8,climbRate:3.7,
  descentRate:3.4,turnRate:2.6,turnRadius:1.45,maxBank:.82,minClearance:1.45,
  wingbeatRate:3.6,glideRatio:11,landingSpeed:.86,perchRadius:.085,launchDistance:2.3,launchRun:.72
}
const profile=gullProfile
type Activity='pause'|'walk'|'forage'|'rest'|'alert'|'flight'
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

export class GullBehavior implements Animal {
  readonly species='gull'
  readonly id
  readonly position
  readonly motion=this
  activity:Activity='pause'
  tier:Tier='dormant'
  private timer:number
  private check=0
  private pressure=0
  private aware=false
  private danger=new Vector3()
  private launchIn:number
  private flying?:FlightMotion
  private retry=0
  private airborneTime=0
  private duration=0
  private variation:number
  private stride=0
  private remaining=0
  private target=new Vector3()
  private heading=new Vector3()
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

  get gait(){return this.stride}
  get support(){return this.flying?.origin}
  get coordinating(){return this.neighbors>0}
  private neighbors=0

  constructor(private animal:Individual,private terrain:GroundWorld,private perches:PerchSystem,
    private random:()=>number,private hour:()=>number,private moved:()=>void,private flock:Individual[]){
    this.id=animal.id
    this.position=animal.position
    this.desired=this.previousYaw=this.yaw=random()*2*Math.PI
    this.timer=.35+random()*.8
    this.variation=random()
    this.launchIn=4+this.variation*5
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
  }

  private sense(player:PlayerSnapshot){
    const p=player.position,d=this.current.distanceTo(p),noise=Math.min(1,player.speed/6)
    this.aware=d<12 && (d<2+4*noise || (this.terrain.visible?.(this.position,p,.025)??true))
    if(this.aware && d<(this.perched?3:4.5)+3.6*noise){
      this.pressure=3.5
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
    if(!h || !affinity(preferences.gull,h))return
    return this.perches.world.ground(x,z,yaw,profile)
  }

  private depart(){
    if(!this.flying){
      const p=this.current
      const yaw=this.threatened?Math.atan2(p.x-this.danger.x,p.z-this.danger.z):Math.atan2(p.x,p.z)
      for(const offset of [0,.72,-.72,1.55,-1.55,Math.PI]){
        const a=yaw+offset
        const site={...this.ground,exit:new Vector3(Math.sin(a),0,Math.cos(a))}
        if(!this.perches.reserve(site,profile,this.id,true))continue
        const flight=new FlightMotion(this.id,profile,this.perches,site,this.yaw)
        if(flight.launch()){
          this.flying=flight
          break
        }
        flight.dispose()
        this.sync()
      }
      if(!this.flying)return false
    }else if(!this.flying.launch())return false
    this.wait('flight',0)
    this.airborneTime=this.retry=0
    this.duration=9+this.random()*7
    return true
  }

  // Fly a broad circuit around the colony. Local heading agreement and
  // attraction give way to separation at close range and to escape near people.
  private soar(){
    const p=this.current,h=this.animal.home,f=this.flying!
    const radius=10+this.variation*5
    const angle=Math.atan2(p.x-h.x,p.z-h.z)+.95
    const floor=this.terrain.height(h.x,h.z)
    const glide=p.y>floor+3.6+this.variation &&
      (f.state==='glide'||p.y>floor+5.8+this.variation)
    const aim=this.target.set(h.x+radius*Math.sin(angle),glide?p.y-1:floor+7+this.variation,h.z+radius*Math.cos(angle))
    this.neighbors=0
    for(const member of this.flock){
      const other=member.gull
      if(!other || other===this || other.tier==='dormant'||!other.flying || other.flying.settled)continue
      const gap=this.heading.subVectors(other.current,p)
      const d=gap.length()
      if(d>22)continue
      this.neighbors++
      if(d<3.8)aim.addScaledVector(gap.normalize(),-2*(3.8-d))
      else aim.addScaledVector(gap,.17).addScaledVector(other.flying.velocity,.42)
    }
    if(this.threatened){
      aim.copy(p).addScaledVector(this.heading.subVectors(p,this.danger).setY(0).normalize(),12)
      aim.y+=4
    }
    f.flyTo(aim,this.threatened?'escape':glide?'glide':'powered')
  }

  private land(){
    const home=this.animal.home,p=this.current
    const sites:Support[]=[]
    if(this.random()<.55){
      sites.push(...this.perches.rockSites(home,home.radius,profile),
        ...this.perches.candidates(home,home.radius,profile,4))
    }
    for(let i=0;i<16;i++){
      const a=this.random()*Math.PI*2,r=this.random()*home.radius
      const ground=this.patch(home.x+r*Math.sin(a),home.z+r*Math.cos(a),0)
      if(ground)sites.push(ground)
    }
    for(const site of sites){
      const exit=p.clone().sub(site.point).setY(0)
      if(exit.length()<5)continue
      exit.normalize()
      // Begin final only with room to turn onto the inbound heading.
      if(this.flying!.velocity.dot(exit)>-1.2)continue
      if(site.branch && Math.abs(exit.dot(site.branch.tangent))>.8)continue
      const candidate={...site,exit}
      if(!this.perches.world.corridor(p,gate(candidate,profile),profile.wingspan/2,undefined,this.id))continue
      if(this.flying!.land(candidate))return true
    }
    return false
  }

  private directFlight(dt:number,night:boolean){
    const f=this.flying!
    if(f.settled){
      if(f.pose.spread>.01)return
      if(f.state==='grounded'){
        this.ground=f.origin!
        this.yaw=this.previousYaw=this.desired=f.pose.yaw
        this.groundPose.phase=f.pose.phase
        f.dispose()
        this.flying=undefined
        this.sync()
      }
      this.launchIn=7+this.random()*12
      this.wait('pause',1)
      return
    }
    if(f.destination)this.neighbors=0
    if(f.origin || f.state==='goAround')return
    this.airborneTime+=dt
    if(f.destination){
      if(this.threatened && f.destination.point.distanceTo(this.danger)<6)f.abort()
      return
    }
    this.retry-=dt
    if(this.retry>0)return
    this.retry=.25+this.random()*.16
    if(!this.threatened && (night||this.airborneTime>this.duration) && this.land())return
    this.soar()
  }

  update(dt:number,env:Environment,tier:Tier){
    if(tier==='dormant')return
    this.timer-=dt
    this.launchIn-=dt
    this.pressure=Math.max(0,this.pressure-dt)
    this.check-=dt
    if(this.check<=0){
      this.sense(env.player)
      this.check=.14+this.random()*.12
    }
    const hour=this.hour(),night=hour<5.5||hour>=20
    if(this.activity==='flight'){this.directFlight(dt,night);return}
    if(this.threatened){
      if(this.activity!=='alert'){this.wait('alert',.14+this.random()*.34);return}
      if(this.timer<=0 && !this.depart())this.wait('alert',.6)
      return
    }
    if(night){this.wait('rest',.4);return}
    if(this.timer>0)return
    if(this.launchIn<=0){
      if(this.depart())return
      this.launchIn=1.6
    }
    if(this.perched || (this.aware && this.activity!=='alert')){
      this.wait(this.aware?'alert':'pause',1)
    }else if(this.activity==='walk'||this.activity==='pause'||this.activity==='rest'){
      this.wait('forage',1+this.random()*(hour>17?3:1.6))
    }else{
      this.desired=this.yaw+(this.random()-.5)*4
      this.remaining=.55+this.random()*1.4
      this.wait('walk',5)
    }
  }

  steer(){this.flying?.steer()}

  step(dt:number){
    this.previous.copy(this.current)
    this.previousYaw=this.yaw
    if(this.flying){
      this.flying.step(dt)
      this.current.copy(this.flying.position)
    }else if(this.activity==='walk'){
      const turn=wrap(this.desired-this.yaw)
      this.yaw+=MathUtils.clamp(turn,-dt*3,dt*3)
      if(Math.abs(turn)<.35){
        const delta=dt*.58
        const site=this.patch(this.ground.point.x+delta*Math.sin(this.yaw),
          this.ground.point.z+delta*Math.cos(this.yaw),this.yaw)
        if(!site || !this.perches.world.clear(anchor(site,profile),profile.foldedWidth/2,undefined,this.id)){
          this.wait('pause',.38)
          return
        }
        this.ground=site
        this.current.copy(anchor(site,profile))
        this.remaining-=delta
        if(this.remaining<=0)this.timer=0
      }
    }
    if(!this.current.equals(this.previous)){
      if(!this.flying||this.flying.state==='takeoff')this.stride+=this.current.distanceTo(this.previous)*15
      this.sync()
    }
  }

  interpolate(alpha:number){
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
