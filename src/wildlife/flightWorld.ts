import { Vector3 } from 'three'
import type { Solid } from '../island/scenery'
import { extent } from '../island/terrain'
import { HomeGrid } from './spatial'
import { branchGeometry } from './branchGeometry'
import type { FlightProfile,Support } from './flightTypes'
import type { Point } from './types'

type Flyer=Point & {id:string,radius:number}
type Probe=(x:number,y:number,z:number,radius:number)=>boolean
type Segment={a:Vector3,d:Vector3,r:number,dr:number,index:number}
type Obstacle=Point & {solid:Solid,segments:Segment[]}

function segments(tree:Solid){
  const result:Segment[]=[]
  if(!tree.tree || !tree.limbs?.length || tree.angle===undefined)return result
  const scale=tree.radius/.27
  const top=tree.limbs[0].trunk.clone().multiplyScalar(scale)
    .applyAxisAngle(new Vector3(0,1,0),tree.angle)
  const base=new Vector3(tree.x,tree.y,tree.z)
  const elbow=base.clone().add(top)
  result.push({a:base,d:top,r:.29*scale,dr:-.11*scale,index:-1},
    {a:elbow,d:top.clone().multiplyScalar(1/.43-1),r:.18*scale,dr:-.157*scale,index:-1})
  tree.limbs.forEach((limb,index)=>{
    const {a,direction,radius}=branchGeometry(tree,limb)
    result.push({a,d:direction,r:radius(0),dr:radius(1)-radius(0),index})
  })
  return result
}

export class FlightWorld {
  private traffic=new HomeGrid<Flyer>()
  private flyers=new Map<string,Flyer>()
  private neighbors:Flyer[]=[]
  private widest=0
  private grid=new HomeGrid<Obstacle>()
  private nearby:Obstacle[]=[]
  private offset=new Vector3()
  private sample=new Vector3()
  probes=0
  constructor(readonly height:(x:number,z:number)=>number,solids:readonly Solid[],
    private structure:Probe=()=>false,readonly occupied:Probe=()=>false){
    for(const solid of solids){
      const {x,y,z}=solid
      this.grid.add({x,y,z,solid,segments:segments(solid)})
    }
  }

  surface(x:number,z:number){
    if(!(Math.max(Math.abs(x),Math.abs(z))<extent-3))return Infinity
    return Math.max(0,this.height(x,z))
  }

  track(id:string,p:Vector3,radius:number){
    this.widest=Math.max(this.widest,radius)
    const known=this.flyers.get(id)
    if(known){
      this.traffic.move(known,p)
      known.y=p.y
      known.radius=radius
    }else{
      const item={id,x:p.x,y:p.y,z:p.z,radius}
      this.flyers.set(id,item)
      this.traffic.add(item)
    }
  }

  untrack(id:string){
    const item=this.flyers.get(id)
    if(item)this.traffic.remove(item)
    this.flyers.delete(id)
  }

  clear(p:Vector3,r:number,support?:Support,self?:string){
    this.probes++
    const {x,y,z}=p
    const surface=this.surface(x,z)
    // A water launch can cross mean sea level while still above the bed.
    // Preserve the playable boundary and full clearance beyond the gate.
    const margin=support?Math.min(.08,r):r
    const floor=support?.water?Math.max(this.height(x,z)+margin,-.025):surface+margin
    if(!Number.isFinite(x+y+z+r+surface+floor) || y<floor ||
      this.structure(x,y,z,r) || this.occupied(x,y,z,r))return false
    if(this.flyers.size){
      this.traffic.nearby(p,this.widest+r,this.neighbors)
      for(const f of this.neighbors)if(f.id!==self && p.distanceToSquared(f)<(r+f.radius)**2)return false
    }
    this.grid.nearby(p,6+r,this.nearby)
    for(const item of this.nearby){
      const {solid,segments}=item
      if(!segments.length){
        if(solid.tree){
          if(y>=item.y-r && y<=item.y+solid.radius*40+r &&
             (x-item.x)**2+(z-item.z)**2<(r+solid.radius)**2)return false
        }else if(solid===support?.rock){
          // Only relax the spherical approximation above the landing ridge.
          if(y<support.point.y+Math.min(r,.08))return false
        }else if(p.distanceToSquared(item)<(r+solid.radius)**2)return false
      }
      for(const s of segments){
        const v=this.offset.subVectors(p,s.a)
        const t=Math.min(1,Math.max(0,v.dot(s.d)/s.d.lengthSq()))
        const contact=support?.branch
        const margin=contact?.tree===solid && contact.index===s.index
          ?Math.min(r,.035):r
        if(v.addScaledVector(s.d,-t).lengthSq()<(s.r+t*s.dr+margin)**2)return false
      }
    }
    return true
  }

  // March the entire segment, including actual substeps at the far tier.
  // Never turn an oversized request into a coarse, tunnelling probe.
  corridor(from:Vector3,to:Vector3,r:number,support?:Support,self?:string){
    const count=Math.max(1,Math.ceil(from.distanceTo(to)/Math.min(.22,r)))
    if(!Number.isFinite(count)||count>128)return false
    for(let i=0;i<=count;i++){
      if(!this.clear(this.sample.lerpVectors(from,to,i/count),r,support,self))return false
    }
    return true
  }

  ground(x:number,z:number,yaw:number,profile:FlightProfile):Support|undefined{
    const y=this.surface(x,z),r=profile.foldedWidth/2
    if(!Number.isFinite(y)||y<.1)return
    const left=this.surface(x-r,z),right=this.surface(x+r,z)
    const front=this.surface(x,z+r),back=this.surface(x,z-r)
    const dx=right-left,dz=front-back
    if(Math.min(left,right,front,back)<.08 || !Number.isFinite(dx+dz) || Math.hypot(dx,dz)>r*.8)return
    const normal=new Vector3(-dx,2*r,-dz).normalize()
    return {key:'ground:'+x+','+z,point:new Vector3(x,y,z),normal,
      exit:new Vector3(Math.sin(yaw),0,Math.cos(yaw))}
  }
}
