import { MathUtils, type Object3D } from 'three'
import { Leg,type GroundPose,type Height } from './animation'
import type { FoxState } from './foxBehavior'

const {sin,cos,PI}=Math
const {clamp,damp,smoothstep}=MathUtils

export class FoxAnimator {
  readonly legs:Leg[]
  private joints:Record<string,Object3D>={}
  private time:number
  private distance?:number
  private heading=0
  private turn=0
  private trot=0
  private run=0
  private crouch=0
  private sleep=0
  private rest=0
  private alert=0
  private sniff=0
  private look=0
  phase:number

  constructor(private root:Object3D,variation:number){
    this.phase=variation
    this.time=variation*13
    for(const name of ['Pelvis','Spine','Chest','Neck','Head','Jaw','LEye','REye','LEar','REar','Brush','Middle','Tip']){
      const bone=root.getObjectByName(name)
      if(!bone)throw Error('Missing fox joint '+name)
      this.joints[name]=bone
    }
    this.legs=['LF','RF','LH','RH'].map(id=>new Leg(root,id,.54,.02))
  }

  place(p:GroundPose,pounce:number){
    const lift=4*pounce*(1-pounce)
    this.root.position.set(p.x,p.y+.24*lift,p.z)
    this.root.rotation.y=p.heading
  }

  update(p:GroundPose,height:Height,delta:number,state:FoxState,look=0,pounce=0){
    const dt=clamp(delta,0,.12),t=this.time+=dt
    const yaw=this.distance===undefined?0:p.heading-this.heading
    const travel=Math.max(0,p.distance-(this.distance??p.distance))
    this.distance=p.distance
    this.heading=p.heading
    this.turn=damp(this.turn,clamp(yaw/Math.max(.001,dt),-2,2),10,dt)
    this.trot=damp(this.trot,smoothstep(p.speed,1.12,1.8),10,dt)
    this.run=damp(this.run,smoothstep(p.speed,2.3,4.2),9,dt)
    this.crouch=damp(this.crouch,state==='stalk'?1:0,5,dt)
    this.sniff=damp(this.sniff,state==='feed'?.82+.18*sin(6*t):state==='investigate'?1:0,5,dt)
    this.sleep=damp(this.sleep,state==='sleep'?1:0,3,dt)
    this.rest=damp(this.rest,state==='sleep'||state==='rest'?1:0,5,dt)
    this.alert=damp(this.alert,state==='alert'||state==='observe'||state==='hide'?1:0,6,dt)
    this.look=damp(this.look,look,6,dt)
    const {trot,run,rest,sleep,crouch,sniff,turn,alert}=this
    const stride=(.43+.23*trot+.72*run-.12*crouch)*this.root.scale.x
    this.phase=(this.phase+(travel+.17*Math.abs(yaw))/stride)%1
    const cycle=2*PI*this.phase,moving=smoothstep(p.speed,.03,.5)
    const breath=sin(2.8*t),flex=run*sin(cycle)
    const j=this.joints
    const lift=4*pounce*(1-pounce)
    this.place(p,pounce)
    j.Pelvis.position.y=.31-.205*rest-.065*crouch-.072*sniff+
      moving*(.019*flex-.009*cos(2*cycle))-.16*Math.sin(p.pitch)
    j.Pelvis.rotation.set(-p.pitch+.1*flex,-.04*turn,p.roll-.04*turn,'YXZ')
    j.Spine.rotation.set(-.17*flex+.32*lift*(2*pounce-1)+.12*crouch+.26*sniff-.28*(rest-sleep),.05*turn+.26*sleep,0)
    j.Chest.scale.x=1+.023*breath
    j.Neck.rotation.set(.02*breath+.37*crouch+.94*sniff-.22*alert+.52*sleep+.15*run,
      .42*this.look+.11*turn+1.32*sleep,0,'YXZ')
    j.Head.rotation.set(-.13*crouch-.24*sniff+.055*sin(t*9)*sniff+.04*sin(t*2)+.1*alert,
      .46*this.look+.17*sin(t*1.4)*(1-crouch)+.58*sleep,.05*sin(t))
    j.Jaw.rotation.x=.07*run+.02*sniff+(state==='feed'?.09*(1+sin(t*12)):0)
    for(const s of [-1,1]){
      j[s<0?'LEye':'REye'].scale.y=1-.94*Math.max(sleep,Math.max(0,sin(t*1.53))**400)
      const flick=Math.max(0,sin(t*(2.7+s*.39)))**22
      j[s<0?'LEar':'REar'].rotation.set(-.46*run-.35*flick-.4*sleep,s*(.17*sin(t+s)+.32*flick),s*.12*alert)
    }
    j.Brush.rotation.set(.16+.35*run+.14*crouch+.26*rest,.19*sin(t*1.6)-.25*turn-1.26*rest,0,'YXZ')
    j.Middle.rotation.set(.08*sin(cycle)*moving+.19*rest,.16*sin(t*1.6-.6)-.85*rest,0,'YXZ')
    j.Tip.rotation.set(.1+.1*sin(t*2),.17*sin(t*1.6-1.2)-.7*rest,0,'YXZ')
    this.root.updateMatrixWorld(true)
    // Carry the paws through the jump instead of stretching them to terrain.
    const pawHeight:Height=lift ? (x,z)=>height(x,z)+.27*lift : height
    for(const leg of this.legs)leg.solve(p,pawHeight,this.phase,dt,stride,trot,run,turn,rest,.65*lift)
  }
}
