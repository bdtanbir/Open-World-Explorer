import { Bone,Euler,Group,MathUtils,Quaternion,type Object3D } from 'three'
import { FlightAnimator,FlightVisual } from './flightAnimation'
import { WildlifeAsset,disposeRig } from './rendering'
import type { Population } from './population'
import type { RobinBehavior } from './robinBehavior'
import type { Point } from './types'

const {damp}=MathUtils
const {sin,PI}=Math
const limits={lift:1.09,fold:1.42,sweep:.31}

export class RobinAnimator {
  private visual:FlightVisual
  private joints:Record<string,Bone>={}
  private time:number
  private song=0
  private peck=0
  private alert=0
  private sleep=0
  private look=0
  private folded=new Quaternion()
  private angles=new Euler()
  private elapsed=0
  private near=true

  constructor(private root:Object3D,variation:number,private detail:(d:number)=>void){
    this.time=variation*24
    const joint=(name:string)=>{
      const bone=root.getObjectByName(name)
      if(!(bone instanceof Bone))throw Error('Missing robin joint '+name)
      return this.joints[name]=bone
    }
    const wing=(s:string):[Bone,Bone,Bone,Bone]=>[joint(s+'Shoulder'),joint(s+'Upper'),joint(s+'Fore'),joint(s+'Tip')]
    const animator=new FlightAnimator({body:joint('Body'),head:joint('Head'),tail:joint('Tail'),fan:joint('Fan'),
      feet:[joint('LFoot'),joint('RFoot')],left:wing('L'),right:wing('R')},limits)
    joint('LCover')
    joint('RCover')
    joint('LEye')
    joint('REye')
    joint('Mandible')
    this.visual=new FlightVisual(root,animator)
  }

  private alignFeet(bird:RobinBehavior){
    const p=bird.pose
    const contact=bird.contact
    if(contact?.branch){
      const proximity=MathUtils.clamp(1-(p.position.distanceTo(contact.point)-.052)/.14,0,1)
      this.root.position.addScaledVector(contact.normal,-proximity*bird.inset)
    }
  }

  update(bird:RobinBehavior,dt:number,distance:number){
    this.elapsed+=dt
    const p=bird.pose
    const airborne=!['perched','grounded'].includes(p.state)
    const interval=distance<10?0:distance<20?(airborne?.025:.045):.085
    if(this.elapsed<interval && this.root.visible){
      this.visual.place(p)
      this.alignFeet(bird)
      return
    }
    dt=Math.min(this.elapsed,.12)
    this.elapsed=0
    this.time+=dt
    // Gate all local joint adjustments with the same animation sample so
    // a skipped distant update never accumulates additive rotations.
    const near=distance<(this.near?8:6)
    if(near!==this.near)this.detail(near?0:20)
    this.near=near
    this.visual.update(p,dt,'near',distance,bird.perched)
    if(!this.root.visible)return
    this.alignFeet(bird)
    const t=this.time,j=this.joints,still=1-p.spread
    this.song=damp(this.song,bird.singing?1:0,9,dt)
    this.alert=damp(this.alert,bird.activity==='alert'?1:0,10,dt)
    this.sleep=damp(this.sleep,bird.activity==='rest'?1:0,4,dt)
    const dip=bird.activity==='forage'?Math.max(0,sin(t*10))**2:0
    this.peck=damp(this.peck,dip,32,dt)
    // Short fixation intervals separated by quick head turns.
    const glance=Math.round(sin(t*2.4+.48*sin(3*t))*1.5)*.35
    this.look=damp(this.look,glance*still*(1-this.song*.75),22,dt)
    const bounce=sin(PI*bird.hopPhase)
    const trill=this.song*Math.max(0,sin(t*5.2)+.34)*(.62+.38*sin(t*31))
    const breath=.5+.5*sin(t*5.4)
    j.Body.scale.set(1+.022*breath,1+.018*breath+.055*trill,1)
    j.Body.rotation.x+=.69*this.peck-.19*this.song-.12*this.alert+.09*bounce
    j.Head.rotation.x+=.59*this.peck-.39*this.song-.08*this.alert+.25*this.sleep+.035*sin(t*4.3)
    j.Head.rotation.y+=this.look+.8*this.sleep
    j.Head.rotation.z+=.11*sin(t*2.25)*still
    j.Mandible.rotation.x=.39*trill+.16*this.peck
    j.Tail.rotation.x+=.18*still+.23*Math.max(0,sin(t*3.3))**12+.17*bounce
    j.Tail.rotation.y=.07*sin(t*3)
    for(const side of ['L','R']){
      const sign=side==='L'?-1:1
      j[side+'Eye'].scale.y=1-.94*Math.max(this.sleep,Math.max(0,sin(t*1.84))**270)
      j[side+'Foot'].rotation.x+=.81*bounce-.74*this.peck+.19*this.song+.12*this.alert
      // Layer the short coverts against the flank in the folded pose.
      j[side+'Cover'].scale.setScalar(.01+.99*still)
      j[side+'Shoulder'].scale.set(1-.26*still,1,1-.62*still)
      for(const name of ['Shoulder','Upper','Fore','Tip']){
        const shoulder=name==='Shoulder'
        this.folded.setFromEuler(this.angles.set(shoulder?-1.65:0,
          sign*(shoulder?1.38:name==='Upper'?.08:.025),
          sign*(shoulder?-.21:name==='Upper'?.27:name==='Fore'?.34:.16),'YXZ'))
        j[side+name].quaternion.slerp(this.folded,still)
      }
    }
  }
}

export class RobinAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,8,8,.22)
    return {root,animator:new RobinAnimator(root,variation,detail)}
  }
}

export function robinGroup(asset:RobinAsset,population:Population,scene:Object3D){
  const group=new Group()
  scene.add(group)
  const models=population.residents.filter(a=>a.robin).map((animal,i)=>{
    const model=asset.create(i)
    model.root.visible=false
    group.add(model.root)
    return {animal,model}
  })
  return {
    update(dt:number,player:Point){
      for(const {animal,model} of models){
        const bird=animal.robin!
        const d=bird.pose.position.distanceTo(player)
        if(!population.isActive(animal)||d>38||bird.tier==='dormant'){
          model.root.visible=false
          continue
        }
        model.animator.update(bird,dt,d)
      }
    },
    diagnostics(){
      return models.filter(e=>e.model.root.visible).map(({animal:a})=>{
        const b=a.robin!,p=b.pose
        return {id:a.id,...p.position,state:b.state,flight:p.state,perched:b.perched,
          threatened:b.threatened,heading:p.yaw,speed:p.speed,spread:p.spread,phase:p.phase,hop:b.hopPhase}
      })
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of models)disposeRig(model.root)
      asset.dispose()
    }
  }
}
