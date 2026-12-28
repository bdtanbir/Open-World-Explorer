import { Euler,MathUtils,Object3D,Quaternion,Vector3 } from 'three'
import type { FlightPose } from './flightTypes'
import type { Tier } from './types'

type Wing=[Object3D,Object3D,Object3D,Object3D]
export interface FlightBones {
  body:Object3D
  head:Object3D
  left:Wing
  right:Wing
  tail:Object3D
  fan:Object3D
  feet:[Object3D,Object3D]
}
export interface WingLimits {
  lift:number
  fold:number
  sweep:number
}

// The caller supplies actual joints in shoulder-to-tip order. Compose
// offsets with their authored bind rotations, never with the previous frame.
export class FlightAnimator {
  private rest=new Map<Object3D,Quaternion>()
  private angles=new Euler()
  private offset=new Quaternion()
  private elapsed=0
  private fanScale:number
  constructor(private bones:FlightBones,private limits:WingLimits={lift:1.05,fold:1.37,sweep:.45}){
    const b=bones
    this.fanScale=b.fan.scale.x
    for(const bone of [b.body,b.head,b.tail,b.fan,...b.left,...b.right,...b.feet]){
      if(!bone || this.rest.has(bone))throw Error('Invalid or repeated flight joint')
      this.rest.set(bone,bone.quaternion.clone())
    }
    if(this.rest.size!==14)throw Error('Missing flight joint')
  }
  private rotate(j:Object3D,x:number,y:number,z:number){
    this.offset.setFromEuler(this.angles.set(x,y,z,'YXZ'))
    j.quaternion.copy(this.rest.get(j)!).multiply(this.offset)
  }
  update(p:FlightPose,dt:number,tier:Tier='near',visible=true){
    if(!visible || tier==='dormant')return
    this.elapsed+=dt
    if(this.elapsed<(tier==='far'?.1:tier==='mid'?.033:0))return
    this.elapsed=0
    const b=this.bones,l=this.limits
    const a=p.phase*Math.PI*2
    const {spread,effort,bank,feet}=p
    const fold=1-spread,flare=p.state==='flare'||p.state==='land'
    const stroke=Math.cos(a+.22*Math.sin(a))*effort
    const recovery=Math.max(0,-Math.sin(a))*effort
    this.rotate(b.body,(p.state==='prepare'?.18:0)+.035*stroke,0,0)
    this.rotate(b.head,.55*p.pitch-.028*stroke,0,-bank*.6)
    for(const side of [-1,1]){
      const [shoulder,upper,fore,tip]=side<0?b.left:b.right
      const lift=l.lift*stroke+.085+.18*bank*side
      this.rotate(shoulder,0,side*(fold*l.fold+spread*recovery*l.sweep),side*(lift*spread-.16*fold))
      this.rotate(upper,.12*spread*recovery,side*.11*fold,side*.17*lift*spread)
      this.rotate(fore,0,side*(fold*1.98+spread*.26*recovery),side*spread*(Math.cos(a-.68)*effort*.39-.12))
      this.rotate(tip,0,-side*fold*1.73,side*spread*Math.cos(a-1.2)*effort*.32)
      this.rotate(b.feet[side<0?0:1],1.2*(1-feet)-(flare?.32:0),0,0)
    }
    this.rotate(b.tail,(flare?.4:0)-p.pitch*.36,bank*.27,bank*-.24)
    b.fan.scale.x=this.fanScale*MathUtils.lerp(.64,flare?1.5:1,spread)
  }
}

const up=new Vector3(0,1,0)

// Apply world motion every visible frame even when joint updates are
// throttled. Lower branches can disappear at the landscape LOD boundary.
export class FlightVisual {
  private align=new Quaternion()
  private detailed=true
  constructor(readonly root:Object3D,private animator:FlightAnimator,private detail?:(near:boolean)=>void){}
  place(p:FlightPose){
    this.root.position.copy(p.position)
    this.root.rotation.set(-p.pitch,p.yaw,p.bank,'YXZ')
    this.root.quaternion.premultiply(this.align.setFromUnitVectors(up,p.normal))
  }
  update(p:FlightPose,dt:number,tier:Tier,distance:number,branch:boolean,visible=true){
    this.root.visible=visible && tier!=='dormant' && (!branch || distance<27)
    if(!this.root.visible)return
    const near=distance<(this.detailed?18:15)
    if(near!==this.detailed)this.detail?.(near)
    this.detailed=near
    this.place(p)
    this.animator.update(p,dt,tier)
  }
}
