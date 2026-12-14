import type {Site} from '../landmarks/sites'
import type { RapierCollider, RapierRigidBody, useRapier } from '@react-three/rapier'
import { Quaternion, Vector3, type Camera, type Group } from 'three'

export interface Interaction {
  name: string
  action: string
  site?: Site['id']
  anchor: Vector3
  range: number
  pickup?: {object:Group,book:boolean,low:boolean,clearance:number,width:number,busy:boolean}
  available?: () => boolean
  activate: () => { message: string, sound: 'leaves' | 'stone' | 'discovery' }
}

type Physics = ReturnType<typeof useRapier>
const reach = 2.6

// One entry per interactive collider. Rapier handles the spatial index, including
// large objects whose centres lie beyond the player's reach.
export class Targets {
  private entries = new Map<number,Interaction>()
  private points = new Set<Interaction>()
  private closePoints: Interaction[] = []

  // Small pickups should never obstruct the player, camera or ground probes.
  registerPoint(target:Interaction){
    this.points.add(target)
    return ()=>{this.points.delete(target)}
  }

  private nearby: RapierCollider[] = []
  private sphere
  private rotation = new Quaternion()
  private eye = new Vector3()
  private forward = new Vector3()
  private projection = new Vector3()
  private direction = new Vector3()
  private ray

  constructor(rapier: Physics['rapier']){
    this.sphere = new rapier.Ball(reach)
    this.ray = new rapier.Ray(new Vector3(),new Vector3())
  }

  register(collider: RapierCollider, target: Interaction) {
    if (!(target.range>0 && target.range<=reach)) throw Error('Invalid interaction range')
    const key = collider.handle
    this.entries.set(key,target)
    return () => {
      if (this.entries.get(key)===target) this.entries.delete(key)
    }
  }

  private clear(world: Physics['world'], from: Vector3, to: Vector3, player: RapierRigidBody, handle?: number) {
    this.ray.origin=from
    this.ray.dir=this.direction.subVectors(to,from)
    // The unnormalised ray reaches the anchor at t=1. Only the first hit counts.
    const hit = world.castRay(this.ray,1,true,undefined,undefined,undefined,player)
    return !hit || hit.collider.handle===handle
  }

  select(world: Physics['world'], player: RapierRigidBody, position: Vector3, camera: Camera, current: Interaction|null) {
    this.nearby.length=0
    world.intersectionsWithShape(position,this.rotation,this.sphere,collider=>{
      if(this.entries.has(collider.handle))this.nearby.push(collider)
      return true
    })
    this.closePoints.length=0
    for(const point of this.points){
      if(position.distanceToSquared(point.anchor)<=point.range**2)this.closePoints.push(point)
    }
    if(!this.nearby.length && !this.closePoints.length)return null

    camera.updateMatrixWorld()
    camera.getWorldDirection(this.forward)
    this.forward.setY(0).normalize()
    this.eye.copy(position).y+=.54
    let best: Interaction|null=null
    let score=Infinity
    for(let i=0;i<this.nearby.length+this.closePoints.length;i++){
      const collider=this.nearby[i]
      const target=collider ? this.entries.get(collider.handle)! : this.closePoints[i-this.nearby.length]
      if (target.available && !target.available())continue
      const {anchor,range}=target
      const nearest=collider ? collider.projectPoint(position,true)?.point : anchor
      if(!nearest)continue
      const distance=position.distanceTo(nearest)
      if(distance>range)continue
      const dx=anchor.x-position.x, dz=anchor.z-position.z
      const alignment=(dx*this.forward.x+dz*this.forward.z)/Math.max(.001,Math.hypot(dx,dz))
      if(alignment<-.22)continue
      const view=this.projection.copy(anchor).project(camera)
      if(Math.abs(view.x)>.96 || Math.abs(view.y)>.94 || Math.abs(view.z)>1)continue
      // Prefer intent over proximity, with a small bias to avoid flicker at ties.
      const cost=.45*distance/range + .38*(1-alignment) + .17*Math.hypot(view.x,view.y)
        - (target===current ? .09 : 0)
      if(cost>=score || !this.clear(world,this.eye,anchor,player,collider?.handle)
        || !this.clear(world,camera.position,anchor,player,collider?.handle))continue
      score=cost
      best=target
    }
    return best
  }
}
