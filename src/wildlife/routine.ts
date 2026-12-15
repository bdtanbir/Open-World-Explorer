import { footSurface } from '../island/terrain'
import type { GroundMotion, GroundWorld } from './movement'
import type { Individual } from './population'
import type { Posture } from './animation'
import { distanceSq } from './spatial'

type State='wander'|'approach'|'align'|'graze'|'drink'|'rest'|'sleep'|'rise'
const bound=(n:number)=>Math.min(1,Math.max(0,n))

// Decide at natural stops. The motion controller owns acceleration, arrival
// and obstacle recovery even when the destination is a resource.
export class DeerRoutine {
  state:State='wander'
  readonly needs
  private remaining:number
  private retryWater=0
  private yaw=0
  constructor(private animal:Individual,private motion:GroundMotion,
              private world:GroundWorld,private random:()=>number){
    this.needs={hunger:.32+.54*random(),thirst:.35+.58*random(),fatigue:.23+.49*random()}
    this.remaining=3+random()*4
  }

  get posture():Posture {
    switch(this.state){
      case 'graze': case 'drink': case 'rest': case 'sleep': return this.state
      default:return 'stand'
    }
  }

  private enter(state:State,duration:number){
    this.state=state
    this.remaining=duration
    this.motion.holding=state!=='wander' && state!=='approach'
    this.motion.face(this.motion.yaw)
  }

  // Scan a limited fan of rays, refining only real land/water crossings.
  private seekWater(){
    const {position:p,home}=this.animal
    const start=this.random()*Math.PI*2
    for(let i=0;i<24;i++){
      const yaw=start+i*2.4, dx=Math.sin(yaw),dz=Math.cos(yaw)
      let lo=0,hi=home.radius+Math.sqrt(distanceSq(p,home))
      const dry=(r:number)=>this.world.height(p.x+r*dx,p.z+r*dz)>0
      if(dry(hi)) continue
      for(let j=0;j<10;j++){
        const mid=(lo+hi)/2
        if(dry(mid)) lo=mid
        else hi=mid
      }
      const x=p.x+(lo-.66)*dx,z=p.z+(lo-.66)*dz
      const h=this.world.sample(x,z)
      if(lo<1 || !h || h.shore<14 || h.bank>1.4 || h.slope>.25) continue
      if(this.motion.setDestination({x,z},true)){
        this.yaw=yaw
        this.enter('approach',0)
        return true
      }
    }
    return false
  }

  resume(){
    this.enter('wander',2+this.random()*4)
  }

  update(dt:number,hour:number,interrupted=false){
    const n=this.needs, state=this.state
    const night=hour<5 || hour>=20
    const twilight=!night && (hour<8 || hour>=17)
    n.hunger=bound(n.hunger+dt*(state==='graze'?-.065:twilight?.011:.007))
    n.thirst=bound(n.thirst+dt*(state==='drink'?-.1:state==='graze'?-.009:.006))
    n.fatigue=bound(n.fatigue+dt*(state==='sleep'?-.035:state==='rest'?-.029:night?.012:.005))
    if(interrupted) return
    this.remaining-=dt
    this.retryWater-=dt
    if(this.remaining>0) return
    if(!this.motion.idle) return
    const p=this.animal.position
    if(state==='approach'){
      this.enter('align',2.2)
      this.motion.face(this.yaw)
      return
    }
    if(state==='align'){
      const x=p.x+Math.sin(this.yaw)*.74,z=p.z+Math.cos(this.yaw)*.74
      const water=this.world.sample(x,z)
      if(water && water.y<=0 && water.shore>14 && water.bank<.3 && !water.excluded &&
         Math.min(water.tree,water.rock)>.3 && p.y<.23){
        this.enter('drink',5+this.random()*4)
      }else this.enter('wander',4)
      return
    }
    if(state==='rest' && night && n.fatigue>.18){
      this.enter('sleep',14+this.random()*18)
      return
    }
    if(state!=='wander'){
      if(state==='rise') this.enter('wander',4+this.random()*10)
      else this.enter('rise',1.6)
      return
    }
    const h=this.world.sample(p.x,p.z)
    if(!h?.suitable) return
    if(n.thirst>.65 && this.retryWater<=0){
      this.retryWater=30+this.random()*25
      if(h.bank<40 && this.seekWater()) return
    }
    if(n.fatigue>(night?.32:twilight?.88:.68) && h.slope<.21 && h.bank>2 && h.woodland>.2){
      this.enter('rest',night?3:10+this.random()*12)
    }else if(n.hunger>(twilight?.36:.5) && footSurface(p.x,p.z,h.y,h.slope)==='grass'){
      this.enter('graze',5+this.random()*7)
    }else this.remaining=2+this.random()*5
  }
}
