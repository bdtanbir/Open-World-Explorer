import { MathUtils, Vector3 } from 'three'
import { waterAt } from '../island/waterSurface'
import { AquaticMotion, type AquaticWorld } from './aquaticMotion'
import type { Individual } from './population'
import type { Animal, Environment, Tier } from './types'

type Activity='school'|'rest'|'feed'|'rise'|'jump'|'escape'
const duration=.54
export class TroutBehavior implements Animal {
  readonly species='trout'
  readonly id
  readonly motion:AquaticMotion
  readonly position
  readonly center=new Vector3()
  readonly impact=new Vector3()
  tier:Tier='dormant'
  activity:Activity='school'
  phase:number
  private beat=0
  private stride=0
  pitch=0
  spray=1
  splashes=0
  private remaining:number
  private ripple=0
  private disturbanceCheck=0
  private rethink=0
  private jumpIn:number
  private bearing:number
  private depth=.23

  constructor(readonly fish:Individual,world:AquaticWorld,private school:Individual[],
    private random:()=>number,private moved:()=>void){
    this.id=fish.id
    const {x,z}=fish.position
    const f=waterAt(x,z)
    this.bearing=Math.hypot(f.flowX,f.flowZ)>.1?Math.atan2(-f.flowX,-f.flowZ):random()*6.28
    this.motion=new AquaticMotion(this.id,world,{radius:.18,draft:.064,speed:.48,
      acceleration:2.4,turnRate:4,verticalSpeed:.52},x,z,.24,this.bearing)
    this.position=this.motion.position
    Object.assign(fish.position,this.position)
    this.phase=this.beat=random()*6.28
    this.remaining=3+random()*4
    this.jumpIn=9+random()*25
    this.setTier('dormant')
  }

  setTier(tier:Tier){
    this.tier=tier
    this.motion.setTier(tier)
    if(tier==='dormant')this.spray=1
  }

  update(dt:number,env:Environment,tier:Tier){
    this.setTier(tier)
    if(tier==='dormant')return
    const p=this.position,player=env.player.position,m=this.motion
    const w=m.world.sample(p.x,p.z)!
    const dx=p.x-player.x,dz=p.z-player.z
    this.beat+=this.stride
    this.stride=dt*(5+16*m.velocity.length())
    this.spray+=dt
    this.ripple-=dt
    this.remaining-=dt
    this.jumpIn-=dt
    this.rethink-=dt
    if(this.activity==='jump'){
      if(this.remaining>0)return
      this.impact.set(p.x,w.surface,p.z)
      this.spray=0
      this.splashes++
      if(tier==='near')m.world.wakes.emit(this.id,p.x,p.z,1)
      this.jumpIn=35+this.random()*65
    }
    const playerNear=Math.hypot(dx,dz)<2.1+Math.min(2,env.player.speed*.45)
    this.disturbanceCheck-=dt
    if(playerNear){
      this.activity='escape'
      this.remaining=1.4
      this.bearing=Math.atan2(dx,dz)
      this.depth=.38
    }else if(this.disturbanceCheck<=0 && (this.activity!=='escape'||this.remaining<=.85)){
      this.disturbanceCheck=.25
      const duck=this.fish.disturbance?.()
      if(duck){
        this.activity='escape'
        // Hold the escape course through brief gaps between wake samples.
        this.remaining=1.15
        this.bearing=Math.atan2(p.x-duck.position.x,p.z-duck.position.z)
        this.depth=.38
      }
    }
    if(this.remaining<=0){
      const roll=this.random()
      if(this.activity==='rise' && this.jumpIn<=0 && tier==='near' && w.depth>.4 &&
          w.surface-p.y<.085 && m.velocity.length()>.15){
        this.activity='jump'
        this.remaining=duration
        m.profile.speed=.98
        return
      }
      if(this.activity!=='school'){
        this.activity='school'
        this.remaining=4+this.random()*6
        this.depth=.16+this.random()*.18
        this.bearing+=this.random()*2-1
        if(this.splashes && this.random()<.4)this.bearing+=Math.PI
      }else{
        this.activity=this.jumpIn<=0||roll<.42?'rise':roll<.72?'feed':'rest'
        this.depth=this.activity==='rise'?.064:this.activity==='feed'?.42:.32
        this.remaining=1.7+this.random()*1.4
      }
      this.rethink=0
    }
    if(this.rethink>0 && this.activity!=='escape')return
    this.rethink=.32
    if(this.activity==='rest'){
      m.seek(p.x,p.z,this.depth)
      return
    }
    const flow=waterAt(p.x,p.z),home=this.fish.home
    let x=Math.sin(this.bearing),z=Math.cos(this.bearing)
    if(this.activity!=='escape'){
      // Rheotaxis plus loose cohesion, velocity matching and short-range separation.
      x-=flow.flowX*.9
      z-=flow.flowZ*.9
      const pull=Math.hypot(home.x-p.x,home.z-p.z)>4?.65:.07
      x+=(home.x-p.x)*pull
      z+=(home.z-p.z)*pull
      for(const other of this.school){
        if(!other.trout||other===this.fish)continue
        const a=other.position.x-p.x,b=other.position.z-p.z,d=Math.hypot(a,b)
        const weight=d<1?-2/Math.max(.1,d):.32/this.school.length
        x+=a*weight+other.trout.motion.velocity.x*.34
        z+=b*weight+other.trout.motion.velocity.z*.34
      }
    }
    const yaw=Math.atan2(x,z)
    for(const offset of [0,.6,-.6,1.3,-1.3,Math.PI]){
      const u=Math.sin(yaw+offset),v=Math.cos(yaw+offset)
      const tx=p.x+u*1.6,tz=p.z+v*1.6
      if(waterAt(tx,tz).sea>0||!m.seek(tx,tz,this.depth))continue
      const speed=this.activity==='escape'?1.48:this.activity==='feed'?.19:.55
      m.profile.speed=speed+.14*(u*flow.flowX+v*flow.flowZ)
      break
    }
  }

  render(alpha:number,tier:Tier){
    this.setTier(tier)
    if(tier==='dormant')return
    Object.assign(this.fish.position,this.position)
    this.moved()
    this.phase=this.beat+alpha*this.stride
    const pose=this.motion.pose
    this.center.copy(pose.position)
    const w=this.motion.world.sample(this.center.x,this.center.z)!
    // Reserve the entire bent tail above sloping ground. Allow the pose
    // to follow a receding wave even if the motion is stopped at the bank.
    this.center.y=MathUtils.clamp(this.center.y,w.bed+.145,w.surface-.064)
    this.pitch=MathUtils.clamp(pose.pitch,-.13,.13)
    if(this.activity==='rise'){
      this.pitch=-.38
      if(w.surface-this.center.y<.075 && this.ripple<=0 && tier==='near'){
        this.motion.world.wakes.emit(this.id,this.center.x,this.center.z,.35)
        this.ripple=1.2
      }
    }
    if(this.activity==='jump'){
      const t=duration-this.remaining+Math.min(this.remaining,alpha*.05)
      this.center.y+=4.905*t*(duration-t)
      this.pitch=-.85*Math.sin(2*Math.PI*t/duration)
    }
  }
}
