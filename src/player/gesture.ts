import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import type { Interaction } from '../interaction/targets'
const {smoothstep,lerp,clamp}=MathUtils

// Rotate a segment in its parent's space. Both arms start from the current
// locomotion clip every frame, so the blend also works while coming to rest.
function aim(joint:Object3D,axis:Vector3,direction:Vector3,weight:number){
  const inverse=joint.parent!.getWorldQuaternion(new Quaternion()).invert()
  const goal=new Quaternion().setFromUnitVectors(axis.clone().normalize(),direction.clone().normalize().applyQuaternion(inverse))
  joint.quaternion.slerp(goal,weight)
}

function reach(b:Record<string,Object3D>,side:string,goal:Vector3,pole:Vector3,weight:number){
  const arm=b['Arm'+side], elbow=b['Elbow'+side], hand=b['Hand'+side]
  const shoulder=arm.getWorldPosition(new Vector3())
  const line=goal.clone().sub(shoulder)
  const upper=elbow.position.length(),lower=hand.position.length()+.065
  const d=clamp(line.length(),.12,upper+lower-.001)
  line.normalize()
  const along=(upper*upper-lower*lower+d*d)/(2*d)
  const across=Math.sqrt(Math.max(0,upper*upper-along*along))
  const bend=pole.addScaledVector(line,-pole.dot(line)).normalize().multiplyScalar(across).addScaledVector(line,along)
  aim(arm,elbow.position,bend,weight)
  const forearm=line.multiplyScalar(d).sub(bend)
  aim(elbow,hand.position,forearm,weight)
  aim(hand,new Vector3(0,-1,0),forearm,weight)
  const palm=hand.localToWorld(new Vector3(0,-.065,0))
  return palm.distanceTo(goal)
}

export class Gesture {
  target:Interaction|null=null
  time=0
  approach=0
  contacted=false
  error=0
  private origin=new Vector3()
  private rotation=new Quaternion()
  get pickup(){return this.target?.pickup}
  get contact(){return this.pickup ? .63 : .42}
  get end(){return this.pickup ? this.pickup.book ? 3.65 : 2.75 : 1.08}
  get locked(){return !!this.target && (!!this.pickup || !this.contacted)}
  get weight(){return smoothstep(this.time,0,this.contact)*(1-smoothstep(this.time,this.end-.42,this.end))}
  get crouch(){return this.pickup ? this.weight*(1-smoothstep(this.time,.7,1.38)) : 0}
  get phase(){
    if(!this.target)return ''
    if(this.approach>0)return 'Approach'
    if(this.time>this.end-.42)return 'Recover'
    if(!this.pickup)return 'Examine'
    if(this.time<.7)return 'Reach'
    if(this.time<1.38)return 'Lift'
    return this.pickup.book?'Read':'Inspect'
  }
  begin(target:Interaction,p:Vector3){
    this.target=target
    this.time=this.error=0
    this.contacted=false
    const item=target.pickup
    if(item){
      item.busy=true
      this.origin.copy(item.object.position)
      this.rotation.copy(item.object.quaternion)
      this.approach=Math.min(1.1,Math.max(0,Math.hypot(target.anchor.x-p.x,target.anchor.z-p.z)-item.clearance)/2+.09)
    }
  }
  finish(){
    const item=this.pickup
    if(item){
      item.busy=false
      item.object.visible=!this.contacted
      item.object.position.copy(this.origin)
      item.object.quaternion.copy(this.rotation)
      item.object.scale.setScalar(1)
    }
    this.target=null
    this.time=this.approach=this.error=0
  }
  pose(b:Record<string,Object3D>,model:Object3D){
    if(!this.target || !this.weight)return
    const w=this.weight,t=this.time,item=this.pickup
    const lift=smoothstep(t,.7,1.38)
    const close=smoothstep(t,this.end-.68,this.end-.38)
    const read=item?.book
    const turn=!item ? 0 : read ? .08*Math.sin(6*t) : .37*Math.sin(4*t)
    b.Spine.rotation.x+=.48*this.crouch+.09*w
    b.Chest.rotation.x+=.17*this.crouch
    b.Head.rotation.x+=w*(item ? .26+.12*lift : clamp((model.getWorldPosition(new Vector3()).y+1.4-this.target.anchor.y)*.25,-.32,.4))
    b.Head.rotation.y=lerp(b.Head.rotation.y,turn*.48,w)
    b.Neck.rotation.y*=1-w
    const yaw=model.getWorldQuaternion(new Quaternion())
    const local=(x:number,y:number,z:number)=>model.localToWorld(new Vector3(x,y,z))
    const center=local(0,lerp(item?.low ? .415 : .59,read?1.27:1.32,lift)-.25*close,lerp(.54,.43,lift))
    const open=read ? smoothstep(t,.93,1.55)*(1-smoothstep(t,this.end-.94,this.end-.56)) : 0
    const scale=(read ? .83 : .66)*(1-close)
    const grip=read ? .145*(1+open) : item?.width ?? 0
    if(item){
      const prop=item.object
      const take=smoothstep(t,.1,this.contact)
      prop.position.lerpVectors(this.origin,center,take)
      const orientation=yaw.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),turn*lift))
      if(read){
        orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.59*lift))
        prop.getObjectByName('binding')!.position.x=-.145*(1-open)
        prop.getObjectByName('cover')!.rotation.y=(Math.PI-.25)*open
      }
      prop.quaternion.slerpQuaternions(this.rotation,orientation,take)
      prop.scale.setScalar(lerp(read ? 1.5 : 1,scale,take))
      prop.visible=close<1
    }
    this.error=0
    for(const sign of [-1,1]){
      const side=sign===1?'L':'R'
      if(!item && sign===1)continue
      const focus=this.target.anchor
      const base=model.getWorldPosition(new Vector3())
      const near=Math.hypot(base.x-focus.x,base.z-focus.z)<.65
      const listen=this.target.action.startsWith('Listen')
      const goal=item ? new Vector3(sign*grip*scale,-.035,read && sign<0 ? -.07*open : 0).applyQuaternion(item.object.quaternion).add(center)
        : listen ? local(-.176,1.565,.015)
        : near ? local(-.1,clamp(focus.y-base.y,1,1.55),.43)
        : local(-.09,1.65,.19)
      const pole=new Vector3(sign*(item ? .64 : 1),-1,-.48).applyQuaternion(yaw)
      this.error=Math.max(this.error,reach(b,side,goal,pole,w))
      for(let i=0;i<5;i++){
        b['Digit'+i+side].rotation.z-=sign*w*.32
        b['Tip'+i+side].rotation.z-=sign*w*.45
      }
    }
  }
}
