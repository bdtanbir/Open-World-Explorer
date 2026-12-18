import { MathUtils, Vector3 } from 'three'
import { contact, type Landing, type Meadow } from './butterflyHabitat'
import type { FlightWorld } from './flightWorld'
import { wildlifeRandom } from './simulation'
import type { Animal, AnimalId, Environment } from './types'

const {clamp,lerp,smoothstep}=MathUtils
const tau=Math.PI*2
const wrap=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x))
type Activity='nectar'|'rest'|'roost'|'flutter'|'glide'|'approach'|'escape'

export class Butterfly implements Animal {
  readonly species='butterfly'
  readonly id:AnimalId
  readonly motion=this
  readonly position=new Vector3()
  readonly pose=new Vector3()
  private previous=new Vector3()
  private from=new Vector3()
  private target=new Vector3()
  private next=new Vector3()
  private across=new Vector3()
  private random
  private site:Landing
  private player?:Environment['player']
  private time=0
  private duration=0
  private pause=0
  private alarm=0
  private lift=0
  private sway=0
  private visits=0
  private phase=0
  private previousPhase=0
  private heading=0
  private lastHeading=0
  private tilt=0
  private lastTilt=0
  private roll=0
  private lastRoll=0
  private frequency=0
  private amplitude=0
  private lastAmplitude=0
  private opening=0
  private lastOpening=0
  private extension=0
  activity:Activity='nectar'
  yaw=0
  bank=0
  pitch=0
  wing=0
  probe=0
  get flying(){return this.duration>0}

  constructor(readonly patch:Meadow,private air:FlightWorld,private hour:()=>number,
    private wind:()=>number,first:Landing){
    this.id=`butterfly:${patch.seed}`
    this.random=wildlifeRandom(Math.imul(patch.seed,2654435761))
    this.heading=this.lastHeading=this.random()*tau
    this.previousPhase=this.phase=this.random()*tau
    this.site=first
    this.touchDown()
    this.previous.copy(this.position)
    this.animate(0)
    this.interpolate(1)
  }

  private daylight(){
    const h=this.hour()
    return smoothstep(h,6.5,9)*(1-smoothstep(h,16,18.5))
  }
  private touchDown(){
    contact(this.site,this.wind(),this.position)
    this.duration=0
    this.tilt=this.roll=0
    this.activity=!this.daylight()?'roost':this.site.bend?'rest':'nectar'
    this.pause=(this.site.bend?2.5:1.6)+this.random()*2.3
    if(!this.site.bend)this.visits++
  }

  update(_:number,env:Environment){this.player=env.player}

  private depart(player:Environment['player'],flee:boolean){
    const day=this.daylight()
    const rest=!day||(!this.site.bend&&this.visits%2===0)
    const options=rest?this.patch.blades:this.patch.flowers
    const start=Math.floor(this.random()*options.length)
    let best=-Infinity,choice:Landing|undefined
    for(let i=0;i<options.length;i++){
      const site=options[(start+i)%options.length]
      const d=site.point.distanceTo(this.position)
      if(d<.32||d>5.5)continue
      const away=Math.hypot(site.point.x-player.position.x,site.point.z-player.position.z)
      const score=(flee?away*2:Math.min(2,away))-Math.abs(d-1.8)*.4+this.random()
      if(score<=best||!this.air.clear(contact(site,this.wind(),this.next),.056))continue
      choice=site
      best=score
    }
    if(!choice){this.pause=.55;return}
    this.site=choice
    this.from.copy(this.position)
    contact(choice,this.wind(),this.target)
    const distance=this.target.distanceTo(this.from)
    this.across.subVectors(this.target,this.from)
    this.across.set(-this.across.z,0,this.across.x).normalize()
    this.sway=(this.random()-.5)*Math.min(1.25,distance*.65)
    this.lift=(flee?.85:.36)+this.random()*.33
    this.duration=Math.max(1.25,distance/(flee?1.65:.96)+.65)
    this.time=0
    this.activity=flee?'escape':'flutter'
    this.frequency=7+this.random()*2
    return true
  }

  steer(){
    const player=this.player
    if(!player)return
    const day=this.daylight()
    const range=Math.hypot(player.position.x-this.position.x,player.position.z-this.position.z,
      player.position.y-this.position.y)
    if(range<1.35+Math.min(.95,player.speed*.25)&&this.alarm<=0&&(day||player.speed>.4)){
      this.alarm=2.5
      this.depart(player,true)
    }else if(!this.flying){
      if(!day&&this.site.bend)this.activity='roost'
      else if(day&&this.activity==='roost')this.activity='rest'
      else if(this.pause<=0||(!day&&!this.site.bend))this.depart(player,false)
    }
  }

  step(dt:number){
    const player=this.player
    if(!player)return
    this.previous.copy(this.position)
    this.lastHeading=this.heading
    this.lastRoll=this.roll
    this.lastTilt=this.tilt
    this.alarm-=dt
    this.pause-=dt*(.3+.7*this.daylight())
    if(!this.flying)contact(this.site,this.wind(),this.position)
    else{
      this.time+=dt
      const t=Math.min(1,this.time/this.duration)
      const u=t*t*(3-2*t),envelope=Math.sin(Math.PI*t)
      contact(this.site,this.wind(),this.target)
      this.next.lerpVectors(this.from,this.target,u)
      this.next.addScaledVector(this.across,envelope*(this.sway+.09*Math.sin(t*tau*2)))
      this.next.y+=envelope*(this.lift+.045*Math.sin(16*this.time))
      const floor=this.air.surface(this.next.x,this.next.z)
      this.next.y=Math.max(this.next.y,floor+.09)
      if(!this.air.corridor(this.position,this.next,.056)){
        if(!this.depart(player,false))this.time-=dt
        this.animate(dt)
        return
      }
      const dx=this.next.x-this.position.x,dz=this.next.z-this.position.z
      const turn=wrap(Math.atan2(dx,dz)-this.heading)
      this.tilt=lerp(this.tilt,clamp((this.position.y-this.next.y)*8,-.35,.35)*envelope,.4)
      this.heading+=clamp(turn,-dt*7,dt*7)
      this.roll=lerp(this.roll,clamp(-turn*.9,-.62,.62)*envelope,.32)
      this.position.copy(this.next)
      if(t>=1)this.touchDown()
      else if(t>.8)this.activity='approach'
      else if(this.activity!=='escape')this.activity=t>.48&&t<.64?'glide':'flutter'
    }
    this.animate(dt)
  }

  private animate(dt:number){
    this.previousPhase=this.phase
    this.lastAmplitude=this.amplitude
    this.lastOpening=this.opening
    const flapping=this.flying&&this.activity!=='glide'
    const rate=flapping?this.frequency+(this.activity==='escape'?2:0):this.flying?.8:.44
    const blend=dt?.65:1
    const folded=this.activity==='roost'
    const resting=this.activity==='rest'
    const opening=this.flying?(flapping?.39:.23):folded?1.49:resting?1.19:.64
    const amplitude=this.flying?(flapping?.92:.065):folded?0:resting?.24:.45
    this.opening=lerp(this.opening,opening,blend)
    this.amplitude=lerp(this.amplitude,amplitude,blend)
    this.phase+=dt*tau*rate
    this.extension=lerp(this.extension,this.activity==='nectar'?1:0,.4)
  }

  interpolate(alpha:number){
    if(this.flying)this.pose.lerpVectors(this.previous,this.position,alpha)
    else contact(this.site,this.wind(),this.pose)
    this.yaw=lerp(this.lastHeading,this.heading,alpha)
    this.pitch=lerp(this.lastTilt,this.tilt,alpha)
    this.bank=lerp(this.lastRoll,this.roll,alpha)
    const phase=lerp(this.previousPhase,this.phase,alpha)
    const wave=Math.sin(phase+.17*Math.sin(phase))
    this.wing=lerp(this.lastOpening,this.opening,alpha)+wave*lerp(this.lastAmplitude,this.amplitude,alpha)
    this.probe=this.extension*(.94+.06*Math.sin(phase*3))
  }
}
