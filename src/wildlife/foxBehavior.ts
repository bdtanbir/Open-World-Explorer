import { affinity } from './habitat'
import type { GroundWorld } from './movement'
import type { Individual } from './population'
import { distanceSq, type Location } from './spatial'
import { preferences } from './species'
import type { PlayerSnapshot } from './types'

export type FoxState='idle'|'patrol'|'investigate'|'stalk'|'observe'|'rest'|'sleep'|
  'chase'|'pounce'|'feed'|'alert'|'withdraw'|'flee'|'hide'|'recover'|'returnHome'

const clamp=(v:number)=>Math.max(0,Math.min(1,v))

export class FoxBehavior {
  state:FoxState='idle'
  awareness=0
  fatigue:number
  look=0
  prey?:Individual
  meal?:Individual
  get pouncePhase(){return this.state==='pounce'?clamp(1-this.remaining/.3):0}
  private cooldown=0
  private huntTime=0
  private remaining:number
  private check=0
  private pressure=0
  private source={x:0,z:0}
  private shelter:Location
  private recent:Location[]=[]
  private caution:number
  private curiosity:number
  private blocked=false
  private crossing=false
  private lastRecovery=0
  private readonly motion

  constructor(private animal:Individual,private world:GroundWorld,private random:()=>number){
    this.motion=animal.motion!
    this.motion.holding=true
    this.shelter={x:animal.home.x,z:animal.home.z}
    this.caution=.9+.2*random()
    this.curiosity=.2+.3*random()
    this.fatigue=.35+.35*random()
    this.remaining=.4+random()
    this.check=.15*random()
  }

  private pause(state:FoxState,seconds:number){
    this.crossing=false
    this.state=state
    this.remaining=seconds
    this.motion.respond(this.motion.yaw,0)
  }

  // Environmental points only. The motion controller validates the final
  // footprint and every step, including generic separation from solids.
  private route(state:'patrol'|'stalk'|'withdraw'|'flee'|'returnHome'){
    const {position:p,home}=this.animal
    const escape=state==='withdraw'||state==='flee'
    const returning=state==='returnHome'
    this.crossing=false
    const range=state==='stalk'?2.5:state==='flee'?13:state==='withdraw'?7:10
    const candidates:{point:Location,score:number}[]=[]
    const heading=escape?Math.atan2(p.x-this.source.x,p.z-this.source.z):this.motion.yaw
    for(let i=0;i<12;i++){
      const angle=heading+(this.random()-.5)*(escape?3.1:Math.PI*2)
      const r=range*(.48+.52*this.random())
      const point=returning && i===0?this.shelter:{x:p.x+r*Math.sin(angle),z:p.z+r*Math.cos(angle)}
      if(distanceSq(point,home)>home.radius**2)continue
      const h=this.world.sample(point.x,point.z)
      if(!h)continue
      const cover=affinity(preferences.fox,h)
      if(!cover)continue
      let score=cover+.4/(1+h.tree)-h.slope+this.random()*.28
      if(escape)score+=.12*Math.sqrt(distanceSq(point,this.source))
      else if(returning)score-=.26*Math.sqrt(distanceSq(point,this.shelter))
      else if(this.recent.some(old=>distanceSq(old,point)<9))score-=1.3
      candidates.push({point,score})
    }
    const speed=state==='stalk'?.49:state==='flee'?5.6:state==='withdraw'?1.95:
      returning||this.random()<.64?2.15:1.08
    for(const {point} of candidates.sort((a,b)=>b.score-a.score)){
      if(!this.motion.setDestination(point,false,speed))continue
      this.motion.resume()
      this.motion.holding=false
      this.state=state
      this.remaining=state==='flee'?3.4:state==='withdraw'?3.8:13
      this.recent.push(point)
      if(this.recent.length>3)this.recent.shift()
      this.lastRecovery=this.motion.recoveries
      this.blocked=false
      return
    }
    // No preferred endpoint. Cross a short stretch of exposed ground
    // using the existing braking-distance probes, then reassess cover.
    if(escape){
      for(const offset of [0,.75,-.75,1.4,-1.4]){
        const yaw=heading+offset
        const x=p.x+2*Math.sin(yaw),z=p.z+2*Math.cos(yaw)
        if(distanceSq({x,z},home)>home.radius**2)continue
        const h=this.world.sample(x,z)
        if(!h?.suitable || h.slope>preferences.fox.maxGrade || h.bank<.4 || h.shore<.4)continue
        this.motion.respond(yaw,Math.min(speed,3.8))
        this.crossing=true
        this.blocked=false
        this.state=state
        this.remaining=1.4
        return
      }
    }
    // A blocked exit should not force a turn back into the player.
    this.blocked=true
    this.pause(escape?'hide':'observe',.6+this.random())
  }

  private sense(player:PlayerSnapshot){
    const p=this.animal.position,q=player.position
    const x=q.x-p.x,z=q.z-p.z,d=Math.hypot(x,z,q.y-p.y-.4)
    this.pressure=0
    if(d>25)return
    const facing=(x*Math.sin(this.motion.yaw)+z*Math.cos(this.motion.yaw))/Math.max(.01,d)
    const approaching=clamp(-(x*player.velocity.x+z*player.velocity.z)/Math.max(.01,d*4))
    const sound=clamp(player.speed/6)
    const visible=this.world.visible?.(p,q,.43)??true
    const sight=visible?(this.state==='sleep'?.25:.9+.1*facing):0
    const signal=Math.max(sight,sound*.72)
    this.pressure=d<5?1:clamp(((16-d)/13+.24*sound+.24*approaching)*signal*this.caution)
    if(this.pressure>0)Object.assign(this.source,q)
  }

  private hunt(dt:number,find:()=>Individual|undefined,capture:(rabbit:Individual)=>boolean){
    const {position:p,home}=this.animal
    const rabbit=find()
    if(!this.prey){
      if(!rabbit || distanceSq(home,rabbit.position)>home.radius**2)return false
      this.prey=rabbit
      this.huntTime=0
      this.state='stalk'
    }
    this.huntTime+=dt
    if(rabbit!==this.prey || this.huntTime>16 || distanceSq(home,rabbit.position)>home.radius**2){
      this.prey=undefined
      this.cooldown=9
      this.pause('observe',2)
      return true
    }
    const q=rabbit.position
    const d=Math.hypot(q.x-p.x,q.z-p.z,q.y-p.y)
    const yaw=Math.atan2(q.x-p.x,q.z-p.z)
    const facing=Math.cos(yaw-this.motion.yaw)>.82
    if(this.state==='pounce'){
      if(this.remaining<=1e-6){
        this.motion.landPounce()
        const caught=d<=1.18 && facing && capture(rabbit)
        if(caught)this.meal=rabbit
        this.prey=undefined
        this.cooldown=caught?60:10
        this.pause(caught?'feed':'observe',caught?5:2)
      }
      return true
    }
    if(d<2 && facing){
      this.state='pounce'
      this.remaining=.3
      this.motion.respond(yaw,3)
    }else{
      if(d<6 || rabbit.rabbit?.state==='flee' || this.huntTime>6)this.state='chase'
      this.motion.respond(yaw,this.state==='chase'?7.4:.85)
    }
    return true
  }

  update(dt:number,hour:number,player:PlayerSnapshot,find:()=>Individual|undefined,capture:(rabbit:Individual)=>boolean){
    this.cooldown-=dt
    const m=this.motion,p=this.animal.position
    this.remaining-=dt
    this.check-=dt
    if(this.check<=0){
      this.sense(player)
      this.check=.12+.06*this.random()
    }
    this.awareness=Math.max(this.pressure,this.awareness-dt*.32)
    const resting=this.state==='rest'||this.state==='sleep'
    this.fatigue=clamp(this.fatigue+dt*(resting?-.05:this.state==='flee'?.06:.007))
    const dawn=hour>=5 && hour<8
    const dusk=hour>=17 && hour<20
    const active=dawn || dusk || hour<5 || hour>=20
    const bearing=Math.atan2(this.source.x-p.x,this.source.z-p.z)-m.yaw
    this.look=this.awareness>.08 || this.state==='hide' || this.state==='recover'
      ?Math.max(-1,Math.min(1,Math.atan2(Math.sin(bearing),Math.cos(bearing)))):0

    if(this.state==='feed' && (this.remaining<=0 || this.awareness>.14))this.meal=undefined
    if(this.awareness>.14 && this.prey){
      this.prey=undefined
      this.cooldown=6
    }
    const travelling=this.state==='patrol'||this.state==='stalk'||this.state==='returnHome'
    const escaping=this.state==='withdraw'||this.state==='flee'
    const arrived=this.remaining<=0 || (!this.crossing && (m.idle||m.recoveries!==this.lastRecovery))
    if(escaping&&!arrived && !(this.state==='withdraw'&&this.pressure>.68))return
    if(this.state==='hide' && this.blocked && this.remaining>0)return
    if(this.pressure>.68 || this.pressure>.37 && this.state!=='alert'){
      this.route(this.pressure>.68?'flee':'withdraw')
      return
    }
    if(escaping){
      this.pause('hide',1.8+this.random()*2)
      return
    }
    if(this.state==='hide'){
      if(this.remaining<=0 && this.awareness<.28)this.pause('recover',1.6+this.random())
      return
    }
    if(this.awareness>.14){
      if(this.state!=='alert')this.pause('alert',.8)
      if(this.remaining<=0 && this.pressure>.28)this.route('withdraw')
      return
    }
    if(this.state==='alert'){
      this.pause('recover',1.3)
      return
    }
    if(this.prey || (active && !resting && this.state!=='recover' && this.cooldown<=0 && this.fatigue<.88)){
      if(this.hunt(dt,find,capture))return
    }
    if(travelling){
      if(!arrived)return
      if(this.state==='returnHome' && distanceSq(p,this.shelter)<4){
        this.pause(active?'rest':'sleep',active?5+this.random()*5:14+this.random()*24)
      }else this.pause(this.state==='stalk'?'investigate':'observe',1.2+this.random()*2)
      return
    }
    if(this.remaining>0 && !(this.state==='sleep'&&active))return
    const tired=this.fatigue>(dusk?.96:dawn?.78:.88)
    if(!resting && (tired || (!active && this.random()<.84))){
      if(distanceSq(p,this.shelter)>3)this.route('returnHome')
      else this.pause(active?'rest':'sleep',active?7:15+this.random()*23)
    }else if(this.state!=='investigate' && this.random()<this.curiosity*(dusk?.85:1))this.route('stalk')
    else this.route('patrol')
  }
}
