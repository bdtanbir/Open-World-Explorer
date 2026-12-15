import { Euler,Quaternion,Vector3 } from 'three'
import type { Solid } from '../island/scenery'
import type { Individual } from './population'
import type { GroundWorld } from './movement'
import { distanceSq } from './spatial'

const up=new Vector3(0,1,0)
const orientation=(yaw:number,pitch:number)=>new Quaternion().setFromEuler(new Euler(-pitch,yaw,0,'YXZ'))
export type ClimbSite=ReturnType<typeof climbSites>[number]

// Resolve the same scale and rotation used by the scenery instance. Keep
// the perch on the strong inner segment, before the first bend or spray.
export function climbSites(animal:Individual,world:GroundWorld,solids:readonly Solid[]){
  const sites=[]
  for(const tree of solids){
    if(!tree.tree || !tree.limbs || tree.angle===undefined || distanceSq(tree,animal.home)>25)continue
    const scale=tree.radius/.27,origin=new Vector3(tree.x,tree.y,tree.z)
    const transform=(point:Vector3)=>point.clone().multiplyScalar(scale).applyAxisAngle(up,tree.angle!).add(origin)
    for(const limb of tree.limbs){
      const a=transform(limb.start),b=transform(limb.end)
      const direction=b.clone().sub(a)
      const length=direction.length()
      const horizontal=Math.hypot(direction.x,direction.z)
      if(horizontal<tree.radius+.29 || direction.y>horizontal*1.65 || limb.base*scale<.026)continue
      const outward=direction.clone().setY(0).normalize()
      // Approach beside the fork to avoid passing through the branch.
      const normal=outward.clone().applyAxisAngle(up,.94)
      const base=origin.clone().addScaledVector(normal,tree.radius+.47)
      const sample=world.sample(base.x,base.z)
      if(!sample?.suitable || sample.bank<1 || sample.slope>.5 || sample.rock<.45 ||
        Math.abs(sample.y-tree.y)>.49 || distanceSq(base,animal.home)>animal.home.radius**2)continue
      base.y=sample.y
      const trunkTop=transform(limb.trunk)
      const bottom=origin.clone().addScaledVector(up,-.55*scale)
      function trunk(y:number){
        const f=(y-bottom.y)/(trunkTop.y-bottom.y)
        return bottom.clone().lerp(trunkTop,f).addScaledVector(normal,(.29-.11*f)*scale)
      }
      const low=trunk(base.y+.4),high=trunk(a.y+.05)
      if(high.y-low.y<.65)continue
      const branchNormal=up.clone().addScaledVector(direction,-direction.y/(length*length)).normalize()
      function branch(t:number){
        return a.clone().lerp(b,t).addScaledVector(branchNormal,scale*(limb.base+(limb.tip-limb.base)*t))
      }
      const fork=branch((tree.radius+.06)/horizontal)
      const perch=branch(Math.min(.84,(tree.radius+.8)/horizontal))
      if(fork.distanceTo(perch)<.15 || distanceSq(perch,animal.home)>animal.home.radius**2)continue
      if([low,high,fork,perch].some(p=>world.structure(p.x,p.y,p.z,.12) || p.y<world.height(p.x,p.z)+.14))continue
      const yaw=Math.atan2(-normal.x,-normal.z)
      const vertical=orientation(yaw,Math.PI/2)
      const along=orientation(Math.atan2(direction.x,direction.z),Math.atan2(direction.y,horizontal))
      sites.push({base,low,high,fork,perch,vertical,along,yaw})
    }
  }
  return sites.sort((a,b)=>distanceSq(a.base,animal.position)-distanceSq(b.base,animal.position))
}

export type ClimbStage='mount'|'climb'|'transfer'|'branch'|'perch'|'turn'|'return'|'lower'|'descend'|'land'
const stages:ClimbStage[]=['mount','climb','transfer','branch','perch','turn','return','lower','descend','land']
const reverse=new Quaternion().setFromAxisAngle(up,Math.PI)

export class Climb {
  private points:Vector3[]
  private frames:Quaternion[]
  private durations:number[]
  private index=0
  private elapsed=0
  private segment=0
  private start=0
  private end=0
  private lengths:number[]=[]
  readonly position=new Vector3()
  readonly rotation=new Quaternion()
  get state(){return stages[this.index]??'land'}
  get finished(){return this.index===stages.length}
  get landing(){return this.points[0]}
  get descending(){return this.index>=5}
  constructor(site:ClimbSite,ground:Vector3,yaw:number,pitch:number,roll:number,rest:number){
    const {low,high,fork,perch,vertical,along}=site
    const initial=orientation(yaw,pitch)
    initial.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),roll))
    const back=along.clone().multiply(reverse),down=vertical.clone().multiply(reverse)
    this.points=[ground,low,high,fork,perch,perch,perch,fork,high,low,ground]
    this.frames=[initial,vertical,vertical,along,along,along,back,back,down,down,initial.clone().multiply(reverse)]
    this.durations=[.38,high.distanceTo(low)/1.68,.42,perch.distanceTo(fork)/.72,rest,.54,
      perch.distanceTo(fork)/.63,.46,high.distanceTo(low)/1.36,.42]
    for(let i=0;i<stages.length;i++)this.lengths.push(this.points[i].distanceTo(this.points[i+1]))
    this.position.copy(ground)
    this.rotation.copy(initial)
  }

  step(dt:number,danger:boolean,canLand:boolean){
    const i=this.segment=this.index
    this.start=this.elapsed/this.durations[i]
    // Stay supported when the player arrives mid-descent. Recheck the
    // landing footprint before leaving the trunk and during dismount.
    if(i===9 && (!canLand || danger)){
      // If the landing fills after launch, regain the trunk rather than
      // suspending the animal halfway through the arc.
      this.elapsed=Math.max(0,this.elapsed-dt)
      this.end=this.elapsed/this.durations[i]
      this.sample(1)
      return this.lengths[i]*(this.start-this.end)
    }
    if((danger && i>=4 && i<=8) || (!canLand && i===8 && this.start>.78)){
      this.end=this.start
      return 0
    }
    this.elapsed=Math.min(this.durations[i],this.elapsed+dt)
    this.end=this.elapsed/this.durations[i]
    this.sample(1)
    const travel=this.lengths[i]*(this.end-this.start)
    if(this.end===1){
      this.index++
      this.elapsed=0
    }
    return travel
  }

  sample(alpha:number){
    const i=this.segment
    const t=this.start+(this.end-this.start)*alpha
    this.position.lerpVectors(this.points[i],this.points[i+1],t)
    this.rotation.slerpQuaternions(this.frames[i],this.frames[i+1],t*t*(3-2*t))
    if(i===0||i===9)this.position.y+=.075*Math.sin(Math.PI*t)
  }
}
