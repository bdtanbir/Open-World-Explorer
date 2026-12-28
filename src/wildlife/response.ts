import type { GroundMotion, GroundWorld } from './movement'
import type { DeerRoutine } from './routine'
import type { Location } from './spatial'
import type { Environment, Point } from './types'

type Reaction='calm'|'alert'|'retreat'|'flee'|'recover'

export class DeerResponse {
  state:Reaction='calm'
  fear=0
  look=0
  private still=0
  private rising=false
  private age=0
  private nextCheck=0
  private danger=0
  private signal=0
  private readonly source={x:0,z:0}
  private readonly bias:number

  constructor(private position:Point,private motion:GroundMotion,private routine:DeerRoutine,
              private world:GroundWorld,private warn:(source:Location,strong:boolean)=>void,
              variation:number){
    this.bias=(variation-.5)*.45
    this.nextCheck=variation*.15
  }

  // A companion passes on the last known location, never live player data.
  hear(source:Location,strong:boolean){
    if(this.danger>.4) return
    Object.assign(this.source,source)
    this.signal=Math.max(this.signal,strong ? 1 : .38)
  }

  private sense(player:Environment['player'],hour:number){
    const p=this.position, q=player.position
    const dx=q.x-p.x,dz=q.z-p.z
    const d=Math.hypot(dx,dz,q.y-p.y-.8)
    if(d>19) return 0
    const moving=Math.min(1,player.speed/6)
    const closing=Math.max(0,-(dx*player.velocity.x+dz*player.velocity.z)/Math.max(1,d*6))
    const asleep=this.routine.state==='sleep'
    const facing=dx*Math.sin(this.motion.yaw)+dz*Math.cos(this.motion.yaw)
    const range=(hour<5 || hour>=20 ? 10 : 15)+4*moving
    const eye=this.routine.state==='rest' ? .55 : this.routine.state==='graze' ? .35 : .97
    const seen=!asleep && d<range && (facing>-.82*d || d<5) &&
      (this.world.visible?.(p,q,eye)??true)
    const heard=moving>.08 && d<3+12*moving
    if(!seen && !heard && d>1.8) return 0
    Object.assign(this.source,{x:q.x,z:q.z})
    // A quiet observer at a distance gradually becomes familiar.
    const pressure=1-d/16+.17*moving+.28*closing
    const familiarity=d>9 ? Math.min(1,Math.max(0,(this.still-6)/6)) : 0
    return Math.max(.01,1-familiarity)*Math.min(1,Math.max(.22,pressure)*(seen || d<3 ? 1 : .78))
  }

  private change(state:Reaction){
    this.state=state
    this.age=0
  }

  update(dt:number,hour:number,player:Environment['player'],observe?:()=>{position:Point}|undefined){
    this.age+=dt
    this.still=player.speed>.2 || !this.danger ? 0 : this.still+dt
    this.nextCheck-=dt
    if(this.nextCheck<=0){
      this.nextCheck=.15
      const last=this.danger
      this.danger=this.sense(player,hour)
      // Only direct observations generate alarms, so they cannot echo.
      if((this.danger>=.35 && last<.35) || (this.danger>=.75 && last<.75))
        this.warn(this.source,this.danger>=.75)
      // Watch local movement without broadcasting a predator alarm to the herd.
      if(!this.danger && this.signal<.16 && this.routine.state!=='sleep'){
        const source=observe?.()
        if(source){
          Object.assign(this.source,source.position)
          this.signal=.28
        }
      }
    }
    const target=Math.max(this.danger,this.signal)
    this.signal=Math.max(0,this.signal-(this.signal>.7 ? .13 : .22)*dt)
    this.fear+=Math.max(-.105*dt,Math.min(dt*(.35+target),target-this.fear))
    const m=this.motion
    if(this.state==='calm'){
      if(this.fear<.16) return
      this.rising=this.routine.state==='sleep' || this.routine.state==='rest'
      this.change('alert')
      this.routine.resume()
    }
    if(this.state==='recover' && target>=.32) this.change('alert')
    if(this.state==='alert' && this.age>(this.rising ? 1.1 : Math.max(.55,.65+this.bias)) && this.fear>.43) this.change('retreat')
    if(this.state==='retreat' && this.age>.65 && this.fear>.71) this.change('flee')
    if(this.state==='flee' && this.fear<.55) this.change('retreat')
    if(this.state==='retreat' && this.fear<.33) this.change('alert')
    if(this.state==='alert' && this.fear<.12 && this.age>1) this.change('recover')
    if(this.state==='recover' && this.age>2.5 && m.idle){
      this.change('calm')
      m.resume()
      this.routine.resume()
      return
    }
    const away=Math.atan2(this.position.x-this.source.x,this.position.z-this.source.z)
    const speed=this.state==='flee' ? 5.2 : this.state==='retreat' ? 1.95 : 0
    const offset=away+Math.PI-m.yaw
    const turn=Math.atan2(Math.sin(offset),Math.cos(offset))
    this.look=this.state==='alert' ? Math.max(-.85,Math.min(.85,turn)) : 0
    // Watch over the shoulder before committing the body to a turn.
    const standUp=this.rising && this.age<.7
    const watch=this.state==='alert' && !standUp ? m.yaw+turn-this.look : m.yaw
    m.respond(speed ? away+this.bias : watch,speed)
  }
}
