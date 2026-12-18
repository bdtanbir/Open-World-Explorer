import { Bone,Euler,Group,MathUtils,Quaternion,type Object3D } from 'three'
import { FlightAnimator,FlightVisual } from './flightAnimation'
import { WildlifeAsset,disposeRig } from './rendering'
import type { Population } from './population'
import type { GullBehavior } from './gullBehavior'
import type { Point } from './types'

const {damp}=MathUtils
const {sin}=Math
const limits={lift:.68,fold:1.42,sweep:.31}

export class GullAnimator {
  private visual:FlightVisual
  private joints:Record<string,Bone>={}
  private time:number
  private walk=0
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
      if(!(bone instanceof Bone))throw Error('Missing gull joint '+name)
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

  update(bird:GullBehavior,dt:number,distance:number){
    this.elapsed+=dt
    const p=bird.pose
    const airborne=!['perched','grounded'].includes(p.state)
    const interval=distance<16?0:distance<32?(airborne?.025:.045):.085
    // Keep interpolated world motion smooth when skipping local animation.
    if(this.elapsed<interval && this.root.visible){
      this.root.position.copy(p.position)
      return
    }
    this.visual.update(p,dt,'near',distance,!!bird.support?.branch)
    if(!this.root.visible)return
    dt=Math.min(this.elapsed,.15)
    this.elapsed=0
    this.time+=dt
    const near=distance<(this.near?18:15)
    if(near!==this.near)this.detail(near?0:30)
    this.near=near
    const t=this.time,j=this.joints,still=1-p.spread
    this.walk=damp(this.walk,p.speed>.05?still:0,15,dt)
    this.alert=damp(this.alert,bird.activity==='alert'?1:0,10,dt)
    this.sleep=damp(this.sleep,bird.activity==='rest'?1:0,4,dt)
    const dip=bird.activity==='forage'?Math.max(0,sin(t*5.2+.48*sin(t*4)))**2:0
    this.peck=damp(this.peck,dip,29,dt)
    const glance=Math.round(sin(t*1.42+.48*sin(3*t))*1.5)*.4
    this.look=damp(this.look,glance*still*(1-this.peck),12,dt)
    const step=sin(bird.gait)*this.walk
    j.Body.position.y=-.016*this.peck-.006*Math.abs(step)
    j.Body.scale.y=1+.014*sin(t*3.5)
    j.Body.rotation.x+=.36*this.peck-.1*this.alert
    j.Body.rotation.z+=.045*step
    j.Head.rotation.x+=1.05*this.peck-.17*this.alert+.36*this.sleep+.07*step
    j.Head.rotation.y+=this.look+1.48*this.sleep
    j.Head.rotation.z+=.075*sin(t*2.25)*still
    j.Mandible.rotation.x=.19*this.peck+.12*this.alert*Math.max(0,sin(8*t))
    j.Tail.rotation.x+=.13*still+.05*sin(2*t)
    for(const side of ['L','R']){
      const sign=side==='L'?-1:1
      j[side+'Eye'].scale.y=1-.94*Math.max(this.sleep,Math.max(0,sin(t*1.36))**270)
      j[side+'Foot'].rotation.x+=sign*.53*step-.36*this.peck+.1*this.alert
      j[side+'Foot'].scale.y=1-.15*Math.max(0,sign*Math.cos(bird.gait))*this.walk
      j[side+'Cover'].scale.setScalar(.01+.99*still)
      j[side+'Shoulder'].scale.set(1-.4*still,1,1-.68*still)
      for(const name of ['Shoulder','Upper','Fore','Tip']){
        const shoulder=name==='Shoulder'
        this.folded.setFromEuler(this.angles.set(shoulder?-1.52:0,
          sign*(shoulder?1.45:.067),sign*(shoulder?-.08:.07),'YXZ'))
        j[side+name].quaternion.slerp(this.folded,still)
      }
    }
  }
}

export class GullAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,18,18,1)
    return {root,animator:new GullAnimator(root,variation,detail)}
  }
}

export function gullGroup(asset:GullAsset,population:Population,scene:Object3D){
  const group=new Group()
  scene.add(group)
  const models=population.residents.filter(a=>a.gull).map((animal,i)=>{
    const model=asset.create(i)
    model.root.visible=false
    group.add(model.root)
    return {animal,model}
  })
  return {
    update(dt:number,player:Point){
      for(const {animal,model} of models){
        const bird=animal.gull!
        const d=bird.pose.position.distanceTo(player)
        if(!population.isActive(animal)||d>80||bird.tier==='dormant'){
          model.root.visible=false
          continue
        }
        model.animator.update(bird,dt,d)
      }
    },
    diagnostics(){
      return models.filter(e=>e.model.root.visible).map(({animal:a})=>{
        const b=a.gull!,p=b.pose
        return {id:a.id,...p.position,state:b.state,flight:p.state,perched:b.perched,
          threatened:b.threatened,heading:p.yaw,speed:p.speed,spread:p.spread,phase:p.phase,bank:p.bank,flock:b.coordinating}
      })
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of models)disposeRig(model.root)
      asset.dispose()
    }
  }
}
