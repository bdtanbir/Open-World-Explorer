import { AnimationMixer, Quaternion, MathUtils, SkinnedMesh, Vector3, type AnimationClip, type Object3D } from 'three'
import { Gesture } from './gesture'
import { Expression } from './face'
import { Foley, type Surface } from './foley'

const {lerp,clamp,smoothstep,damp}=MathUtils
const {PI,sin,cos,abs,min,max,hypot}=Math
export interface Motion {
  speed:number
  grounded:boolean
  swimming:number
  facing:number
  position:Vector3
  velocity:Vector3
  ground?:(x:number,z:number,y:number)=>{height:number,slope:number,surface:Surface}
}

class Foot {
  lock=new Vector3()
  planted=false
  ahead=0
  lateral=0
  pitch=0
  lift=0
  height=0
  constructor(readonly side:string,readonly sign:number){}
}

export class Locomotion {
  readonly gesture=new Gesture()
  readonly audio=new Foley()
  readonly face:Expression
  private bones: Record<string,Object3D>={}
  private mixer
  private actions
  private feet=[new Foot('L',1),new Foot('R',-1)]
  private last=new Vector3()
  private elapsed=0
  private phase=.24
  private idle=0
  private paddle=0
  private movement=0
  private running=0
  private air=0
  private airtime=0
  private fallSpeed=0
  private landed=1
  private ready=false
  private lifting=false
  private pelvis=0
  private previousTurn=0
  private baseChest=new Quaternion()
  private baseSpine=new Quaternion()
  heading=0
  state='Idle'

  constructor(model:Object3D, clips:AnimationClip[]){
    const meshes:SkinnedMesh[]=[]
    model.traverse(node=>{
      this.bones[node.name]=node
      if(node instanceof SkinnedMesh)meshes.push(node)
    })
    this.face=new Expression(this.bones,meshes)
    this.mixer=new AnimationMixer(model)
    this.actions=clips.map(clip=>this.mixer.clipAction(clip).play())
  }

  applyGesture(model:Object3D){this.gesture.pose(this.bones,model)}

  update(m:Motion, dt:number){
    dt=min(dt,.08)
    const {position:p,swimming:swim,grounded,velocity}=m
    const time=this.elapsed+=dt
    const distance=this.ready?min(.45,hypot(p.x-this.last.x,p.z-this.last.z)):0
    this.last.copy(p)
    const diff=m.facing-this.heading
    const angle=Math.atan2(sin(diff),cos(diff))
    this.heading+=angle*(1-Math.exp(-21*dt))
    this.previousTurn=damp(this.previousTurn,clamp(angle,-1,1),12,dt)
    const turn=this.previousTurn
    const yaw=this.heading+PI
    const sx=sin(yaw),cz=cos(yaw)
    const speed=m.speed
    const moving=this.movement=damp(this.movement,smoothstep(speed,.08,1.75),speed>.4?21:15,dt)
    const run=this.running=damp(this.running,smoothstep(speed,3.2,5.65),12,dt)
    const surface=()=>m.ground?.(p.x,p.z,p.y)?.surface??'stone'
    if(!grounded){
      this.airtime+=dt
      this.fallSpeed=max(this.fallSpeed,-velocity.y)
      if(velocity.y>3 && !this.lifting && swim<.45){
        this.audio.play('takeoff',surface(),1)
        this.lifting=true
      }
    }else{
      if(this.ready && (this.airtime>.095 || this.lifting) && swim<.45){
        this.landed=0
        this.audio.play('impact',surface(),clamp(this.fallSpeed/7,.45,1.16))
      }
      this.ready=true
      this.lifting=false
      this.airtime=this.fallSpeed=0
    }
    this.air=damp(this.air,!grounded&&(this.lifting||this.airtime>.065)?1:0,grounded?34:22,dt)
    this.landed+=dt
    const land=sin(PI*min(1,this.landed/.29))*(1-.5*moving)
    const fall=smoothstep(-velocity.y,-2,2)
    const ground=(1-this.air)*(1-land)*(1-swim)
    const weights:Record<string,number>={
      Idle:ground*(1-moving),Walk:ground*moving*(1-run),Run:ground*moving*run,
      Rise:this.air*(1-fall)*(1-swim),Fall:this.air*fall*(1-swim),
      Land:land*(1-this.air)*(1-swim),Swim:swim,
    }
    const stride=lerp(1.81,3.12,run)
    if(moving<.015)this.phase=.24
    if(grounded)this.phase=(this.phase+distance/stride)%1
    this.idle=(this.idle+dt*.255)%1
    this.paddle=(this.paddle+dt*(.43+.17*speed))%1
    let strongest=0
    for(const action of this.actions){
      const name=action.getClip().name
      if(weights[name]>strongest){strongest=weights[name];this.state=name}
      action.time=name==='Idle'?this.idle:name==='Swim'?this.paddle:this.phase
      action.setEffectiveWeight(weights[name])
    }
    // Restore the clip pose before adding procedural lean, even on held frames.
    this.bones.Chest.quaternion.copy(this.baseChest)
    this.bones.Spine.quaternion.copy(this.baseSpine)
    this.mixer.update(0)
    this.baseChest.copy(this.bones.Chest.quaternion)
    this.baseSpine.copy(this.bones.Spine.quaternion)
    this.face.update(dt,speed,turn,this.air,swim)
    const cycle=2*PI*this.phase
    const b=this.bones
    b.Chest.rotation.y+=turn*.27
    b.Spine.rotation.z=-turn*.12
    b.Pack.position.y=.12+.009*moving*sin(2*cycle-.8)+.012*land
    b.Scarf.rotation.x=.038*sin(time*2.6)+moving*(.22+.1*sin(2*cycle))
    for(const {side,sign} of this.feet){
      b['Clavicle'+side].rotation.z=sign*(.022*sin(this.idle*2*PI)+.065*this.air)
      b['Hand'+side].rotation.set(.12*moving*cos(cycle)*sign,0,0)
      for(let i=0;i<5;i++){
        b['Digit'+i+side].rotation.z=-sign*(.065+.17*run)
        b['Tip'+i+side].rotation.z=-sign*(.12+.24*run)
      }
    }

    // Distance drives the stride. Retain world anchors during support, then
    // recover each foot in an arc under the knee for the next heel strike.
    const support=lerp(.47,.253,run)
    const reach=stride*support*.5*moving
    const travel=moving*(1-this.air)*(1-swim)
    let drop=.018+.022*travel+.075*land+.013*travel*cos(2*cycle)
    for(const foot of this.feet){
      const phase=(this.phase+(foot.sign<0?.5:0))%1
      const stance=phase<support && grounded && speed>.16 && swim<.5
      const swing=clamp((phase-support)/(1-support),0,1)
      const arc=sin(PI*swing)
      const ahead=phase<support ? reach-phase*stride*moving :
        reach*(2*smoothstep(swing,0,1)-1)-.083*sin(2*PI*swing)*moving
      const lateral=.09*foot.sign
      const x=p.x+cz*lateral+sx*ahead, z=p.z-sx*lateral+cz*ahead
      const contact=stance&&!foot.planted && phase<.18
      if(!stance || !foot.planted || abs(angle)>.38)foot.lock.set(x,0,z)
      foot.planted=stance
      const dx=foot.lock.x-p.x,dz=foot.lock.z-p.z
      const target=clamp(dx*sx+dz*cz,-.445,.445)
      foot.ahead=stance && abs(angle)<.38 ? target : damp(foot.ahead,target, speed<.3 ? 18 : 85,dt)
      foot.lateral=clamp(dx*cz-dz*sx-lateral,-.061,.061)
      const hit=m.ground?.(foot.lock.x,foot.lock.z,p.y)
      if(contact && this.landed>.17 && this.air<.12 && speed>.45){
        this.audio.play('step',hit?.surface??'stone',.77+.43*run)
      }
      const offset=hit?clamp(hit.height+.9-p.y,-.24,.24):0
      foot.height=damp(foot.height,grounded?offset:0,35,dt)
      foot.lift=foot.height+arc*travel*(.094+.205*run)*(1+.49*cos(PI*swing))
      const ankle=grounded&&hit?m.ground?.(foot.lock.x+sx*.14,foot.lock.z+cz*.14,p.y):null
      const tilt=ankle&&hit?clamp(Math.atan2(hit.height-ankle.height,.14),-.66,.66):0
      foot.pitch=damp(foot.pitch,tilt+arc*travel*(.42+.67*run)*(1-swing),28,dt)
      const required=.8-foot.lift-Math.sqrt(.798**2-foot.ahead**2)
      drop=max(drop,min(.205,required)*(1-this.air)*(1-swim))
    }
    drop+=(this.gesture.pickup?.low ? .325 : .235)*this.gesture.crouch
    this.pelvis=damp(this.pelvis,drop,drop>this.pelvis?58:24,dt)
    b.Hips.position.y=.9-this.pelvis
    b.Hips.position.x=.012*sin(cycle)*travel+.008*sin(time*1.66)*(1-moving)
    for(const foot of this.feet){
      const {side,sign}=foot
      const down=.8-this.pelvis-foot.lift
      const bend=Math.acos(clamp(hypot(down,foot.ahead)/.8,.37,1))
      const kick=sin(this.paddle*4*PI)*sign
      const thigh=-Math.atan2(foot.ahead,down)-bend
      const airborne=sign>0?-.94+.59*fall:-.22+.34*fall
      b['Thigh'+side].rotation.set(lerp(lerp(thigh,airborne,this.air),kick*.32-.18,swim),0,
        foot.lateral*1.25+sign*(.024*this.air+.12*swim))
      b['Shin'+side].rotation.x=lerp(lerp(2*bend,sign>0?.93:.99-.36*fall,this.air),.47-.33*kick,swim)
      b['Foot'+side].rotation.x=lerp(lerp(foot.pitch-thigh-2*bend,.32,this.air),.62,swim)
      b['Toe'+side].rotation.x=-.19*max(0,foot.pitch)*travel
    }
  }
}
