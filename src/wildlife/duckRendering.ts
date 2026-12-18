import { InstancedMesh,MeshBasicMaterial,IcosahedronGeometry,Matrix4,Bone,Euler,Group,MathUtils,Quaternion,type Object3D } from 'three'
import { FlightAnimator,FlightVisual } from './flightAnimation'
import { WildlifeAsset,disposeRig } from './rendering'
import type { Population } from './population'
import type { DuckBehavior } from './duckBehavior'
import type { Point } from './types'

const {damp}=MathUtils
const {sin}=Math
const limits={lift:.9,fold:1.42,sweep:.31}

export class DuckAnimator {
  private visual:FlightVisual
  private joints:Record<string,Bone>={}
  private time:number
  private walk=0
  private peck=0
  private groom=0
  private afloat=0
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
      if(!(bone instanceof Bone))throw Error('Missing duck joint '+name)
      return this.joints[name]=bone
    }
    const wing=(s:string):[Bone,Bone,Bone,Bone]=>[joint(s+'Shoulder'),joint(s+'Upper'),joint(s+'Fore'),joint(s+'Tip')]
    const animator=new FlightAnimator({body:joint('Body'),head:joint('Head'),tail:joint('Tail'),fan:joint('Fan'),
      feet:[joint('LFoot'),joint('RFoot')],left:wing('L'),right:wing('R')},limits)
    joint('Neck')
    joint('LWeb')
    joint('RWeb')
    joint('LCover')
    joint('RCover')
    joint('LEye')
    joint('REye')
    joint('Mandible')
    this.visual=new FlightVisual(root,animator)
  }

  update(bird:DuckBehavior,dt:number,distance:number){
    this.elapsed+=dt
    const p=bird.pose
    const airborne=!['perched','grounded'].includes(p.state)
    const interval=distance<16?0:distance<32?(airborne?.025:.045):.085
    // Keep interpolated world motion smooth when skipping local animation.
    if(this.elapsed<interval && this.root.visible){
      this.root.position.copy(p.position)
      return
    }
    this.visual.update(p,dt,'near',distance,false)
    if(!this.root.visible)return
    dt=Math.min(this.elapsed,.15)
    this.elapsed=0
    this.time+=dt
    const near=distance<(this.near?18:15)
    if(near!==this.near)this.detail(near?0:30)
    this.near=near
    const t=this.time,j=this.joints,still=1-p.spread
    this.afloat=damp(this.afloat,bird.medium==='surface'?1:0,9,dt)
    this.walk=damp(this.walk,Math.min(1,p.speed*1.7)*still,15,dt)
    this.alert=damp(this.alert,bird.threatened?1:0,10,dt)
    this.sleep=damp(this.sleep,bird.activity==='rest'?1:0,3,dt)
    this.groom=damp(this.groom,bird.activity==='preen'?1:0,5,dt)
    const dip=bird.activity==='feed'?Math.max(0,sin(t*6))**2:
      bird.activity==='dabble'?MathUtils.smoothstep(sin(t*3.3),-.8,.5):0
    this.peck=damp(this.peck,dip,18,dt)
    const glance=Math.round(sin(t*1.42+.48*sin(3*t))*1.5)*.35
    this.look=damp(this.look,glance*still*(1-this.peck),12,dt)
    const step=sin(bird.gait)*this.walk
    const floating=this.afloat*still
    j.Body.position.y=.026*floating+.004*sin(3*t)*floating-.006*Math.abs(step)
    j.Body.scale.y=1+.017*sin(t*3.5)
    j.Body.rotation.x+=(.33+.45*floating)*this.peck-.08*this.alert
    j.Body.rotation.z+=.08*step*(1-.7*floating)+.03*sin(t*2)*floating
    j.Neck.rotation.set(.58*this.peck+.48*p.spread+.28*this.sleep,
      1.15*this.groom+1.3*this.sleep,.2*this.groom,'YXZ')
    j.Head.rotation.x+=.64*this.peck-.43*p.spread+.08*step+.65*this.sleep+
      this.groom*(.6+.24*sin(t*11))
    j.Head.rotation.y+=this.look+.95*this.groom+.6*this.sleep
    j.Head.rotation.z+=.075*sin(t*2.25)*still
    j.Mandible.rotation.x=.14*this.peck+.1*this.groom*Math.max(0,sin(11*t))
    j.Tail.rotation.x+=.08*still+.07*sin(3*t)
    j.Tail.rotation.y=.13*sin(t*14)*this.groom
    for(const side of ['L','R']){
      const sign=side==='L'?-1:1
      j[side+'Eye'].scale.y=1-.94*Math.max(this.sleep,Math.max(0,sin(t*1.36))**270)
      const stroke=sign*Math.cos(bird.gait)
      j[side+'Foot'].rotation.x+=sign*.6*step+.52*floating-.32*this.peck
      j[side+'Foot'].scale.y=1-.17*Math.max(0,stroke)*this.walk
      j[side+'Web'].rotation.x=floating*(.28+.74*stroke)-sign*.44*step*(1-floating)
      j[side+'Cover'].scale.setScalar(.01+.99*still)
      j[side+'Shoulder'].scale.set(1-.32*still,1,1-.68*still)
      for(const name of ['Shoulder','Upper','Fore','Tip']){
        const shoulder=name==='Shoulder'
        this.folded.setFromEuler(this.angles.set(shoulder?-1.52:0,
          sign*(shoulder?1.45:.067),sign*(shoulder?-.08:.07),'YXZ'))
        j[side+name].quaternion.slerp(this.folded,still)
      }
    }
  }
}

export class DuckAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,18,18,1)
    return {root,animator:new DuckAnimator(root,variation,detail)}
  }
}

export function duckGroup(asset:DuckAsset,population:Population,scene:Object3D){
  const group=new Group()
  scene.add(group)
  const drops=new InstancedMesh(new IcosahedronGeometry(1,0),
    new MeshBasicMaterial({color:0xc9f8ff,transparent:true,opacity:.78,depthWrite:false}),12*8)
  drops.frustumCulled=false
  drops.count=0
  drops.renderOrder=2
  group.add(drops)
  const transform=new Matrix4()
  const models=population.residents.filter(a=>a.duck).map((animal,i)=>{
    const model=asset.create(i)
    model.root.visible=false
    group.add(model.root)
    return {animal,model,splashes:0,age:1,point:animal.duck!.pose.position.clone()}
  })
  return {
    update(dt:number,player:Point){
      let count=0
      for(const entry of models){
        const {animal,model}=entry
        entry.age+=dt
        const bird=animal.duck!
        const d=bird.pose.position.distanceTo(player)
        if(!population.isActive(animal)||d>80||bird.tier==='dormant'){
          model.root.visible=false
          continue
        }
        model.animator.update(bird,dt,d)
        if(entry.splashes!==bird.splashes){
          entry.splashes=bird.splashes
          entry.point.copy(bird.pose.position)
          entry.age=0
        }
        if(d<30 && entry.age<.48){
          const t=entry.age
          for(let i=0;i<12;i++){
            const a=i*2.4,r=.12+(.65+.14*(i%4))*t
            const y=t*(1.5+.26*(i%4)-4.9*t)
            if(y<0)continue
            transform.makeScale(.016,.025,.016).setPosition(entry.point.x+r*Math.sin(a),
              entry.point.y+y,entry.point.z+r*Math.cos(a))
            drops.setMatrixAt(count++,transform)
          }
        }
      }
      drops.count=count
      if(count)drops.instanceMatrix.needsUpdate=true
    },
    diagnostics(){
      return models.filter(e=>e.model.root.visible).map(({animal:a})=>{
        const b=a.duck!,p=b.pose
        return {id:a.id,...p.position,state:b.state,flight:p.state,medium:b.medium,splashes:b.splashes,
          threatened:b.threatened,heading:p.yaw,speed:p.speed,spread:p.spread,phase:p.phase,bank:p.bank,flock:b.coordinating}
      })
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of models)disposeRig(model.root)
      drops.geometry.dispose()
      drops.material.dispose()
      drops.dispose()
      asset.dispose()
    }
  }
}
