import { MathUtils,type Object3D } from 'three'
import type { SquirrelMotion } from './squirrelMotion'

const {damp,smoothstep}=MathUtils
const {sin,PI}=Math

export class SquirrelAnimator {
  private bones:Record<string,Object3D>={}
  private clock:number
  private previous?:number
  private sit=0
  private sniff=0
  private groom=0
  private rest=0
  private cling=0
  private moving=0
  phase:number

  constructor(private root:Object3D,variation:number){
    this.clock=variation*7
    this.phase=variation
    for(const name of ['Hip','Chest','Head','Jaw','Tail','Plume','Curl','LEye','REye',
      'LEar','REar','LArm','RArm','LWrist','RWrist','LThigh','RThigh','LShin','RShin','LFoot','RFoot']){
      const bone=root.getObjectByName(name)
      if(!bone)throw Error('Missing squirrel bone '+name)
      this.bones[name]=bone
    }
  }

  place(m:SquirrelMotion){
    const p=m.pose
    this.root.position.set(p.x,p.y,p.z)
    this.root.quaternion.copy(m.rotation)
  }

  update(m:SquirrelMotion,elapsed:number){
    const dt=Math.min(.12,elapsed),t=this.clock+=dt
    const p=m.pose,state=m.state,j=this.bones
    const travel=Math.max(0,p.distance-(this.previous??p.distance))
    this.previous=p.distance
    const climbing=state==='climb'||state==='descend'||state==='mount'||state==='land'
    const sitting=state==='perch'||state==='alert'||state==='groom'||state==='pause'
    const sleeping=m.sleeping||state==='rest'
    this.rest=damp(this.rest,sleeping?1:0,6,dt)
    this.sit=damp(this.sit,sitting&&!sleeping?1:0,8,dt)
    this.sniff=damp(this.sniff,state==='forage'?1:0,7,dt)
    this.groom=damp(this.groom,state==='groom'?1:0,9,dt)
    this.cling=damp(this.cling,climbing?1:0,10,dt)
    this.moving=damp(this.moving,smoothstep(p.speed,.04,.52),15,dt)
    const {sit,sniff,groom,rest,cling,moving}=this
    const bound=smoothstep(p.speed,.9,1.85)*(1-cling)
    const stride=(.27+.18*bound+.07*cling)*this.root.scale.x
    this.phase=(this.phase+travel/stride)%1
    const a=2*PI*this.phase,wave=sin(a),breath=sin(t*4),wash=sin(t*12)*groom
    this.place(m)
    j.Hip.position.y=.07-.018*sit-.018*rest+.004*wave*moving
    j.Hip.rotation.x=-.28*sit+.08*wave*moving
    j.Chest.rotation.set(-.66*sit+.32*sniff+.2*rest-.19*wave*moving,.04*sin(t*2),0)
    j.Chest.scale.x=1+.027*breath
    j.Head.rotation.set(.62*sit+.34*sniff+.17*rest+.23*groom+.09*wash-.15*cling+.04*breath,
      (.34*sit+.12)*sin(1.84*t)+.14*sniff*sin(t*6)+.48*rest,.11*sin(2.6*t)*sit)
    j.Jaw.rotation.x=.07*(sniff+groom)*(1+sin(t*20))
    // Carry the plume above the back while seated, stream it behind on bark.
    j.Tail.rotation.set(.18*sit-.37*cling-.23*bound+.1*sin(t*2.6),.19*sin(t*2.3)+.7*rest,0)
    j.Plume.rotation.x=-.92*cling-.58*bound+.14*sin(t*3.7-.7)
    j.Curl.rotation.set(-.59*cling+.19*sin(t*3.4-1),.23*sin(t*2-1),0)
    for(const s of [-1,1]){
      const side=s<0?'L':'R'
      const flick=Math.max(0,sin(t*(2.7+.41*s)))**24
      j[side+'Ear'].rotation.set(-.28*flick-.48*rest,.24*s*flick,-s*.08*breath)
      j[side+'Eye'].scale.y=1-.95*Math.max(rest,Math.max(0,sin(t*1.64))**320)
      const cycle=a+(s>0?PI*(1-.87*bound):0)
      const reach=sin(cycle)*moving
      const arm=j[side+'Arm'],wrist=j[side+'Wrist']
      arm.rotation.set(-reach*.76-sit*.94-.42*groom-.38*wash,.08*s,s*(-.32*sit+.19*cling))
      // Compensate for the lowering chest during sniffing, then fold both paws
      // towards the muzzle for grooming. Keep the toes on the bark.
      arm.position.y=.013*sniff+.009*rest
      wrist.rotation.x=.76*reach-.65*sit+.35*wash-.32*sniff
      const rear=sin(cycle+PI)*moving
      j[side+'Thigh'].position.y=.018*(sit+rest)
      j[side+'Thigh'].rotation.x=-.56*rear+.28*sit-.08*wave*moving
      j[side+'Shin'].rotation.x=.15*rear
      j[side+'Foot'].rotation.x=.41*rear-.15*cling
    }
  }
}
