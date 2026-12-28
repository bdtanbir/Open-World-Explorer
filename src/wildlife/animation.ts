import { Bone, MathUtils, Object3D, Quaternion, Vector3 } from 'three'
import type { GroundMotion } from './movement'

export type GroundPose = GroundMotion['pose']
export type Height = (x:number,z:number)=>number
export type Posture = 'stand'|'alert'|'graze'|'drink'|'rest'|'sleep'
const {sin,cos,PI,hypot}=Math
const {clamp,damp,lerp,smoothstep}=MathUtils
const tau=PI*2

function joint(root:Object3D,name:string) {
  const bone=root.getObjectByName(name)
  if (!(bone instanceof Bone)) throw Error('Missing joint '+name)
  return bone
}

// Three segments, solved from the planted hoof upwards. The cannon follows
// the swing and the two upper segments bend in the anatomical plane.
export class Leg {
  private upper:Bone
  private lower:Bone
  private cannon:Bone
  readonly hoof:Bone
  private a:Vector3
  private b:Vector3
  private c:Vector3
  private hip=new Vector3()
  private knee=new Vector3()
  private wrist=new Vector3()
  private ankle=new Vector3()
  private offset=new Vector3()
  private bend=new Vector3()
  private rotation=new Quaternion()
  private sole=new Quaternion()
  private parentRotation=new Quaternion()
  private planted=new Vector3()
  private start=new Vector3()
  private landing=new Vector3()
  private initialized=false
  private swinging=false
  private progress=0
  private previousCycle=0
  readonly rest:Vector3
  readonly front:boolean
  readonly side:number
  readonly contact=new Vector3()
  landed=false
  lift=0

  constructor(private root:Object3D,id:string,private scale=1,private ankleHeight=.055){
    this.upper=joint(root,id+'Upper')
    this.lower=joint(root,id+'Lower')
    this.cannon=joint(root,id+'Cannon')
    this.hoof=joint(root,id+'Foot')
    this.a=this.lower.position.clone()
    this.b=this.cannon.position.clone()
    this.c=this.hoof.position.clone()
    this.rest=root.worldToLocal(this.hoof.getWorldPosition(new Vector3()))
    this.front=id[1]==='F'
    this.side=id[0]==='L'?-1:1
  }

  private aim(bone:Bone,child:Bone,axis:Vector3,from:Vector3,to:Vector3) {
    this.offset.subVectors(to,from)
    const length=this.offset.length()
    this.rotation.setFromUnitVectors(this.bend.copy(axis).normalize(),this.offset.normalize())
    bone.quaternion.copy(this.parentRotation).invert().multiply(this.rotation)
    child.position.copy(axis).setLength(length)
    this.parentRotation.copy(this.rotation)
  }

  solve(p:GroundPose,height:Height,phase:number,dt:number,stride:number,trot:number,run:number,
        turn:number,rest:number,lower:number) {
    const size=this.root.scale.x
    const spread=this.rest.x+this.side*lower*.052
    const fore=this.rest.z+(this.front?1:-1)*lower*.09
    const x=p.x+(spread*cos(p.heading)+fore*sin(p.heading))*size
    const z=p.z+(fore*cos(p.heading)-spread*sin(p.heading))*size
    const shift=this.front ? .25*(1-trot)+.5*trot : 0
    const cycle=(phase+shift+(this.side>0?.5*(1-run)+.09*run:0))%1
    const swing=.41+.105*trot+.15*run
    const deviation=hypot(this.planted.x-x,this.planted.z-z)
    const travelling=p.speed>.06 || Math.abs(turn)>.12
    // A hoof keeps its world anchor throughout stance. Start swing on the
    // phase wrap, with a reach guard for changes of speed or tight turns.
    if (!this.initialized || deviation>.75*this.scale) {
      this.planted.set(x,0,z)
      this.initialized=true
      this.swinging=false
    } else if (!this.swinging && ((travelling && cycle<this.previousCycle-.5) ||
        deviation>this.scale*(travelling?.28:.055))) {
      this.swinging=true
      this.start.copy(this.planted)
      this.progress=0
    }
    this.previousCycle=cycle
    this.landed=false
    this.lift=0
    if (this.swinging) {
      const duration=clamp(swing*stride/Math.max(.8,p.speed+Math.abs(turn)*.26),.115,.38)
      this.progress=Math.min(1,this.progress+dt/duration)
      const t=this.progress
      const lead=Math.min(.235*this.scale,stride*(1-swing)*.5)*smoothstep(p.speed,.02,.6)
      const yaw=p.heading+turn*.12
      const advance=lead+p.speed*duration*(1-t)
      this.landing.set(x+sin(yaw)*advance+turn*.12*fore*cos(yaw),0,
        z+cos(yaw)*advance-turn*.12*fore*sin(yaw))
      this.planted.lerpVectors(this.start,this.landing,smoothstep(t,0,1))
      this.lift=sin(t*PI)*this.scale*(.06+.033*trot+.085*run)
      if(t>=1){
        this.landed=true
        this.swinging=false
      }
    }
    this.contact.copy(this.planted)
    this.contact.y=height(this.contact.x,this.contact.z)+this.lift*size
    const {hip,knee,wrist,ankle}=this
    this.root.worldToLocal(this.upper.getWorldPosition(hip))
    this.root.worldToLocal(ankle.copy(this.contact))
    // Align the whole sole, including cross-slope roll. Place the ankle
    // above its actual rotated contact point rather than vertically above it.
    const sx=.03*sin(p.heading),sz=.03*cos(p.heading)
    const {x:cx,z:cz}=this.contact
    const forward=(height(cx+sx,cz+sz)-height(cx-sx,cz-sz))/.06
    const across=(height(cx+sz,cz-sx)-height(cx-sz,cz+sx))/.06
    this.sole.setFromUnitVectors(this.offset.set(0,1,0),this.bend.set(-across,1,-forward).normalize())
    this.sole.multiply(this.rotation.setFromAxisAngle(this.offset.set(1,0,0),this.lift*2))
    ankle.add(this.offset.set(0,this.ankleHeight,0).applyQuaternion(this.sole))
    // Fold the lower legs under the belly during a controlled rest pose.
    ankle.z=lerp(ankle.z,this.scale*(this.front?.06:-.11),rest)
    const trail=clamp((ankle.z-this.rest.z)*.62,-.12*this.scale,.12*this.scale)
    const dz=lerp(this.c.z+trail,this.scale*(this.front?-.17:.17),rest)
    wrist.set(ankle.x,ankle.y+Math.sqrt(Math.max(.001,this.c.lengthSq()-dz*dz)),ankle.z-dz)
    const d=hip.distanceTo(wrist)
    const along=clamp((d*d+this.a.lengthSq()-this.b.lengthSq())/(2*d),0,d)
    const arc=Math.sqrt(Math.max(.00035,this.a.lengthSq()-along*along))
    this.offset.subVectors(wrist,hip).normalize()
    this.bend.set(0,this.offset.z,-this.offset.y).normalize().multiplyScalar(this.front?-1:1)
    knee.copy(hip).addScaledVector(this.offset,along).addScaledVector(this.bend,arc)
    this.upper.parent!.getWorldQuaternion(this.parentRotation)
    this.root.getWorldQuaternion(this.rotation)
    this.parentRotation.premultiply(this.rotation.invert())
    this.aim(this.upper,this.lower,this.a,hip,knee)
    this.aim(this.lower,this.cannon,this.b,knee,wrist)
    this.aim(this.cannon,this.hoof,this.c,wrist,ankle)
    this.hoof.quaternion.copy(this.parentRotation).invert().multiply(this.sole)
  }
}

export class DeerAnimator {
  private spine:Bone
  private chest:Bone
  private neck:Bone
  private head:Bone
  private jaw:Bone
  private ears:Bone[]
  readonly legs:Leg[]
  private previousDistance?:number
  private previousHeading=0
  private clock:number
  private turn=0
  private trot=0
  private run=0
  private sleep=0
  private rest=0
  private lower=0
  private alert=0
  private look=0
  private drinking=0
  phase:number

  constructor(readonly root:Object3D,variation:number) {
    this.clock=variation*17
    this.phase=variation
    this.spine=joint(root,'Spine')
    this.chest=joint(root,'Chest')
    this.neck=joint(root,'Neck')
    this.head=joint(root,'Poll')
    this.jaw=joint(root,'Jaw')
    this.ears=['LEar','REar'].map(name=>joint(root,name))
    this.legs=['LF','RF','LH','RH'].map(id=>new Leg(root,id))
  }

  update(p:GroundPose,height:Height,delta:number,posture:Posture='stand',look=0) {
    const dt=clamp(delta,0,.1)
    const travel=Math.max(0,p.distance-(this.previousDistance??p.distance))
    const yaw=this.previousDistance===undefined ? 0 : p.heading-this.previousHeading
    this.previousDistance=p.distance
    this.previousHeading=p.heading
    this.clock+=dt
    const t=this.clock
    this.turn=damp(this.turn,clamp(yaw/Math.max(dt,.001),-2,2),9,dt)
    this.trot=damp(this.trot,smoothstep(p.speed,1.1,1.65),7,dt)
    this.run=damp(this.run,smoothstep(p.speed,2.1,3.4),6,dt)
    this.sleep=damp(this.sleep,posture==='sleep'?1:0,2,dt)
    this.rest=damp(this.rest,posture==='rest'||posture==='sleep'?1:0,3,dt)
    this.lower=damp(this.lower,posture==='graze'||posture==='drink'?1:0,3.2,dt)
    this.drinking=damp(this.drinking,posture==='drink'?1:0,4,dt)
    this.look=damp(this.look,look,5,dt)
    this.alert=damp(this.alert,posture==='alert'?1:0,5,dt)
    const stride=(.82+.28*this.trot+.57*this.run)*this.root.scale.x
    this.phase=(this.phase+(travel+Math.abs(yaw)*.26)/stride)%1
    const gait=tau*this.phase, moving=smoothstep(p.speed,.03,.75)
    const bounce=-cos(gait*2)*(.009+.013*this.trot)+this.run*.045*sin(gait)
    const breath=sin(t*2.38+.28*sin(t*.84))
    this.root.position.set(p.x,p.y,p.z)
    this.root.rotation.y=p.heading
    // Shift weight onto bent forelegs and reach over the bank.
    this.spine.position.z=.145*this.drinking
    this.spine.position.y=.62+moving*bounce-.397*this.rest-.12*this.lower-(.102+clamp(p.y,0,.2)/this.root.scale.x)*this.drinking
    this.spine.rotation.set(-clamp(p.pitch,-.36,.36)*(1-this.drinking)+.045*this.run*sin(gait)+.19*this.lower,
      .025*sin(gait)*moving,clamp(p.roll,-.28,.28)-this.turn*.032,'YXZ')
    this.chest.scale.x=1+.018*breath
    this.chest.rotation.x=.009*breath
    this.neck.rotation.set(.038*sin(gait*2)*moving+.025*breath+1.93*this.lower-.32*this.drinking+.63*this.sleep+.36*this.run-.18*this.alert,
      1.48*this.sleep+.63*this.look+.14*this.turn+.084*sin(t*.91),0,'YXZ')
    this.head.rotation.set(-.02*breath+.048*sin(t*1.27)-1.11*this.lower+.38*this.sleep-.24*this.run+.1*this.alert+.075*this.drinking,
      .37*this.look+(1-.85*this.alert)*(.165*sin(.74*t)+.068*sin(1.43*t))+this.turn*.1,.045*sin(.91*t))
    this.jaw.rotation.x=.055*this.lower*(1+lerp(sin(t*6+.6*sin(t*1.7)),sin(t*4),this.drinking))
    for(let i=0;i<2;i++){
      const flick=Math.max(0,sin(t*(i?2.6:2.1)+i*2))**24
      this.ears[i].rotation.set(.1*sin(t*1.8+i)-flick*.36,(i?1:-1)*(.18*sin(t+i)+.45*flick),
        (i?1:-1)*(.1*this.alert-.16*flick))
    }
    this.root.updateMatrixWorld(true)
    for(const leg of this.legs) leg.solve(p,height,this.phase,dt,stride,this.trot,this.run,this.turn,this.rest,this.lower)
  }
}
