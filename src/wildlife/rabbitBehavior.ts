import type { GroundWorld } from './movement'
import type { Individual } from './population'
import { distanceSq,type Location } from './spatial'
import { affinity } from './habitat'
import { preferences } from './species'
import type { PlayerSnapshot } from './types'

export type RabbitState='idle'|'explore'|'forage'|'groom'|'lookout'|'rest'|'alert'|'freeze'|'flee'|'hide'|'recover'
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const offsets=[0,.54,-.54,1.12,-1.12,1.67,-1.67,2.35,-2.35,Math.PI]

export class RabbitBehavior {
  state:RabbitState='idle'
  hunger:number
  fatigue:number
  private remaining:number
  private check=0
  private still=0
  private pressure=0
  private alarm=false
  private source={x:0,z:0}
  private bias:number
  private shelter?:Location
  private course:number

  constructor(private animal:Individual,private world:GroundWorld,private random:()=>number,
              private warn:(origin:Location)=>void,private crowded:(goal:Location)=>boolean){
    this.hunger=.3+.6*random()
    this.fatigue=.15+.55*random()
    this.remaining=.3+random()
    this.bias=(random()-.5)*1.3
    this.course=animal.motion!.yaw
  }

  resetAfterCapture(){
    this.animal.motion!.hop!.stop()
    this.pressure=this.check=this.still=0
    this.alarm=false
    this.shelter=undefined
    this.enter('idle',1)
  }

  hear(origin:Location){
    if(this.pressure===2 || this.state==='flee'||this.state==='hide')return
    Object.assign(this.source,origin)
    this.alarm=true
  }

  private enter(state:RabbitState,time:number){
    this.state=state
    this.remaining=time
  }

  private sense(player:PlayerSnapshot){
    const p=this.animal.position,q=player.position
    const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz,q.y-p.y-.25)
    if(d>15)return 0
    const moving=clamp(player.speed/6)
    const closing=clamp(-(dx*player.velocity.x+dz*player.velocity.z)/(6*Math.max(1,d)))
    const heard=moving>.08 && d<3+moving*10
    const seen=d<10+5*moving && (this.world.visible?.(p,q,.27)??true)
    if(!heard && !seen && d>1.6)return 0
    if(this.still>6 && d>6)return 0
    Object.assign(this.source,q)
    return d<3.5 || d<5+5*closing+2*moving ? 2 : 1
  }

  // Only sample the escape fan on a new threat. The motion controller
  // validates each subsequent landing against live occupancy and terrain.
  private cover(){
    const {position:p,home}=this.animal
    const away=Math.atan2(p.x-this.source.x,p.z-this.source.z)+this.bias
    let best=0
    this.shelter=undefined
    for(const offset of offsets){
      for(const length of [3,6]){
        const x=p.x+Math.sin(away+offset)*length,z=p.z+Math.cos(away+offset)*length
        const goal={x,z}
        if(distanceSq(goal,home)>home.radius**2 || this.crowded(goal))continue
        const gain=Math.sqrt(distanceSq(goal,this.source))-Math.sqrt(distanceSq(p,this.source))
        if(gain<1)continue
        const h=this.world.sample(x,z)
        if(!h?.suitable || h.slope>preferences.rabbit.maxGrade || h.bank<.55 || h.shore<.55 ||
           h.y>preferences.rabbit.maxHeight || Math.min(h.tree,h.rock)<.55)continue
        const score=gain*.35+h.woodland*3+Math.max(0,3-Math.min(h.tree,h.rock))
        if(score>best){
          best=score
          this.shelter=goal
        }
      }
    }
  }

  private bound(flee:boolean){
    const {position:p,motion,home}=this.animal
    const origin=flee ? this.source : home
    const away=Math.atan2(p.x-origin.x,p.z-origin.z)
    const target=this.shelter
    let yaw=this.course+(this.random()-.5)*1.3
    if(flee) yaw=target ? Math.atan2(target.x-p.x,target.z-p.z) : away+this.bias
    else if(distanceSq(home,p)>36) yaw=away+Math.PI+this.bias
    const feeding=this.state==='forage'
    const length=flee ? 1.25+this.random()*.36 : feeding ? .23 : .42+this.random()*.36
    const speed=flee ? 5.6 : feeding ? .65 : 1.25+this.random()*.85
    for(const offset of offsets){
      const angle=yaw+offset
      const goal={x:p.x+length*Math.sin(angle),z:p.z+length*Math.cos(angle)}
      if(flee && distanceSq(goal,this.source)<distanceSq(p,this.source)-.1)continue
      if(this.crowded(goal))continue
      if(motion!.planHop(angle,length,speed)){
        this.course=angle
        return true
      }
    }
    return false
  }

  update(dt:number,hour:number,player:PlayerSnapshot,predator?:()=>Individual|undefined){
    this.remaining-=dt
    this.check-=dt
    this.still=player.speed>.15 ? 0 : this.still+dt
    const {motion,position:p}=this.animal
    const active=(hour>=5 && hour<8) || (hour>=17 && hour<20)
    this.hunger=clamp(this.hunger+dt*(this.state==='forage'?-.14:active ? .035 : .016))
    this.fatigue=clamp(this.fatigue+dt*(this.state==='rest'?-.13:this.state==='flee' ? .09 : .012))
    // Only direct observations can warn neighbours. Never echo a received alarm.
    if(this.check<=0){
      this.check=.15
      const last=this.pressure
      this.pressure=this.sense(player)
      const fox=predator?.()
      if(fox && this.pressure!==2){
        const urgent=distanceSq(p,fox.position)<5**2 || fox.fox?.state==='chase' || fox.fox?.state==='pounce'
        this.pressure=urgent?2:1
        Object.assign(this.source,fox.position)
      }
      if(this.pressure===2 && last!==2)this.warn(this.source)
    }
    if(motion!.hop!.busy)return
    const danger=this.pressure===2 || this.alarm
    this.alarm=false
    if(danger && this.state!=='flee' && this.state!=='hide'){
      this.cover()
      this.enter('flee',1.35+this.random()*.7)
    }
    if(this.state==='flee'){
      if(this.pressure===2 && this.shelter && distanceSq(this.shelter,this.source)<distanceSq(p,this.source)){
        this.shelter=undefined
      }
      const arrived=this.shelter && distanceSq(p,this.shelter)<1
      if((!arrived && this.remaining>0 || this.pressure===2) && this.bound(true))return
      this.shelter=undefined
      this.enter('hide',1.6+this.random()*2)
      return
    }
    if(this.state==='hide'){
      if(this.pressure===2 && (this.remaining<1 || distanceSq(this.source,p)<16)){
        this.cover()
        this.enter('flee',1.5)
      }else if(!this.pressure && this.remaining<=0)this.enter('recover',1+this.random()*2)
      return
    }
    if(this.pressure){
      motion!.face(Math.atan2(this.source.x-p.x,this.source.z-p.z))
      if(this.state==='alert'){
        if(this.remaining<=0)this.enter('freeze',1+this.random())
      }else if(this.state!=='freeze')this.enter('alert',.45+this.random()*.4)
      return
    }
    if(this.state==='alert'||this.state==='freeze'){
      this.enter('recover',.7+this.random())
      return
    }
    if(this.remaining>0){
      if(this.state==='explore' && !this.bound(false))this.enter('idle',.6)
      return
    }
    const roll=this.random()
    const h=this.world.sample(p.x,p.z)
    if(this.fatigue>(active ? .85 : .55) || (!active && roll<.2)){
      this.enter('rest',3+this.random()*5)
    }else if(this.hunger>(active ? .24 : .52) && h && affinity(preferences.rabbit,h)>0){
      this.enter('forage',1.5+this.random()*2)
      this.bound(false)
    }else if(roll<.65)this.enter('explore',1.2+this.random()*1.8)
    else if(roll<.78)this.enter('groom',1.8)
    else if(roll<.93)this.enter('lookout',1.3)
    else this.enter('idle',1)
  }
}
