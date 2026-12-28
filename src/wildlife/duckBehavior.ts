import {Vector3} from 'three'
import {AquaticMotion,type AquaticWorld} from './aquaticMotion'
import {FlightMotion} from './flightMotion'
import type {FlightPose,FlightProfile,Support} from './flightTypes'
import {gate,type PerchSystem} from './perching'
import type {GroundWorld} from './movement'
import type {Individual} from './population'
import type {Animal,Environment,Tier} from './types'
import {distanceSq} from './spatial'

const swim={radius:.175,draft:0,speed:1.24,acceleration:1.85,turnRate:3.55,
  verticalSpeed:.85,bank:{speed:.78,maxGrade:.48}}
export const duckFlight:FlightProfile={
  bodyRadius:.12,wingspan:.92,foldedWidth:.35,footDrop:0,
  cruiseSpeed:7.2,escapeSpeed:9.4,acceleration:9,deceleration:10,climbRate:4,
  descentRate:3.8,turnRate:3,turnRadius:1.4,maxBank:.85,minClearance:1.35,
  wingbeatRate:5.3,glideRatio:8,landingSpeed:1.1,perchRadius:.1,launchDistance:2.8,launchRun:.65
}
type Activity='float'|'dabble'|'feed'|'preen'|'rest'|'bank'|'return'|'paddle'|'escape'|'flight'
const tau=2*Math.PI

export class DuckBehavior implements Animal {
  readonly species='duck'
  readonly id
  readonly position
  readonly motion=this
  readonly pose:FlightPose={position:new Vector3(),normal:new Vector3(0,1,0),yaw:0,pitch:0,
    bank:0,speed:0,phase:0,state:'grounded',spread:0,feet:1,effort:0}
  tier:Tier='dormant'
  activity:Activity='float'
  gait=0
  coordinating=false
  splashes=0
  private swim:AquaticMotion
  private flight?:FlightMotion
  private nest:Vector3
  private danger=new Vector3()
  private alarm=0
  private startledBySprint=false
  private timer:number
  private check=0
  private retry=0
  private flightIn:number
  private bankIn:number
  private airborne=0
  private landing=false
  private variation:number
  private heading=new Vector3()
  private aim=new Vector3()

  constructor(private animal:Individual,private terrain:GroundWorld,private water:AquaticWorld,
    private perches:PerchSystem,private random:()=>number,private hour:()=>number,
    private moved:()=>void,private flock:Individual[]){
    this.id=animal.id
    this.position=animal.position
    const {x,z}=animal.position
    this.nest=new Vector3(x,0,z)
    this.variation=random()
    this.timer=.45+random()*1.6
    this.bankIn=1.5+random()*5
    this.flightIn=27+random()*17
    this.swim=new AquaticMotion(this.id,water,swim,x,z,0,random()*tau,perches.world.occupied)
    this.sync()
    this.interpolate(1)
  }
  get aloft(){return !!this.flight&&!this.flight.settled}
  get threatened(){return this.alarm>0}
  get disturbingWater(){
    return !this.flight && this.swim.state!=='land' && this.swim.velocity.lengthSq()>.35**2
  }
  get medium(){return this.aloft?'air':this.swim.state}
  get state(){return this.flight?.state??this.activity}
  private sync(){
    const p=this.flight?.position??this.swim.position
    Object.assign(this.position,p)
    if(!this.flight)this.perches.world.track(this.id,p,swim.radius)
    this.moved()
  }

  private wait(activity:Activity,seconds:number){
    this.activity=activity
    this.timer=seconds
  }

  private freshwater(x:number,z:number){
    const h=this.terrain.sample(x,z)
    return h && !h.excluded && h.shore>13 && h.y<-.28 && h.rock>.45 && h.tree>.45
  }

  // Pick a walkable bank along a shallow continuous transect. Stay close
  // enough to return to the same freshwater basin after feeding.
  private beach(){
    const p=this.swim.position
    const start=this.random()*tau
    let best=13
    for(let i=0;i<20;i++){
      const a=start+i*tau/20,dx=Math.sin(a),dz=Math.cos(a)
      let last=this.terrain.height(p.x,p.z)
      for(let r=.5;r<best;r+=.5){
        const x=p.x+r*dx,z=p.z+r*dz,y=this.terrain.height(x,z)
        if(Math.abs(y-last)>.22)break
        last=y
        if(y<.14)continue
        const h=this.terrain.sample(x,z)
        if(h?.suitable && h.shore>12 && h.slope<.4 && h.rock>.45 && h.tree>.45 &&
          this.flock.every(a=>a.id===this.id||distanceSq(a.position,{x,z})>1)){
          best=r
          this.aim.set(x,0,z)
        }
        break
      }
    }
    if(best===13)return false
    this.swim.seek(this.aim.x,this.aim.z)
    this.wait('bank',best*1.7+3)
    return true
  }

  private paddle(escape=false){
    const p=this.swim.position
    this.aim.copy(this.nest)
    this.coordinating=false
    for(const a of this.flock){
      const b=a.duck
      if(!b||b===this||b.aloft||b.tier==='dormant')continue
      const delta=this.heading.subVectors(b.swim.position,p),gap=delta.length()
      if(gap>12)continue
      this.coordinating=true
      if(gap<1.5)this.aim.addScaledVector(delta.normalize(),-2)
      else this.aim.addScaledVector(delta,.22).addScaledVector(b.swim.velocity,1.4)
    }
    if(escape)this.aim.copy(p).addScaledVector(this.heading.subVectors(p,this.danger).setY(0).normalize(),5)
    for(let i=0;i<10;i++){
      const a=this.random()*tau,r=1+this.random()*3
      const x=this.aim.x+Math.sin(a)*r,z=this.aim.z+Math.cos(a)*r
      if(!this.freshwater(x,z)||distanceSq(p,{x,z})<1)continue
      if(escape&&distanceSq(this.danger,{x,z})<distanceSq(p,this.danger))continue
      this.swim.seek(x,z)
      this.wait(escape?'escape':'paddle',5)
      return
    }
    this.back()
  }
  private back(){
    this.swim.seek(this.nest.x,this.nest.z)
    this.wait('return',17)
  }

  private site(x:number,z:number,angle:number):Support{
    return {water:true,key:'water:'+x+','+z,point:new Vector3(x,this.water.sample(x,z)!.surface,z),
      normal:new Vector3(0,1,0),exit:new Vector3(Math.sin(angle),0,Math.cos(angle))}
  }
  private launch(){
    const p=this.swim.position
    if(!this.freshwater(p.x,p.z))return false
    const yaw=this.threatened?Math.atan2(p.x-this.danger.x,p.z-this.danger.z):this.pose.yaw
    for(const offset of [0,.6,-.6,1.3,-1.3,Math.PI]){
      const site=this.site(p.x,p.z,yaw+offset)
      if(!this.perches.reserve(site,duckFlight,this.id,true))continue
      const flight=new FlightMotion(this.id,duckFlight,this.perches,site,this.pose.yaw)
      if(!flight.launch()){
        flight.dispose()
        this.sync()
        continue
      }
      this.swim.dispose()
      this.flight=flight
      this.airborne=this.retry=0
      this.landing=false
      this.wait('flight',0)
      return true
    }
    return false
  }

  private land(f:FlightMotion){
    const p=f.position
    for(let i=0;i<18;i++){
      const a=this.random()*tau,r=i===0?0:1+this.random()*6
      const x=this.nest.x+Math.sin(a)*r,z=this.nest.z+Math.cos(a)*r
      if(!this.freshwater(x,z)||Math.hypot(p.x-x,p.z-z)<5.5)continue
      const site=this.site(x,z,Math.atan2(p.x-x,p.z-z))
      if(f.velocity.dot(site.exit)>-1||!this.water.clear(this.id,site.point,swim.radius))continue
      if(!this.perches.world.corridor(p,gate(site,duckFlight),duckFlight.wingspan/2,undefined,this.id))continue
      if(f.land(site))return true
    }
    return false
  }

  private fly(dt:number){
    const f=this.flight!,p=f.position
    if(f.settled){
      if(f.pose.spread>.01)return
      f.dispose()
      this.flight=undefined
      this.sync()
      this.wait('float',1.5)
      this.flightIn=28+this.random()*25
      this.bankIn=6+this.random()*13
      return
    }
    if(f.origin||f.state==='goAround')return
    this.airborne+=dt
    if(f.destination){
      if(this.threatened&&f.destination.point.distanceTo(this.danger)<6)f.abort()
      return
    }
    this.retry-=dt
    if(this.retry>0)return
    this.retry=.26
    if(!this.threatened && this.airborne>5+this.variation*3 && this.land(f))return
    const a=Math.atan2(p.x-this.nest.x,p.z-this.nest.z)+1.13
    const r=9+this.variation*3
    this.aim.set(this.nest.x+r*Math.sin(a),4+this.variation*2,this.nest.z+r*Math.cos(a))
    if(this.threatened){
      this.aim.copy(p).addScaledVector(this.heading.subVectors(p,this.danger).setY(0).normalize(),10)
      this.aim.y+=3
    }else{
      for(const a of this.flock){
        const other=a.duck?.flight
        if(!other||other===f||other.position.distanceTo(p)>16)continue
        const offset=this.heading.subVectors(other.position,p)
        this.aim.addScaledVector(offset,offset.length()<2?-1.6:.14).addScaledVector(other.velocity,.32)
      }
    }
    f.flyTo(this.aim,this.threatened?'escape':p.y>4.6?'glide':'powered')
  }

  update(dt:number,env:Environment,tier:Tier){
    if(tier==='dormant')return
    this.check-=dt
    this.alarm=Math.max(0,this.alarm-dt)
    if(this.check<=0){
      const player=env.player,d=this.pose.position.distanceTo(player.position)
      const noise=Math.min(1,player.speed/6)
      if(d<3.3+4.7*noise && (d<2+3*noise||this.terrain.visible?.(this.position,player.position,.15)!==false)){
        this.danger.copy(player.position)
        this.alarm=2.7
        this.startledBySprint=player.speed>3
      }else if(!this.flight){
        const source=this.animal.disturbance?.()
        if(source){
          this.danger.copy(source.position)
          this.alarm=1.8
          this.startledBySprint=false
        }
      }
      this.check=.12+this.random()*.14
    }
    if(this.flight){this.fly(dt);return}
    this.timer-=dt
    this.flightIn-=dt
    this.bankIn-=dt
    this.retry-=dt
    if(this.threatened){
      if(this.retry<=0){
        this.retry=.9
        if((this.startledBySprint||this.pose.position.distanceTo(this.danger)<2.6)&&this.launch())return
        this.paddle(true)
      }
      return
    }
    const hour=this.hour(),night=hour<5||hour>=19.5
    if(night){
      if(this.activity!=='rest')this.swim.seek(this.position.x,this.position.z)
      this.wait('rest',.5)
      return
    }
    if(this.activity==='bank'&&this.swim.state==='land'&&this.swim.arrived){
      this.wait('feed',1.8+this.random()*2)
      return
    }
    if(this.timer>0 && (!this.swim.arrived||!['paddle','return','escape'].includes(this.activity)))return
    if(this.activity==='feed'||this.activity==='bank'||this.swim.state!=='surface'){
      this.back()
      return
    }
    if(this.flightIn<=0){
      if(this.launch())return
      this.flightIn=4
    }
    if(this.bankIn<=0){
      this.bankIn=22+this.random()*14
      if(this.beach())return
    }
    if(['paddle','return','escape','float'].includes(this.activity)){
      const feed=this.random()<(hour<9||hour>16?.75:.51)
      this.wait(feed?'dabble':'preen',1.9+this.random()*2)
    }else this.paddle()
  }
  steer(){(this.flight??this.swim).steer()}
  step(dt:number){
    if(this.flight){
      const f=this.flight
      const descending=f.state==='land'||f.state==='flare'
      f.step(dt)
      if(f.state==='takeoff'&&f.position.y<.4)this.water.wakes.emit(this.id,f.position.x,f.position.z,1)
      if(f.settled&&!this.landing){
        this.landing=true
        // Reserve the swimming footprint immediately. Keep rendering the
        // final flight pose until the wings have finished folding.
        const {x,z}=f.position
        this.swim=new AquaticMotion(this.id,this.water,swim,x,z,0,f.pose.yaw,this.perches.world.occupied)
        if(!descending){this.sync();return}
        this.splashes++
        for(const side of [-1,0,1]){
          this.water.wakes.emit(this.id,f.position.x+side*.18*Math.cos(f.pose.yaw),
            f.position.z-side*.18*Math.sin(f.pose.yaw),1)
        }
      }
    }else{
      this.swim.step(dt)
      this.gait+=dt*(this.swim.state==='surface'?5+5*this.swim.velocity.length():13*this.swim.velocity.length())
    }
    this.sync()
  }
  interpolate(alpha:number){
    const m=this.flight??this.swim
    m.interpolate(alpha)
    if(this.flight){
      const position=this.pose.position.copy(this.flight.pose.position)
      Object.assign(this.pose,this.flight.pose,{position})
    }else{
      this.pose.position.copy(this.swim.pose.position)
      this.pose.yaw=this.swim.pose.yaw
      this.pose.speed=this.swim.velocity.length()
      this.pose.pitch=this.swim.pose.pitch*.24
      this.pose.bank=this.pose.spread=this.pose.effort=0
      this.pose.state='grounded'
      this.pose.feet=1
    }
  }
  render(_:number,tier:Tier){this.setTier(tier)}
  setTier(tier:Tier){
    this.tier=tier
    const motion=this.flight??this.swim
    motion.setTier(tier)
  }
  release(){
    this.swim.dispose()
    this.flight?.dispose()
    this.perches.world.untrack(this.id)
    this.water.wakes.release(this.id)
  }
}
