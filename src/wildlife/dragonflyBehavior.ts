import { MathUtils, Vector3 } from 'three'
import { contact, type Landing } from './butterflyHabitat'
import type { Bank } from './dragonflies'
import type { FlightWorld } from './flightWorld'
import { wildlifeRandom } from './simulation'
import type { Animal, AnimalId, Environment } from './types'

type Activity='perch'|'roost'|'patrol'|'hover'|'hunt'|'escape'|'approach'
const tau=Math.PI*2
const {lerp,clamp}=MathUtils

export class Dragonfly implements Animal {
  readonly species='dragonfly'
  readonly id:AnimalId
  readonly motion=this
  readonly position=new Vector3()
  readonly pose=new Vector3()
  readonly velocity=new Vector3()
  readonly gnat=new Vector3()
  private drift=new Vector3()
  private lifting=false
  private descending=false
  private previous=new Vector3()
  private target=new Vector3()
  private next=new Vector3()
  private delta=new Vector3()
  private random
  private player?:Environment['player']
  private pause=0
  private alarm=0
  private strikes=0
  private heading=0
  private lastHeading=0
  private phase=0
  private lastPhase=0
  private amplitude=0
  private lastAmplitude=0
  activity:Activity='perch'
  yaw=0
  pitch=0
  bank=0
  fore=0
  hind=0
  constructor(readonly home:Bank,private air:FlightWorld,private hour:()=>number,
    private wind:()=>number,private site:Landing){
    this.id=`dragonfly:${home.seed}`
    this.random=wildlifeRandom(Math.imul(home.seed,2654435761))
    this.pause=1.5+this.random()*2
    this.phase=this.lastPhase=this.random()*tau
    contact(site,wind(),this.position)
    this.previous.copy(this.position)
    this.heading=this.lastHeading=Math.atan2(home.water.x-this.position.x,home.water.z-this.position.z)
    if(!this.day())this.activity='roost'
    this.interpolate(1)
  }
  private day(){const h=this.hour();return h>=7&&h<18}
  get landed(){return this.activity==='perch'||this.activity==='roost'}
  update(_:number,env:Environment){this.player=env.player}
  steer(){
    if(!this.player||this.alarm>0||!this.day())return
    const {position:p,speed}=this.player
    const away=this.delta.subVectors(this.position,p)
    if(Math.abs(away.y)>2.5||Math.hypot(away.x,away.z)>1.65+Math.min(speed*.22,1))return
    away.y=0
    if(!away.lengthSq())away.x=1
    this.target.copy(this.position).addScaledVector(away.normalize(),3)
    this.target.y+=.85
    this.activity='escape'
    this.alarm=1.6
    this.strikes=2
  }
  private hover(){
    this.activity='hover'
    this.target.copy(this.position)
    this.pause=.48+this.random()*.84
  }
  private returnHome(){
    const sites=this.home.sites
    const start=(sites.indexOf(this.site)+1)%sites.length
    for(let i=0;i<sites.length;i++){
      const s=sites[(start+i)%sites.length]
      contact(s,this.wind(),this.target)
      if(!this.air.clear(this.target,.007))continue
      this.descending=!!s.bend
      this.site=s
      this.activity='approach'
      return
    }
    this.hover()
  }
  private depart(){
    this.activity='patrol'
    this.lifting=true
    this.target.copy(this.position)
    this.target.y+=.26
    this.strikes=0
  }
  step(dt:number){
    this.previous.copy(this.position)
    this.lastHeading=this.heading
    this.lastPhase=this.phase
    this.lastAmplitude=this.amplitude
    this.pause-=dt
    this.alarm-=dt
    if(this.landed){
      contact(this.site,this.wind(),this.position)
      this.activity=this.day()?'perch':'roost'
      if(this.day()&&this.pause<=0)this.depart()
    }else if(!this.day()&&this.activity!=='approach'&&
      (this.activity!=='hover'||this.pause<=0))this.returnHome()
    else if(this.activity==='hover'&&this.pause<=0){
      if(this.strikes>=2)this.returnHome()
      else{
        // Project an ephemeral gnat's drift to the interception point.
        // No prey actors, resident lookups or shared random draws.
        const angle=this.random()*tau
        this.gnat.copy(this.home.water)
        this.gnat.x+=Math.sin(angle)*1.25
        this.gnat.z+=Math.cos(angle)*1.25
        this.gnat.y=.38+this.random()*.85
        this.drift.set(Math.cos(angle),.12,-Math.sin(angle)).multiplyScalar(.62)
        this.activity='hunt'
        this.strikes++
      }
    }
    if(!this.landed){
      if(this.activity==='approach'){
        contact(this.site,this.wind(),this.target)
        if(!this.descending)this.target.y+=.4
      }
      if(this.activity==='hunt'){
        this.gnat.addScaledVector(this.drift,dt)
        this.target.copy(this.gnat).addScaledVector(this.drift,this.position.distanceTo(this.gnat)/5)
      }
      this.fly(dt)
    }
    this.phase+=dt*tau*(33+this.velocity.length()*.84)
    this.amplitude=lerp(this.amplitude,this.landed?0:.77,.65)
  }
  private fly(dt:number){
    const approach=this.activity==='approach',hover=this.activity==='hover'
    const d=this.delta.subVectors(this.target,this.position)
    const distance=d.length()
    if(hover){
      d.y+=.024*Math.sin(this.phase*.13)
      d.x+=.018*Math.sin(this.phase*.08)
    }
    const launch=this.activity==='patrol'&&this.lifting
    const speed=approach?3:hover ? .42 : this.activity==='patrol'?4:6
    // Face the hunting ground while hovering and strafing backwards.
    const face=hover?this.next.subVectors(this.home.water,this.position):d
    let turn=0
    if(Math.hypot(face.x,face.z)>.09){
      const error=Math.atan2(face.x,face.z)-this.heading
      turn=clamp(Math.atan2(Math.sin(error),Math.cos(error)),-dt*12,dt*12)
      this.heading+=turn
    }
    this.bank=lerp(this.bank,-turn*.85,.48)
    const braking=Math.sqrt(2*23*distance)
    d.multiplyScalar(approach?8:11).clampLength(0,hover?speed:Math.min(speed,braking))
    d.sub(this.velocity).clampLength(0,dt*29)
    this.velocity.add(d)
    this.pitch=lerp(this.pitch,clamp(-this.velocity.y*.13,-.45,.45),.4)
    this.next.copy(this.position).addScaledVector(this.velocity,dt)
    const nearSupport=launch||(approach&&distance<.25)||this.lastAmplitude<.5
    const r=nearSupport ? .007 : .045
    if(!this.air.corridor(this.position,this.next,r)){
      this.velocity.setScalar(0)
      this.hover()
      this.target.y+=.35
      this.strikes=2
      return
    }
    this.position.copy(this.next)
    const tolerance=approach ? .012 : this.activity==='hunt' ? .045 : .13
    if(hover||this.position.distanceTo(this.target)>tolerance)return
    if(launch){
      this.lifting=false
      this.target.copy(this.home.water)
      this.target.y+=this.random()*.55
      return
    }
    if(approach&&!this.descending){
      this.descending=true
      return
    }
    if(approach){
      this.position.copy(this.target)
      this.velocity.setScalar(0)
      this.pitch=this.bank=0
      this.activity=this.day()?'perch':'roost'
      this.pause=1.8+this.random()*3
    }else this.hover()
  }
  interpolate(alpha:number){
    this.pose.lerpVectors(this.previous,this.position,alpha)
    this.yaw=lerp(this.lastHeading,this.heading,alpha)
    const a=lerp(this.lastAmplitude,this.amplitude,alpha)
    const phase=lerp(this.lastPhase,this.phase,alpha)
    this.fore=.09+a*Math.sin(phase)
    this.hind=-.06+a*Math.sin(phase+1.62)
  }
}
