import { MathUtils, type Object3D } from 'three'
import type { GroundPose } from './animation'
import type { RabbitState } from './rabbitBehavior'

const {sin,cos,PI}=Math
const {damp}=MathUtils

export class RabbitAnimator {
  private clock:number
  private lower=0
  private sit=0
  private tuck=0
  private groom=0
  private pelvis
  private chest
  private head
  private nose
  private tail
  private sides

  constructor(private root:Object3D,variation:number){
    this.clock=variation*17
    const bone=(name:string)=>root.getObjectByName(name)!
    this.pelvis=bone('Pelvis')
    this.chest=bone('Chest')
    this.head=bone('Head')
    this.nose=bone('Nose')
    this.tail=bone('Tail')
    this.sides=['L','R'].map(side=>({
      ear:bone(side+'Ear'),arm:bone(side+'Arm'),wrist:bone(side+'Wrist'),
      thigh:bone(side+'Thigh'),hock:bone(side+'Hock'),foot:bone(side+'Foot')
    }))
  }

  place(p:GroundPose,phase:number){
    const air=Math.max(0,Math.min(1,(phase-.12)/.78))
    const lift=4*air*(1-air)
    this.root.position.set(p.x,p.y+lift*(.046+.024*Math.min(6,p.speed)),p.z)
    this.root.rotation.set(-p.pitch,p.heading,p.roll,'YXZ')
    return air
  }

  update(p:GroundPose,phase:number,state:RabbitState,dt:number){
    const t=this.clock+=Math.min(.15,dt)
    const air=this.place(p,phase)
    const lift=4*air*(1-air)
    const reach=sin(air*PI*2)
    const crouch=sin(Math.min(1,Math.min(phase,1-phase)*5)*PI)**2
    const low=state==='freeze'||state==='hide'||state==='rest'
    const grazing=state==='forage' && !phase
    const sitting=state==='lookout'||state==='groom'
    const rate=phase>0?28:9
    this.lower=damp(this.lower,grazing?1:0,rate,dt)
    this.sit=damp(this.sit,sitting?1:0,rate,dt)
    this.tuck=damp(this.tuck,low?1:0,rate,dt)
    this.groom=damp(this.groom,state==='groom'?1:0,rate,dt)
    const nibble=this.lower*sin(17*t)
    const wash=this.groom*sin(11*t)
    const pitch=-.21*this.lower+.74*this.sit-.16*this.tuck
    this.pelvis.position.y=.1-.013*crouch-.017*this.tuck+.0018*sin(t*4)
    this.pelvis.rotation.x=-.22*reach
    this.chest.position.y=.02-.038*this.lower
    this.chest.rotation.x=-pitch+.05*nibble
    this.head.rotation.x=1.04*this.lower+.42*this.sit+.6*this.groom+.16*wash+.12*this.tuck
    const scan=state==='recover'||state==='lookout' ? .42 : low ? .025 : .14
    this.head.rotation.y=scan*sin(t*2.1)*(1-this.lower)*(1-lift)
    this.nose.position.y=-.01+.002*sin(32*t+sin(7*t))
    this.tail.rotation.x=.25*lift+.08*sin(6*t)
    const chest=this.chest.rotation.x
    const sink=.1-this.pelvis.position.y
    for(let i=0;i<this.sides.length;i++){
      const b=this.sides[i]
      const side=i?1:-1
      b.ear.rotation.x=-.79*this.tuck-.45*lift-.4*this.lower+.12*sin(t*3+i)
      b.ear.rotation.z=side*(.11+.19*this.sit+.22*this.tuck+.23*Math.max(0,sin(t*4+i*3))**8)
      b.ear.rotation.y=side*(.18+.25*sin(t*2.7+i))
      // Forepaws reach first, hind paws swing under the pelvis on landing.
      b.arm.rotation.x=-chest-.62*lift+.65*reach-.82*this.sit-.45*this.groom-.24*wash
      b.wrist.rotation.x=.38*lift+.55*this.groom
      b.thigh.rotation.x=.57*reach-.25*lift
      b.hock.rotation.x=-.98*reach+.32*lift
      b.foot.rotation.x=.45*reach+.38*lift
      // Fold the limbs beneath the body without lowering planted paws.
      const planted=1-this.sit
      const drop=sink+.038*this.lower
      b.arm.position.y=(drop*cos(chest)+.08*sin(chest))*planted
      b.arm.position.z=.08+(.08*(cos(chest)-1)-drop*sin(chest))*planted
      b.thigh.position.y=.02+sink
    }
  }
}
